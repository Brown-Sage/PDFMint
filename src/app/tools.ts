export const tools = {
  organize: { title: "Organize PDF", description: "Reorder, rotate, and remove pages.", single: false },
  merge: { title: "Merge PDFs", description: "Combine multiple files into one PDF.", single: false },
  split: { title: "Split PDF", description: "Save page ranges as separate files.", single: true },
  extract: { title: "Extract pages", description: "Save selected pages as a new PDF.", single: true },
  "images-to-pdf": { title: "Images to PDF", description: "Combine JPG and PNG images into a PDF.", single: false },
  "pdf-to-images": { title: "PDF to images", description: "Export PDF pages as JPG or PNG images.", single: true },
  watermark: { title: "Add watermark", description: "Stamp text across every page of a PDF.", single: true },
  "page-numbers": { title: "Add page numbers", description: "Number all pages or just the ranges you choose.", single: true },
  protect: { title: "Protect PDF", description: "Require a password to open a PDF.", single: true },
  unlock: { title: "Unlock PDF", description: "Remove a PDF’s password when you know it.", single: true },
  compress: { title: "Compress PDF", description: "Optimize losslessly or try to meet a target file size.", single: true },
} as const;

export type Tool = keyof typeof tools;

// Keep the compression metadata for its implementation while the tool is parked.
export const toolGroups = [
  { title: "Pages", ids: ["organize", "merge", "split", "extract"] },
  { title: "Convert", ids: ["images-to-pdf", "pdf-to-images"] },
  { title: "Edit", ids: ["watermark", "page-numbers"] },
  { title: "Security", ids: ["protect", "unlock"] },
] as const satisfies readonly { title: string; ids: readonly Tool[] }[];

export const availableTools = toolGroups.flatMap<Tool>(({ ids }) => ids);

export function currentTool() {
  const hash = window.location.hash.slice(1);
  return availableTools.find((tool) => tool === hash) ?? null;
}
