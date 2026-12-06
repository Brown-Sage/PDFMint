import type { PDFDocumentProxy } from "pdfjs-dist";
import { exportRasterPages } from "./export-client";
import type { RasterPage } from "./images-to-pdf.service";
import { renderPdfPageImage } from "./pdf-to-images.service";
import { openPdf } from "./preview.service";

const profiles = [
  { dpi: 200, quality: 0.90 },
  { dpi: 144, quality: 0.80 },
  { dpi: 120, quality: 0.70 },
  { dpi: 96, quality: 0.60 },
  { dpi: 72, quality: 0.50 },
  { dpi: 54, quality: 0.40 },
  { dpi: 40, quality: 0.30 },
];

export interface RasterProgress {
  kind: "raster";
  attempt: number;
  total: number;
  page: number;
  pageCount: number;
}

async function renderPass(
  pdf: PDFDocumentProxy,
  profile: typeof profiles[number],
  ceiling: number,
  signal: AbortSignal,
  onPage: (page: number) => void,
) {
  const images: RasterPage[] = [];
  let imageBytes = 0;
  for (let number = 1; number <= pdf.numPages; number++) {
    signal.throwIfAborted();
    onPage(number);
    const page = await pdf.getPage(number);
    try {
      const { width, height } = page.getViewport({ scale: 1, rotation: 0 });
      const scale = Math.min(profile.dpi / 72, 4096 / Math.max(width, height), Math.sqrt(4_000_000 / (width * height)));
      const viewport = page.getViewport({ scale, rotation: 0 });
      const jpeg = await renderPdfPageImage(page, viewport, { format: "jpg", quality: profile.quality, intent: "display", signal });
      imageBytes += jpeg.size;
      // The wrapper PDF adds bytes, so this pass already can't improve on the best.
      if (imageBytes >= ceiling) return null;
      images.push({ jpeg, width, height, rotation: page.rotate });
    } finally {
      page.cleanup();
    }
  }
  return exportRasterPages(images, signal);
}

export async function compressRenderedPages(
  file: File,
  targetBytes: number,
  bestSize: number,
  signal: AbortSignal,
  onProgress: (progress: RasterProgress) => void,
) {
  const pdf = await openPdf(file, signal, { stopAtErrors: true, canvasMaxAreaInBytes: 32 * 1024 * 1024 });
  let best: ArrayBuffer | null = null;

  try {
    for (const [index, profile] of profiles.entries()) {
      const ceiling = best?.byteLength ?? bestSize;
      const candidate = await renderPass(pdf, profile, ceiling, signal, (page) => {
        onProgress({ kind: "raster", attempt: index + 1, total: profiles.length, page, pageCount: pdf.numPages });
      });
      signal.throwIfAborted();
      if (candidate && candidate.byteLength < ceiling) best = candidate;
      if (best && best.byteLength <= targetBytes) break;
      await pdf.cleanup();
    }
    return best;
  } finally {
    await pdf.loadingTask.destroy().catch(() => undefined);
  }
}
