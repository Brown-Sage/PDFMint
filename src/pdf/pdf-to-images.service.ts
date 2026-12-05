import { zip } from "fflate";
import type { PDFDocumentProxy } from "pdfjs-dist";

export type ImageFormat = "png" | "jpg";

const maxPixels = 24_000_000;
const maxZipBytes = 256 * 1024 * 1024;

export function pageImageName(pageNumber: number, format: ImageFormat) {
  return `page-${String(pageNumber).padStart(3, "0")}.${format}`;
}

async function renderImage(pdf: PDFDocumentProxy, pageNumber: number, format: ImageFormat, scale: number) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  if (width * height > maxPixels || Math.max(width, height) > 8192) {
    throw new Error(`Page ${pageNumber} is too large at this resolution. Choose a lower resolution.`);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    await page.render({ canvas, viewport, background: "#ffffff", intent: "print" }).promise;
    const type = format === "png" ? "image/png" : "image/jpeg";
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob && blob.type === type) resolve(blob);
        else reject(new Error(`Could not encode page ${pageNumber} as ${format.toUpperCase()}.`));
      }, type, 0.92);
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function exportPageImages(
  pdf: PDFDocumentProxy,
  indices: number[],
  format: ImageFormat,
  scale: number,
) {
  if (indices.length === 0) throw new Error("Choose at least one page.");
  if (indices.length === 1) return renderImage(pdf, indices[0] + 1, format, scale);

  const entries: Record<string, Uint8Array> = {};
  let total = 0;
  for (const index of indices) {
    const pageNumber = index + 1;
    const image = await renderImage(pdf, pageNumber, format, scale);
    total += image.size;
    if (total > maxZipBytes) throw new Error("The images exceed 256 MB. Choose fewer pages or lower the resolution.");
    entries[pageImageName(pageNumber, format)] = new Uint8Array(await image.arrayBuffer());
  }
  return new Promise<Blob>((resolve, reject) => {
    zip(entries, { level: 0 }, (error, bytes) => {
      if (error) reject(error);
      else resolve(new Blob([bytes], { type: "application/zip" }));
    });
  });
}
