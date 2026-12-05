import { getDocument, GlobalWorkerOptions, PDFWorker } from "pdfjs-dist";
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

export async function preparePreview() {
  await getPreviewWorker();
}

export async function openPdf(file: File) {
  const worker = await getPreviewWorker();
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    worker,
    cMapUrl: `${assetRoot}cmaps/`,
    cMapPacked: true,
    iccUrl: `${assetRoot}iccs/`,
    standardFontDataUrl: `${assetRoot}standard_fonts/`,
    wasmUrl: `${assetRoot}wasm/`,
    disableWorkerRendering: true,
  });

  try {
    const pdf = await task.promise;
    if (pdf.numPages === 0) {
      throw new Error("This PDF has no pages.");
    }
    return pdf;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    throw error;
  }
}
