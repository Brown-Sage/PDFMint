import { PDFDocument, PDFName, PDFNumber } from "pdf-lib";
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";
import type { PageRect } from "./page-geometry";
import { renderPdfPageImage } from "./pdf-to-images.service";

const maxPixels = 10_000_000;
const maxSide = 8192;
const maxImageBytes = 128 * 1024 * 1024;
const maxBox = 14_400;
const maxUserUnit = 75_000;

interface Mark { page: number; areas: readonly PageRect[] }
interface Bounds { left: number; top: number; right: number; bottom: number }

function checkedEnd(start: number, length: number) {
  const end = start + length;
  if (!Number.isFinite(start) || !Number.isFinite(length) || start < 0 || end <= start || end > 1) {
    throw new Error("Each redaction must have a visible area entirely inside its page.");
  }
  return end;
}

function approvedAreas(marks: readonly Mark[], count: number) {
  if (!marks.length) throw new Error("Approve at least one redaction before exporting.");
  const byPage = new Map<number, Bounds[]>();
  // Snapshot every approved edge before any asynchronous work starts.
  for (const { page, areas } of marks) {
    if (!Number.isInteger(page) || page < 0 || page >= count || !areas.length) {
      throw new Error("Each redaction must cover an area on an existing page.");
    }
    const bounds = byPage.get(page) ?? [];
    for (const { x, y, width, height } of areas) {
      bounds.push({ left: x, top: y, right: checkedEnd(x, width), bottom: checkedEnd(y, height) });
    }
    byPage.set(page, bounds);
  }
  return byPage;
}

function pageLayout(page: PDFPageProxy) {
  // At scale 1 PDF.js already accounts for the visible box, rotation and UserUnit.
  const { width, height } = page.getViewport({ scale: 1 });
  const longest = Math.max(width, height);
  if (!(width > 0 && height > 0 && longest <= maxBox * maxUserUnit)) {
    throw new Error(`Page ${page.pageNumber} has unsupported dimensions.`);
  }
  // Reserve one row and column for rounding the canvas dimensions up.
  const scale = Math.min(200 / 72, (maxSide - 1) / longest, Math.sqrt((maxPixels - 2 * maxSide) / (width * height)));
  return { width, height, viewport: page.getViewport({ scale }) };
}

export function redactionViewport(page: PDFPageProxy): PageViewport {
  return pageLayout(page).viewport;
}

function burnMasks(canvas: HTMLCanvasElement, areas: Bounds[] | undefined, black: ImageData) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not access the page pixels.");
  const { width, height } = canvas;
  if (areas) {
    for (const area of areas) {
      // The preview fills its frame with the entire integer-sized canvas, not the fractional viewport.
      const left = Math.floor(area.left * width);
      const top = Math.floor(area.top * height);
      const right = Math.max(left + 1, Math.ceil(area.right * width));
      const bottom = Math.max(top + 1, Math.ceil(area.bottom * height));
      // Direct pixel writes ignore the PDF's clipping, transform, opacity and blending state.
      for (let y = top; y < bottom; y += black.height) {
        for (let x = left; x < right; x += black.width) {
          context.putImageData(black, x, y, 0, 0, Math.min(black.width, right - x), Math.min(black.height, bottom - y));
        }
      }
    }
  }
  if (context.isContextLost()) throw new Error("The page canvas was lost. Try exporting again.");
}

export async function exportRedactedPdf(
  pdf: PDFDocumentProxy, marks: readonly Mark[], signal: AbortSignal, onProgress: (pageNumber: number) => void,
): Promise<Blob> {
  signal.throwIfAborted();
  const count = pdf.numPages;
  if (!Number.isInteger(count) || count < 1) throw new Error("This PDF has no readable pages.");
  if (count > 1000) throw new Error("Redaction supports PDFs of up to 1,000 pages.");
  const byPage = approvedAreas(marks, count);
  const output = await PDFDocument.create({ updateMetadata: false });
  signal.throwIfAborted();
  const black = new ImageData(256, 256);
  for (let i = 3; i < black.data.length; i += 4) black.data[i] = 255;

  let total = 0;
  for (let pageNumber = 1; pageNumber <= count; pageNumber++) {
    signal.throwIfAborted();
    const source = await pdf.getPage(pageNumber);
    try {
      signal.throwIfAborted();
      if (source.pageNumber !== pageNumber) throw new Error(`Could not read page ${pageNumber}.`);
      const { width, height, viewport } = pageLayout(source);
      const jpeg = await renderPdfPageImage(source, viewport, {
        format: "jpg", quality: 0.95, intent: "display", signal,
        beforeEncode: (canvas) => burnMasks(canvas, byPage.get(pageNumber - 1), black),
      });
      signal.throwIfAborted();
      total += jpeg.size;
      if (total > maxImageBytes) throw new Error("The redacted page images exceed 128 MB. Try a smaller PDF.");
      const image = await output.embedJpg(await jpeg.arrayBuffer());
      signal.throwIfAborted();
      // Keep large sheets at their physical size without exceeding PDF page-box limits.
      const unit = Math.ceil(Math.max(width, height) / maxBox);
      const page = output.addPage([width / unit, height / unit]);
      if (unit > 1) page.node.set(PDFName.of("UserUnit"), PDFNumber.of(unit));
      page.drawImage(image, { x: 0, y: 0, width: width / unit, height: height / unit });
    } finally {
      source.cleanup();
    }
    onProgress(pageNumber);
  }
  signal.throwIfAborted();
  const bytes = await output.save({ addDefaultPage: false });
  signal.throwIfAborted();
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}
