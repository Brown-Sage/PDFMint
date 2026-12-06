import { exportDocuments, type ExportRequest } from "./export.service";
import { imagesToPdf, rasterPagesToPdf, type ImagePdfRequest, type RasterPage } from "./images-to-pdf.service";
import { stampPdf, type StampRequest } from "./stamp.service";

export type ExportJob =
  | ({ kind: "pages" } & ExportRequest)
  | ({ kind: "images" } & ImagePdfRequest)
  | { kind: "raster-pages"; pages: RasterPage[] }
  | ({ kind: "stamp" } & StampRequest);

function generate(job: ExportJob) {
  switch (job.kind) {
    case "pages": return exportDocuments(job);
    case "images": return imagesToPdf(job);
    case "raster-pages": return rasterPagesToPdf(job.pages);
    case "stamp": return stampPdf(job);
  }
}

export type ExportResult =
  | { ok: true; bytes: ArrayBuffer }
  | { ok: false; message: string };

const worker = self as DedicatedWorkerGlobalScope;

worker.onmessage = async ({ data }: MessageEvent<ExportJob>) => {
  try {
    const output = await generate(data);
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
