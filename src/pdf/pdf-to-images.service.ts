import { zip } from "fflate";
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";

export type ImageFormat = "png" | "jpg";

const maxPixels = 24_000_000;
const maxZipBytes = 256 * 1024 * 1024;

export function pageImageName(pageNumber: number, format: ImageFormat) {
  return `page-${String(pageNumber).padStart(3, "0")}.${format}`;
}

interface RenderImageOptions {
  format: ImageFormat;
  quality?: number;
  intent?: "display" | "print";
  annotationMode?: Parameters<PDFPageProxy["render"]>[0]["annotationMode"];
  signal?: AbortSignal;
  beforeEncode?: (canvas: HTMLCanvasElement) => void;
}

export async function renderPdfPageImage(page: PDFPageProxy, viewport: PageViewport, options: RenderImageOptions) {
  const { format, quality = 0.92, intent = "print", annotationMode, signal } = options;
  signal?.throwIfAborted();
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  if (width * height > maxPixels || Math.max(width, height) > 8192) {
    throw new Error(`Page ${page.pageNumber} is too large at this resolution. Choose a lower resolution.`);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let stopEncoding: (() => void) | undefined;
  try {
    const render = page.render({ canvas, viewport, background: "#ffffff", intent, annotationMode });
    const cancelRender = () => render.cancel();
    signal?.addEventListener("abort", cancelRender, { once: true });
    try {
      await render.promise;
    } finally {
      signal?.removeEventListener("abort", cancelRender);
    }
    signal?.throwIfAborted();
    options.beforeEncode?.(canvas);
    const type = format === "png" ? "image/png" : "image/jpeg";
    return await new Promise<Blob>((resolve, reject) => {
      stopEncoding = () => reject(signal?.reason);
      signal?.addEventListener("abort", stopEncoding, { once: true });
      canvas.toBlob((blob) => {
        if (blob && blob.type === type) resolve(blob);
        else reject(new Error(`Could not encode page ${page.pageNumber} as ${format.toUpperCase()}.`));
      }, type, quality);
    });
  } finally {
    if (stopEncoding) signal?.removeEventListener("abort", stopEncoding);
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function renderImage(pdf: PDFDocumentProxy, pageNumber: number, format: ImageFormat, scale: number) {
  const page = await pdf.getPage(pageNumber);
  return renderPdfPageImage(page, page.getViewport({ scale }), { format });
}

export async function exportPageImages(
  pdf: PDFDocumentProxy,
  indices: number[],
  format: ImageFormat,
  scale: number,
) {
  if (indices.length === 0) throw new Error("Choose at least one page.");
  if (indices.length === 1) return renderImage(pdf, indices[0] + 1, format, scale);

  const entries: Record<string, Uint8Array> = {};
  let total = 0;
  for (const index of indices) {
    const pageNumber = index + 1;
    const image = await renderImage(pdf, pageNumber, format, scale);
    total += image.size;
    if (total > maxZipBytes) throw new Error("The images exceed 256 MB. Choose fewer pages or lower the resolution.");
    entries[pageImageName(pageNumber, format)] = new Uint8Array(await image.arrayBuffer());
  }
  return new Promise<Blob>((resolve, reject) => {
    zip(entries, { level: 0 }, (error, bytes) => {
      if (error) reject(error);
      else resolve(new Blob([bytes], { type: "application/zip" }));
    });
  });
}
