import { information, type InfoPage } from "./information.ts";

export const tools = {
  organize: { slug: "organize-pdf", title: "Organize PDF", description: "Reorder, rotate, and remove pages.", single: false },
  merge: { slug: "merge-pdf", title: "Merge PDFs", description: "Combine multiple files into one PDF.", single: false },
  split: { slug: "split-pdf", title: "Split PDF", description: "Save page ranges as separate files.", single: true },
  extract: { slug: "extract-pdf-pages", title: "Extract pages", description: "Save selected pages as a new PDF.", single: true },
  "images-to-pdf": { slug: "jpg-to-pdf", title: "Images to PDF", description: "Combine JPG and PNG images into a PDF.", single: false },
  "pdf-to-images": { slug: "pdf-to-jpg", title: "PDF to images", description: "Export PDF pages as JPG or PNG images.", single: true },
  "pdf-to-text": { slug: "pdf-to-text", title: "PDF to text", description: "Copy or download selectable text from PDF pages.", single: true },
  ocr: { slug: "ocr-pdf", title: "OCR PDF", description: "Make scanned English PDFs searchable and selectable.", single: true },
  crop: { slug: "crop-pdf", title: "Crop PDF", description: "Trim margins on one page, a range, or the whole PDF.", single: true },
  "fill-and-sign": { slug: "fill-and-sign-pdf", title: "Fill and sign", description: "Fill form fields and place a typed or drawn signature.", single: true },
  annotate: { slug: "annotate-pdf", title: "Annotate PDF", description: "Highlight, add notes, and draw on PDF pages.", single: true },
  replace: { slug: "find-and-replace-pdf-text", title: "Find and replace text", description: "Search and replace selectable text in a PDF.", single: true },
  bookmarks: { slug: "edit-pdf-bookmarks", title: "Edit bookmarks", description: "View and edit the document outline.", single: true },
  metadata: { slug: "remove-pdf-metadata", title: "Remove metadata", description: "Inspect and remove document properties and XMP metadata.", single: true },
  redact: { slug: "redact-pdf", title: "Redact PDF", description: "Permanently remove sensitive text and images from a copy.", single: true },
  watermark: { slug: "watermark-pdf", title: "Add watermark", description: "Stamp text across every page of a PDF.", single: true },
  "page-numbers": { slug: "add-pdf-page-numbers", title: "Add page numbers", description: "Number all pages or just the ranges you choose.", single: true },
  protect: { slug: "password-protect-pdf", title: "Protect PDF", description: "Require a password to open a PDF.", single: true },
  unlock: { slug: "unlock-pdf", title: "Unlock PDF", description: "Remove a PDF’s password when you know it.", single: true },
  compress: { slug: "compress-pdf", title: "Compress PDF", description: "Make one or more PDFs smaller at your chosen quality level.", single: false },
} as const;

export type Tool = keyof typeof tools;

export const toolGroups = [
  { title: "Pages", ids: ["organize", "merge", "split", "extract", "crop", "bookmarks", "compress"] },
  { title: "Convert", ids: ["images-to-pdf", "pdf-to-images", "pdf-to-text", "ocr"] },
  { title: "Edit", ids: ["watermark", "page-numbers", "fill-and-sign", "annotate", "replace"] },
  { title: "Security", ids: ["protect", "unlock", "metadata", "redact"] },
] as const satisfies readonly { title: string; ids: readonly Tool[] }[];

export const availableTools = toolGroups.flatMap<Tool>(({ ids }) => ids);

export type SitePage = Tool | InfoPage | null;

export function pagePath(page: SitePage): string {
  if (!page) return "";
  return `${typeof page === "string" ? tools[page].slug : page.slug}/`;
}

export function pageForUrl(url: URL): SitePage | undefined {
  const base = new URL(document.baseURI);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return undefined;

  const path = url.pathname.slice(base.pathname.length);
  if (!path) return null;

  const slug = path.endsWith("/") ? path.slice(0, -1) : path;
  return availableTools.find((tool) => tools[tool].slug === slug)
    ?? information.find((page) => page.slug === slug);
}

export function currentPage(url = new URL(window.location.href)): SitePage {
  const tool = pageForUrl(url);
  if (tool !== null) return tool ?? null;

  const hash = url.hash.slice(1);
  return availableTools.find((id) => id === hash) ?? null;
}
