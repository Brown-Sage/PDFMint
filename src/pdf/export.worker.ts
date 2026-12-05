import { exportDocuments, type ExportRequest } from "./export.service";
import { imagesToPdf, type ImagePdfRequest } from "./images-to-pdf.service";

export type ExportJob = ({ kind: "pages" } & ExportRequest) | ({ kind: "images" } & ImagePdfRequest);

export type ExportResult =
  | { ok: true; bytes: ArrayBuffer }
  | { ok: false; message: string };

const worker = self as DedicatedWorkerGlobalScope;

worker.onmessage = async ({ data }: MessageEvent<ExportJob>) => {
  try {
    const output = data.kind === "images" ? await imagesToPdf(data) : await exportDocuments(data);
    const bytes = new ArrayBuffer(output.byteLength);
    new Uint8Array(bytes).set(output);
    const result: ExportResult = { ok: true, bytes };
    worker.postMessage(result, [bytes]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not export the PDF.";
    const result: ExportResult = { ok: false, message };
    worker.postMessage(result);
  }
};

worker.postMessage("ready");
