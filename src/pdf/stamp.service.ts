import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

export type NumberPlacement = "bottom-center" | "bottom-right" | "top-right";
type Watermark = { kind: "watermark"; text: string; opacity: number };
type PageNumbers = { kind: "page-numbers"; indices: number[]; start: number; placement: NumberPlacement };

export type PdfStamp = Watermark | PageNumbers;

export interface StampRequest {
  file: File;
  stamp: PdfStamp;
  previewPage?: number;
}

function visibleBox(page: PDFPage) {
  const { x, y, width, height } = page.getCropBox();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const swapped = rotation === 90 || rotation === 270;
  return {
    width: swapped ? height : width,
    height: swapped ? width : height,
    rotation,
    position(left: number, bottom: number) {
      switch (rotation) {
        case 90: return { x: x + width - bottom, y: y + left };
        case 180: return { x: x + width - left, y: y + height - bottom };
        case 270: return { x: x + bottom, y: y + height - left };
        default: return { x: x + left, y: y + bottom };
      }
    },
  };
}

function watermark(page: PDFPage, font: PDFFont, stamp: Watermark) {
  const box = visibleBox(page);
  const angle = 35;
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const unitWidth = font.widthOfTextAtSize(stamp.text, 1);
  const unitHeight = font.heightAtSize(1);
  const size = Math.min(
    72,
    box.width * 0.8 / (cos * unitWidth + sin * unitHeight),
    box.height * 0.8 / (sin * unitWidth + cos * unitHeight),
  );
  const width = unitWidth * size;
  const height = unitHeight * size;
  const x = (box.width - cos * width + sin * height) / 2;
  const y = (box.height - sin * width - cos * height) / 2;
  page.drawText(stamp.text, {
    ...box.position(x, y),
    rotate: degrees(box.rotation + angle),
    font,
    size,
    color: rgb(0.27, 0.3, 0.4),
    opacity: stamp.opacity,
  });
}

function pageNumber(page: PDFPage, font: PDFFont, text: string, placement: NumberPlacement) {
  const box = visibleBox(page);
  const margin = Math.min(24, box.width * 0.1, box.height * 0.1);
  const size = Math.min(12, box.height * 0.15, (box.width - margin * 2) / font.widthOfTextAtSize(text, 1));
  const width = font.widthOfTextAtSize(text, size);
  const height = font.heightAtSize(size);
  const x = placement === "bottom-center" ? (box.width - width) / 2 : box.width - width - margin;
  const y = placement === "top-right" ? box.height - height - margin : margin;

  page.drawText(text, {
    ...box.position(x, y),
    rotate: degrees(box.rotation),
    font,
    size,
    color: rgb(0.16, 0.18, 0.23),
  });
}

export async function stampPdf({ file, stamp, previewPage }: StampRequest) {
  const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  const font = await document.embedFont(stamp.kind === "watermark" ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const indices = stamp.kind === "page-numbers" ? stamp.indices : document.getPageIndices();
  if (stamp.kind === "watermark") {
    try {
      font.encodeText(stamp.text);
    } catch {
      throw new Error("The watermark contains characters this PDF font cannot display. Use Latin letters, numbers, or common punctuation.");
    }
  }

  function apply(index: number, order: number) {
    const page = document.getPage(index);
    if (stamp.kind === "watermark") watermark(page, font, stamp);
    else pageNumber(page, font, String(stamp.start + order), stamp.placement);
  }

  if (previewPage !== undefined) {
    apply(previewPage, indices.indexOf(previewPage));
    const preview = await PDFDocument.create();
    const [copy] = await preview.copyPages(document, [previewPage]);
    preview.addPage(copy);
    return preview.save();
  }

  indices.forEach(apply);
  return document.save();
}
