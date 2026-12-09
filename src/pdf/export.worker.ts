import { exportDocuments, type ExportRequest } from "./export.service";
import { imagesToPdf, rasterPagesToPdf, type ImagePdfRequest, type RasterPage } from "./images-to-pdf.service";
import { stampPdf, type StampRequest } from "./stamp.service";
import { editPdf, type PdfEdit } from "./pdf-edit.service";
import { readBookmarks, type Bookmark } from "./pdf-bookmarks";
import { readForm, type FormDetails } from "./pdf-forms";

type WriteJob =
  | ({ kind: "pages" } & ExportRequest)
  | ({ kind: "images" } & ImagePdfRequest)
  | { kind: "raster-pages"; pages: RasterPage[] }
  | { kind: "edit"; file: File; edit: PdfEdit }
  | ({ kind: "stamp" } & StampRequest);

export type ExportJob = WriteJob | { kind: "inspect-bookmarks"; file: File } | { kind: "inspect-form"; file: File };
export type PdfInspection = { kind: "bookmarks"; bookmarks: Bookmark[] } | { kind: "form"; form: FormDetails };

function generate(job: WriteJob) {
  switch (job.kind) {
    case "pages": return exportDocuments(job);
    case "images": return imagesToPdf(job);
    case "stamp": return stampPdf(job);
    case "raster-pages": return rasterPagesToPdf(job.pages);
    case "edit": return editPdf(job.file, job.edit);
  }
}

export type ExportResult =
  | { ok: true; bytes: ArrayBuffer }
  | { ok: true; details: PdfInspection }
  | { ok: false; message: string };

const worker = self as DedicatedWorkerGlobalScope;

worker.onmessage = async ({ data }: MessageEvent<ExportJob>) => {
  try {
    if (data.kind === "inspect-bookmarks" || data.kind === "inspect-form") {
      const details: PdfInspection = data.kind === "inspect-bookmarks"
        ? { kind: "bookmarks", bookmarks: await readBookmarks(data.file) }
        : { kind: "form", form: await readForm(data.file) };
      worker.postMessage({ ok: true, details } satisfies ExportResult);
      return;
    }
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
