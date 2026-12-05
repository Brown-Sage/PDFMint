import { zipSync } from "fflate";
import { degrees, PDFDocument, type PDFPage } from "pdf-lib";
import type { PlannedPage } from "./page-plan";

export interface ExportSource {
  id: string;
  file: File;
}

export interface PdfOutput {
  name: string;
  pages: PlannedPage[];
}

export interface ExportRequest {
  sources: ExportSource[];
  outputs: PdfOutput[];
}

async function exportPdf(
  pages: PlannedPage[],
  filesById: Map<string, File>,
  documents: Map<string, PDFDocument>,
) {
  if (pages.length === 0) {
    throw new Error("Add a PDF with at least one page before exporting.");
  }

  const pagesBySource = new Map<string, { indices: number[]; positions: number[] }>();
  pages.forEach(({ sourceId, pageIndex }, position) => {
    let group = pagesBySource.get(sourceId);
    if (!group) {
      group = { indices: [], positions: [] };
      pagesBySource.set(sourceId, group);
    }
    group.indices.push(pageIndex);
    group.positions.push(position);
  });

  const output = await PDFDocument.create();
  const orderedPages = new Array<PDFPage>(pages.length);
  for (const [sourceId, { indices, positions }] of pagesBySource) {
    const file = filesById.get(sourceId);
    if (!file) {
      throw new Error("A source PDF is missing. Add it again before exporting.");
    }

    try {
      let pdf = documents.get(sourceId);
      if (!pdf) {
        pdf = await PDFDocument.load(await file.arrayBuffer(), { throwOnInvalidObject: true });
        documents.set(sourceId, pdf);
      }
      const copiedPages = await output.copyPages(pdf, indices);
      copiedPages.forEach((page, index) => {
        const position = positions[index];
        const rotation = pages[position].rotation;
        if (rotation !== 0) {
          page.setRotation(degrees((page.getRotation().angle + rotation) % 360));
        }
        orderedPages[position] = page;
      });
    } catch {
      throw new Error(`Could not export pages from “${file.name}”. Try a different copy of this PDF.`);
    }
  }

  orderedPages.forEach((page) => output.addPage(page));
  return output.save();
}

export async function exportDocuments({ sources, outputs }: ExportRequest) {
  if (outputs.length === 0) throw new Error("Select at least one page to export.");

  const filesById = new Map(sources.map(({ id, file }) => [id, file]));
  const documents = new Map<string, PDFDocument>();
  if (outputs.length === 1) {
    return exportPdf(outputs[0].pages, filesById, documents);
  }

  const entries: Record<string, Uint8Array> = {};
  for (const { name, pages } of outputs) {
    entries[name] = await exportPdf(pages, filesById, documents);
  }
  return zipSync(entries, { level: 0 });
}
