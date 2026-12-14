import { init, type WrappedPdfiumModule } from "@embedpdf/pdfium";
import wasmUrl from "@embedpdf/pdfium/pdfium.wasm?url";
import type { PageRect } from "./page-geometry";

export interface TextRun {
  page: number;
  object: number;
  text: string;
  area: PageRect;
}

export type ReplaceRequest = { kind: "index"; file: File } | { kind: "build"; changes: [number, string][] };
export type ReplaceResponse = { kind: "index"; runs: TextRun[] } | { kind: "result"; output: Blob }
  | { kind: "error"; message: string };

const scope = self as DedicatedWorkerGlobalScope;
let engine: WrappedPdfiumModule;
let source: number;
let length: number;
let scratch: number;
const runs: TextRun[] = [];

function allocate(size: number) {
  const pointer = engine.pdfium.wasmExports.malloc(size);
  if (!pointer) throw new Error("Not enough memory to edit this PDF. Try a smaller file.");
  return pointer;
}

function readText(object: number, textPage: number) {
  const size = engine.FPDFTextObj_GetText(object, textPage, 0, 0);
  if (size <= 2) return "";
  const pointer = allocate(size);
  try {
    engine.FPDFTextObj_GetText(object, textPage, pointer, size);
    return engine.pdfium.UTF16ToString(pointer);
  } finally {
    engine.pdfium.wasmExports.free(pointer);
  }
}

function bounds(object: number) {
  if (!engine.FPDFPageObj_GetBounds(object, scratch, scratch + 4, scratch + 8, scratch + 12)) {
    throw new Error("Could not locate a text block.");
  }
  return engine.pdfium.HEAPF32.slice(scratch / 4, scratch / 4 + 4);
}

function indexPage(page: number, index: number) {
  const count = engine.FPDFPage_CountObjects(page);
  const textPage = engine.FPDFText_LoadPage(page);
  if (!textPage) throw new Error(`Could not read text on page ${index + 1}.`);
  try {
    for (let i = 0; i < count; i++) {
      const object = engine.FPDFPage_GetObject(page, i);
      if (engine.FPDFPageObj_GetType(object) !== 1) continue;
      // Do not edit invisible OCR layers or text used as a clipping path.
      const mode = engine.FPDFTextObj_GetTextRenderMode(object);
      if (mode < 0 || mode > 2) continue;
      const text = readText(object, textPage);
      if (!text.trim()) continue;
      const [left, bottom, right, top] = bounds(object);
      // PDFium maps the crop box and rotation into the same displayed space as PDF.js.
      if (!engine.FPDF_PageToDevice(page, 0, 0, 10000, 10000, 0, left, bottom, scratch, scratch + 4)
        || !engine.FPDF_PageToDevice(page, 0, 0, 10000, 10000, 0, right, top, scratch + 8, scratch + 12)) continue;
      const [x1, y1, x2, y2] = engine.pdfium.HEAP32.subarray(scratch / 4, scratch / 4 + 4);
      if (Math.max(x1, x2) <= 0 || Math.min(x1, x2) >= 10000 || Math.max(y1, y2) <= 0 || Math.min(y1, y2) >= 10000) continue;
      const area = { x: Math.min(x1, x2) / 10000, y: Math.min(y1, y2) / 10000,
        width: Math.abs(x2 - x1) / 10000, height: Math.abs(y2 - y1) / 10000 };
      runs.push({ page: index, object: i, text, area });
    }
  } finally {
    engine.FPDFText_ClosePage(textPage);
  }
}

function changeText(object: number, text: string) {
  if (!text.trim()) {
    if (!engine.FPDFPageObj_SetIsActive(object, false)) throw new Error("Could not remove this text block.");
    return;
  }
  const original = bounds(object);
  const size = 2 * (text.length + 1);
  const pointer = allocate(size);
  try {
    engine.pdfium.stringToUTF16(text, pointer, size);
    if (!engine.FPDFText_SetText(object, pointer)) throw new Error("Could not change this text block.");
  } finally {
    engine.pdfium.wasmExports.free(pointer);
  }
  // Scale only the baseline vector. Keep the original origin, rotation, font and color.
  const updated = bounds(object);
  if (!engine.FPDFPageObj_GetMatrix(object, scratch)) throw new Error("Could not read the text position.");
  const matrix = engine.pdfium.HEAPF32.subarray(scratch / 4, scratch / 4 + 6);
  const axis = Math.abs(matrix[0]) >= Math.abs(matrix[1]) ? 0 : 1;
  const before = original[axis + 2] - original[axis];
  const after = updated[axis + 2] - updated[axis];
  if (after > before && before > 0) {
    matrix[0] *= before / after;
    matrix[1] *= before / after;
    if (!engine.FPDFPageObj_SetMatrix(object, scratch)) throw new Error("Could not fit the replacement text.");
  }
}

