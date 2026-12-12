import { AnnotationMode, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import { mapOcrWords, type OcrPage } from "./ocr-layout";
import type { OcrRequest, OcrResponse } from "./ocr.worker";
import { renderPdfPageImage } from "./pdf-to-images.service";

type OcrReply = Exclude<OcrResponse, { kind: "progress" | "error" }>;

export type OcrProgress =
  | { stage: "starting" }
  | { stage: "building" }
  | { stage: "checking" | "recognizing"; page: number; position: number; total: number; fraction?: number };

export class OcrEncryptedError extends Error {
  constructor() {
    super("Unlock this PDF before running OCR.");
  }
}

function request(worker: Worker, job: OcrRequest, signal: AbortSignal, onProgress?: (fraction: number) => void) {
  signal.throwIfAborted();
  return new Promise<OcrReply>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanUp();
      reject(new Error(job.kind === "start"
        ? "The OCR engine took too long to load. Try again."
        : "OCR took too long to finish this step. Try again with fewer pages."));
    }, job.kind === "start" ? 60_000 : 180_000);

    function cleanUp() {
      window.clearTimeout(timeout);
      worker.removeEventListener("message", receive);
      worker.removeEventListener("error", fail);
      worker.removeEventListener("messageerror", fail);
      signal.removeEventListener("abort", abort);
    }

    function receive({ data }: MessageEvent<OcrResponse>) {
      if (data.kind === "progress") {
        onProgress?.(data.value);
        return;
      }
      cleanUp();
      if (data.kind === "error") reject(new Error(data.message));
      else resolve(data);
    }

    function fail() {
      cleanUp();
      reject(new Error("The OCR worker stopped. Try again."));
    }

    function abort() {
      cleanUp();
      reject(signal.reason);
    }

    worker.addEventListener("message", receive);
    worker.addEventListener("error", fail);
    worker.addEventListener("messageerror", fail);
    signal.addEventListener("abort", abort, { once: true });
    try {
      worker.postMessage(job);
    } catch (error) {
      cleanUp();
      reject(error);
    }
  });
}

function ocrViewport(page: PDFPageProxy) {
  const base = page.getViewport({ scale: 1 });
  const maxPixels = 10_000_000;
  const scale = Math.min(300 / 72, 8192 / Math.max(base.width, base.height),
    Math.sqrt(maxPixels / (base.width * base.height)));
  let viewport = page.getViewport({ scale });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  if (width * height > maxPixels) {
    // Refit the longer dimension using the rounded size of the shorter one.
    const ratio = width > height ? Math.floor(maxPixels / height) / width : Math.floor(maxPixels / width) / height;
    viewport = page.getViewport({ scale: scale * ratio });
  }
  return viewport;
}

// One lazy, sequential recognition session per operation. Only searchable PDF
// output needs build(); consumers of the word boxes can close after recognition.
export class OcrSession {
  private worker?: Worker;

  constructor(private readonly signal: AbortSignal) {
    signal.throwIfAborted();
    signal.addEventListener("abort", this.close, { once: true });
  }

  close = () => {
    this.signal.removeEventListener("abort", this.close);
    this.worker?.terminate();
    this.worker = undefined;
  };

  async recognize(page: PDFPageProxy, onStarting?: () => void, onRecognizing?: (fraction?: number) => void) {
    this.signal.throwIfAborted();
    if (!this.worker) {
      onStarting?.();
      const assetRoot = new URL(`${import.meta.env.BASE_URL}ocr/`, document.baseURI).href;
      this.worker = new Worker(new URL("./ocr.worker.ts", import.meta.url), { type: "module", name: "PDF OCR" });
      const reply = await request(this.worker, { kind: "start", assetRoot }, this.signal);
      if (reply.kind !== "ready") throw new Error("The OCR engine could not start.");
    }

    this.signal.throwIfAborted();
    onRecognizing?.();
    const viewport = ocrViewport(page);
    const image = await renderPdfPageImage(page, viewport, {
      format: "png", annotationMode: AnnotationMode.DISABLE, signal: this.signal,
    });
    const reply = await request(this.worker, { kind: "recognize", image }, this.signal, onRecognizing);
    if (reply.kind !== "words") throw new Error("The OCR engine returned an unexpected result.");
    return { viewport, lines: reply.lines };
  }

  async build(file: File, pages: OcrPage[]) {
    this.signal.throwIfAborted();
    const reply = await request(this.worker!, { kind: "build", file, pages }, this.signal);
    if (reply.kind !== "result") throw new Error("Could not build the searchable PDF.");
    return reply;
  }
}

export async function runOcr(
  pdf: PDFDocumentProxy, file: File, indices: number[], signal: AbortSignal, onProgress: (progress: OcrProgress) => void,
) {
  signal.throwIfAborted();
  const { info } = await pdf.getMetadata();
  if ("EncryptFilterName" in info && info.EncryptFilterName) throw new OcrEncryptedError();

  const session = new OcrSession(signal);
  let skipped = 0;
  const pages: OcrPage[] = [];
  try {
    for (const [position, index] of indices.entries()) {
      signal.throwIfAborted();
      const status = { page: index + 1, position: position + 1, total: indices.length };
      onProgress({ stage: "checking", ...status });
      try {
        const page = await pdf.getPage(index + 1);
        signal.throwIfAborted();
        const content = await page.getTextContent();
        signal.throwIfAborted();
        if (content.items.some((item) => "str" in item && item.str.trim())) {
          skipped += 1;
          continue;
        }

        const { viewport, lines } = await session.recognize(page,
          () => onProgress({ stage: "starting" }),
          (fraction) => onProgress({ stage: "recognizing", ...status, fraction }));
        const words = mapOcrWords(viewport, lines);
        if (words.length) pages.push({ index, words });
      } catch (error) {
        signal.throwIfAborted();
        throw new Error(`Page ${index + 1}: ${error instanceof Error ? error.message : "Could not read this page."}`);
      }
    }
    if (pages.length === 0) return { added: 0, skipped, noText: indices.length - skipped, output: undefined };

    onProgress({ stage: "building" });
    const reply = await session.build(file, pages);
    return { added: reply.added, skipped, noText: indices.length - skipped - reply.added, output: reply.output };
  } finally {
    session.close();
  }
}
