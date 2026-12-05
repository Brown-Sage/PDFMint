import { PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from "pdf-lib";

export interface TargetRequest {
  source: Blob;
  targetBytes: number;
}

export type TargetMessage =
  | { kind: "progress"; attempt: number; total: number }
  | { kind: "result"; bytes: ArrayBuffer | null }
  | { kind: "error" };

const profiles = [
  { side: 2600, quality: 0.84 },
  { side: 1800, quality: 0.72 },
  { side: 1300, quality: 0.59 },
  { side: 900, quality: 0.45 },
  { side: 600, quality: 0.32 },
];

const excludedKeys = [
  "Mask", "SMask", "SMaskInData", "ImageMask", "Decode", "DecodeParms",
  "Alternates", "F", "FFilter", "FDecodeParms", "OPI", "Matte",
].map(PDFName.of);

function imageSources(document: PDFDocument) {
  const imageStreams = document.context.enumerateIndirectObjects().flatMap(([ref, object]) =>
    object instanceof PDFRawStream && object.dict.lookup(PDFName.of("Subtype")) === PDFName.of("Image")
      ? [{ ref, stream: object }]
      : [],
  );
  const masks = new Set<PDFRef>();
  for (const { stream } of imageStreams) {
    for (const key of ["Mask", "SMask"]) {
      const mask = stream.dict.get(PDFName.of(key));
      if (mask instanceof PDFRef) masks.add(mask);
    }
  }
  return imageStreams.flatMap(({ ref, stream }) => {
    const { dict } = stream;
    if (masks.has(ref) || excludedKeys.some((key) => dict.has(key))) return [];
    const width = dict.lookup(PDFName.of("Width"));
    const height = dict.lookup(PDFName.of("Height"));
    const depth = dict.lookup(PDFName.of("BitsPerComponent"));
    const colorSpace = dict.lookup(PDFName.of("ColorSpace"));
    if (!(width instanceof PDFNumber) || !(height instanceof PDFNumber) ||
      !(depth instanceof PDFNumber) || depth.asNumber() !== 8) return [];
    const components = colorSpace === PDFName.of("DeviceRGB") ? 3 : colorSpace === PDFName.of("DeviceGray") ? 1 : 0;
    if (components === 0) return [];

    const w = width.asNumber();
    const h = height.asNumber();
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
      Math.max(w, h) > 8192 || w * h > 24_000_000) return [];

    let filter = dict.lookup(PDFName.of("Filter"));
    if (filter instanceof PDFArray && filter.size() === 1) filter = filter.lookup(0);
    const jpeg = filter === PDFName.of("DCTDecode") || filter === PDFName.of("DCT");
    const flate = filter === PDFName.of("FlateDecode") || filter === PDFName.of("Fl");
    if (filter && !jpeg && !flate) return [];

    return [{ ref, stream, w, h, components, jpeg, flate }];
  });
}

type SourceImage = ReturnType<typeof imageSources>[number];

async function readSamples(stream: PDFRawStream, count: number) {
  const input = new Blob([Uint8Array.from(stream.getContents())]);
  const reader = input.stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const samples = new Uint8Array(count);
  let position = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      samples.set(value, position);
      position += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  if (position !== count) throw new Error("Unexpected image data size.");
  return samples;
}

async function pixels(source: SourceImage) {
  const { stream, w, h, components, flate } = source;
  const count = w * h * components;
  const samples = flate ? await readSamples(stream, count) : stream.getContents();
  if (samples.length !== count) throw new Error("Unexpected image data size.");

  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let read = 0, write = 0; read < samples.length; read += components, write += 4) {
    rgba[write] = samples[read];
    rgba[write + 1] = samples[read + (components === 3 ? 1 : 0)];
    rgba[write + 2] = samples[read + (components === 3 ? 2 : 0)];
    rgba[write + 3] = 255;
  }
  return new ImageData(rgba, w, h);
}

async function encode(source: SourceImage, profile: typeof profiles[number]) {
  const { stream, w, h, jpeg } = source;
  const scale = Math.min(1, profile.side / Math.max(w, h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const input = jpeg ? new Blob([Uint8Array.from(stream.getContents())], { type: "image/jpeg" }) : await pixels(source);
  const image = await createImageBitmap(input, {
    imageOrientation: "none", colorSpaceConversion: "none", resizeWidth: width, resizeHeight: height, resizeQuality: "high",
  });
  try {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: profile.quality });
    if (blob.type !== "image/jpeg" || blob.size >= stream.getContentsSize()) return null;
    const dict = stream.dict.clone();
    dict.set(PDFName.of("Width"), PDFNumber.of(width));
    dict.set(PDFName.of("Height"), PDFNumber.of(height));
    dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
    dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
    dict.delete(PDFName.of("DL"));
    return PDFRawStream.of(dict, new Uint8Array(await blob.arrayBuffer()));
  } finally {
    image.close();
  }
}

const worker = self as DedicatedWorkerGlobalScope;

async function findSmallerPdf(source: Blob, targetBytes: number) {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") {
    throw new Error("Image encoding is unavailable in this browser.");
  }
  const document = await PDFDocument.load(await source.arrayBuffer(), { updateMetadata: false, throwOnInvalidObject: true });
  const images = imageSources(document);
  if (images.length === 0) return null;
  let best: Uint8Array | null = null;

  for (const [index, profile] of profiles.entries()) {
    worker.postMessage({ kind: "progress", attempt: index + 1, total: profiles.length } satisfies TargetMessage);
    let changed = false;
    for (const image of images) {
      let replacement: PDFRawStream | null = null;
      try {
        replacement = await encode(image, profile);
      } catch {
        // Leave images the browser cannot decode unchanged.
      }
      document.context.assign(image.ref, replacement ?? image.stream);
      changed ||= replacement !== null;
    }
    if (!changed) continue;
    const candidate = await document.save({ updateFieldAppearances: false });
    if (candidate.length < (best?.length ?? source.size)) best = candidate;
    if (best && best.length <= targetBytes) break;
  }
  return best;
}

worker.onmessage = async ({ data }: MessageEvent<TargetRequest>) => {
  try {
    const result = await findSmallerPdf(data.source, data.targetBytes);
    const bytes = result ? Uint8Array.from(result).buffer : null;
    const message: TargetMessage = { kind: "result", bytes };
    if (bytes) worker.postMessage(message, [bytes]);
    else worker.postMessage(message);
  } catch {
    worker.postMessage({ kind: "error" } satisfies TargetMessage);
  }
};
