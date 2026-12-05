import type { ExportRequest } from "./export.service";
import type { ExportJob, ExportResult } from "./export.worker";
import type { ImagePdfRequest } from "./images-to-pdf.service";
import type { StampRequest } from "./stamp.service";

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

function runExport(request: ExportJob): Promise<ArrayBuffer> {
  const result = exportQueue.then(() => sendExport(request));
  exportQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function sendExport(request: ExportJob): Promise<ArrayBuffer> {
  const worker = await getExportWorker();

  return new Promise((resolve, reject) => {
    function cleanup() {
      worker.removeEventListener("message", receiveResult);
      worker.removeEventListener("error", handleWorkerFailure);
      worker.removeEventListener("messageerror", handleWorkerFailure);
    }

    function receiveResult({ data }: MessageEvent<ExportResult>) {
      cleanup();
      if (data.ok) {
        resolve(data.bytes);
      } else {
        reject(new Error(data.message));
      }
    }

    function handleWorkerFailure() {
      cleanup();
      worker.terminate();
      workerReady = undefined;
      reject(new Error("The PDF export worker stopped. Try exporting again."));
    }

    worker.addEventListener("message", receiveResult);
    worker.addEventListener("error", handleWorkerFailure);
    worker.addEventListener("messageerror", handleWorkerFailure);

    try {
      worker.postMessage(request);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
