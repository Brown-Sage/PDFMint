export const tools = {
  organize: { title: "Organize PDF", description: "Reorder, rotate, and remove pages.", single: false },
  merge: { title: "Merge PDFs", description: "Combine multiple files into one PDF.", single: false },
  split: { title: "Split PDF", description: "Save page ranges as separate files.", single: true },
  extract: { title: "Extract pages", description: "Save selected pages as a new PDF.", single: true },
  "images-to-pdf": { title: "Images to PDF", description: "Combine JPG and PNG images into a PDF.", single: false },
  "pdf-to-images": { title: "PDF to images", description: "Export PDF pages as JPG or PNG images.", single: true },
  "pdf-to-text": { title: "PDF to text", description: "Copy or download selectable text from PDF pages.", single: true },
  ocr: { title: "OCR PDF", description: "Make scanned English PDFs searchable and selectable.", single: true },
  crop: { title: "Crop PDF", description: "Trim margins on one page, a range, or the whole PDF.", single: true },
  "fill-and-sign": { title: "Fill and sign", description: "Fill form fields and place a typed or drawn signature.", single: true },
  annotate: { title: "Annotate PDF", description: "Highlight, add notes, and draw on PDF pages.", single: true },
  bookmarks: { title: "Edit bookmarks", description: "View and edit the document outline.", single: true },
  metadata: { title: "Remove metadata", description: "Inspect and remove document properties and XMP metadata.", single: true },
  redact: { title: "Redact PDF", description: "Permanently remove sensitive text and images from a copy.", single: true },
  watermark: { title: "Add watermark", description: "Stamp text across every page of a PDF.", single: true },
  "page-numbers": { title: "Add page numbers", description: "Number all pages or just the ranges you choose.", single: true },
  protect: { title: "Protect PDF", description: "Require a password to open a PDF.", single: true },
  unlock: { title: "Unlock PDF", description: "Remove a PDF’s password when you know it.", single: true },
  compress: { title: "Compress PDF", description: "Make one or more PDFs smaller at your chosen quality level.", single: false },
} as const;

export type Tool = keyof typeof tools;

export const toolGroups = [
  { title: "Pages", ids: ["organize", "merge", "split", "extract", "crop", "bookmarks", "compress"] },
  { title: "Convert", ids: ["images-to-pdf", "pdf-to-images", "pdf-to-text", "ocr"] },
  { title: "Edit", ids: ["watermark", "page-numbers", "fill-and-sign", "annotate"] },
  { title: "Security", ids: ["protect", "unlock", "metadata", "redact"] },
] as const satisfies readonly { title: string; ids: readonly Tool[] }[];

export const availableTools = toolGroups.flatMap<Tool>(({ ids }) => ids);

export function currentTool() {
  const hash = window.location.hash.slice(1);
  return availableTools.find((tool) => tool === hash) ?? null;
}
