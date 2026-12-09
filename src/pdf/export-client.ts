import type { ExportRequest } from "./export.service";
import type { ExportJob, ExportResult, PdfInspection } from "./export.worker";
import type { ImagePdfRequest, RasterPage } from "./images-to-pdf.service";
import type { StampRequest } from "./stamp.service";
import type { PdfEdit } from "./pdf-edit.service";

let workerReady: Promise<Worker> | undefined;
let exportQueue = Promise.resolve();

function getExportWorker() {
  workerReady ??= new Promise<Worker>((resolve, reject) => {
    const worker = new Worker(new URL("./export.worker.ts", import.meta.url), {
      type: "module",
      name: "PDF export",
    });

    const fail = () => {
      worker.terminate();
      reject(new Error("The PDF export worker could not start."));
    };

    worker.addEventListener("error", fail, { once: true });
    worker.addEventListener("message", () => {
      worker.removeEventListener("error", fail);
      resolve(worker);
    }, { once: true });
  }).catch((error: unknown) => {
    workerReady = undefined;
    throw error;
  });

  return workerReady;
}

export async function prepareExport() {
  await getExportWorker();
}

export function exportPages(request: ExportRequest) {
  return runExport({ ...request, kind: "pages" });
}

export function exportImages(request: ImagePdfRequest) {
  return runExport({ ...request, kind: "images" });
}

export function exportStamp(request: StampRequest) {
  return runExport({ ...request, kind: "stamp" });
}

export function exportEdit(file: File, edit: PdfEdit) {
  return runExport({ kind: "edit", file, edit });
}

export async function inspectBookmarks(file: File) {
  const result = await runJob({ kind: "inspect-bookmarks", file });
  if (result instanceof ArrayBuffer || result.kind !== "bookmarks") throw new Error("Could not read bookmarks.");
  return result.bookmarks;
}

export async function inspectForm(file: File) {
  const result = await runJob({ kind: "inspect-form", file });
  if (result instanceof ArrayBuffer || result.kind !== "form") throw new Error("Could not read form fields.");
  return result.form;
}

export function exportRasterPages(pages: RasterPage[], signal: AbortSignal) {
  return runExport({ kind: "raster-pages", pages }, signal);
}

async function runExport(request: ExportJob, signal?: AbortSignal) {
  const result = await runJob(request, signal);
  if (!(result instanceof ArrayBuffer)) throw new Error("Could not export the PDF.");
  return result;
}

function runJob(request: ExportJob, signal?: AbortSignal) {
  const result = exportQueue.then(() => sendExport(request, signal));
  exportQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function sendExport(request: ExportJob, signal?: AbortSignal): Promise<ArrayBuffer | PdfInspection> {
  signal?.throwIfAborted();
  const worker = await getExportWorker();
  signal?.throwIfAborted();

  return new Promise((resolve, reject) => {
    function cleanup() {
      worker.removeEventListener("message", receiveResult);
      worker.removeEventListener("error", handleWorkerFailure);
      worker.removeEventListener("messageerror", handleWorkerFailure);
      signal?.removeEventListener("abort", abort);
    }

    function receiveResult({ data }: MessageEvent<ExportResult>) {
      cleanup();
      if (data.ok) {
        resolve("bytes" in data ? data.bytes : data.details);
      } else {
        reject(new Error(data.message));
      }
    }

    function stopWorker() {
      cleanup();
      worker.terminate();
      workerReady = undefined;
    }

    function handleWorkerFailure() {
      stopWorker();
      reject(new Error("The PDF export worker stopped. Try exporting again."));
    }

    function abort() {
      stopWorker();
      reject(signal?.reason);
    }

    worker.addEventListener("message", receiveResult);
    worker.addEventListener("error", handleWorkerFailure);
    worker.addEventListener("messageerror", handleWorkerFailure);
    signal?.addEventListener("abort", abort, { once: true });

    try {
      worker.postMessage(request);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
