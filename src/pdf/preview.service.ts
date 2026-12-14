import { getDocument, GlobalWorkerOptions, PasswordException, PDFWorker, type PDFDocumentProxy } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const assetRoot = new URL(
  `${import.meta.env.BASE_URL}pdfjs/`,
  document.baseURI,
).href;
let previewWorker: PDFWorker | undefined;

async function getPreviewWorker() {
  previewWorker ??= new PDFWorker();
  await previewWorker.promise;
  return previewWorker;
}

export interface PdfPreview {
  openPdf: typeof openPdf;
  PasswordException: typeof PasswordException;
}

export async function preparePreview(): Promise<PdfPreview> {
  await getPreviewWorker();
  return { openPdf, PasswordException };
}

export async function openPdf(file: Blob, signal?: AbortSignal, options?: {
  stopAtErrors?: boolean;
  canvasMaxAreaInBytes?: number;
}) {
  signal?.throwIfAborted();
  const worker = await getPreviewWorker();
  signal?.throwIfAborted();
  const data = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  const task = getDocument({
    data,
    worker,
    cMapUrl: `${assetRoot}cmaps/`,
    cMapPacked: true,
    iccUrl: `${assetRoot}iccs/`,
    standardFontDataUrl: `${assetRoot}standard_fonts/`,
    wasmUrl: `${assetRoot}wasm/`,
    disableWorkerRendering: true,
    ...options,
  });

  let abort: (() => void) | undefined;
  const loading = signal ? new Promise<PDFDocumentProxy>((resolve, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    task.promise.then(resolve, reject);
  }) : task.promise;
  try {
    const pdf = await loading;
    signal?.throwIfAborted();
    if (pdf.numPages === 0) {
      throw new Error("This PDF has no pages.");
    }
    return pdf;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    throw error;
  } finally {
    if (abort) signal?.removeEventListener("abort", abort);
  }
}