function editPage(page: number, changes: Map<number, string>, index: number) {
  for (const [position, text] of changes) changeText(engine.FPDFPage_GetObject(page, position), text);
  // Subset fonts can silently map unavailable characters to a missing glyph.
  // Read the edited text back before allowing the user to save the copy.
  const textPage = engine.FPDFText_LoadPage(page);
  if (!textPage) throw new Error(`Could not verify page ${index + 1}.`);
  try {
    for (const [position, text] of changes) {
      if (text.trim() && readText(engine.FPDFPage_GetObject(page, position), textPage).trim() !== text.trim()) {
        throw new Error(`The font on page ${index + 1} cannot reproduce that text. Undo and try different characters.`);
      }
    }
  } finally {
    engine.FPDFText_ClosePage(textPage);
  }
  if (!engine.FPDFPage_GenerateContent(page)) throw new Error(`Could not save page ${index + 1}.`);
}

function saveCopy(document: number) {
  const writer = engine.PDFiumExt_OpenFileWriter();
  if (!writer) throw new Error("Could not create the PDF copy.");
  try {
    if (!engine.FPDF_SaveAsCopy(document, writer, 2)) throw new Error("Could not save this PDF.");
    const size = engine.PDFiumExt_GetFileWriterSize(writer);
    const buffer = allocate(size);
    try {
      if (!engine.PDFiumExt_GetFileWriterData(writer, buffer, size)) throw new Error("Could not read the edited copy.");
      const bytes = engine.pdfium.HEAPU8.subarray(buffer, buffer + size) as Uint8Array<ArrayBuffer>;
      return new Blob([bytes], { type: "application/pdf" });
    } finally {
      engine.pdfium.wasmExports.free(buffer);
    }
  } finally {
    engine.PDFiumExt_CloseFileWriter(writer);
  }
}

async function processRequest(request: ReplaceRequest): Promise<ReplaceResponse> {
  if (request.kind === "index") {
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error("Could not load the text editor.");
    engine = await init({ wasmBinary: await response.arrayBuffer() });
    engine.PDFiumExt_Init();
    const bytes = await request.file.arrayBuffer();
    // One worker per source. Keep just the original bytes until the tool closes.
    length = bytes.byteLength;
    source = allocate(length);
    engine.pdfium.HEAPU8.set(new Uint8Array(bytes), source);
    scratch = allocate(24);
  }
  const document = engine.FPDF_LoadMemDocument(source, length, "");
  if (!document) throw new Error("Could not open this PDF for editing.");
  try {
    if (engine.FPDF_GetSignatureCount(document)) throw new Error("Use an unsigned copy to avoid invalidating digital signatures.");
    const changes = new Map<number, Map<number, string>>();
    if (request.kind === "build") {
      for (const [id, value] of request.changes) {
        const { page, object } = runs[id];
        const edits = changes.get(page) ?? new Map<number, string>();
        edits.set(object, value);
        changes.set(page, edits);
      }
    }
    const count = engine.FPDF_GetPageCount(document);
    for (let index = 0; index < count; index++) {
      const edits = changes.get(index);
      if (request.kind === "build" && !edits) continue;
      const page = engine.FPDF_LoadPage(document, index);
      if (!page) throw new Error(`Could not open page ${index + 1}.`);
      try {
        if (edits) editPage(page, edits, index);
        else indexPage(page, index);
      } finally {
        engine.FPDF_ClosePage(page);
      }
    }
    return request.kind === "index" ? { kind: "index", runs } : { kind: "result", output: saveCopy(document) };
  } finally {
    engine.FPDF_CloseDocument(document);
  }
}

scope.onmessage = async ({ data }: MessageEvent<ReplaceRequest>) => {
  try {
    scope.postMessage(await processRequest(data));
  } catch (error) {
    scope.postMessage({ kind: "error", message: error instanceof Error ? error.message : "Could not edit this PDF." } satisfies ReplaceResponse);
  }
};
