import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

export type PdfStamp = { kind: "watermark"; text: string; opacity: number };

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

function watermark(page: PDFPage, font: PDFFont, stamp: PdfStamp) {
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

export async function stampPdf({ file, stamp, previewPage }: StampRequest) {
  const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  try {
    font.encodeText(stamp.text);
  } catch {
    throw new Error("The watermark contains characters this PDF font cannot display. Use Latin letters, numbers, or common punctuation.");
  }

  if (previewPage !== undefined) {
    const page = document.getPage(previewPage);
    watermark(page, font, stamp);
    const preview = await PDFDocument.create();
    const [copy] = await preview.copyPages(document, [previewPage]);
    preview.addPage(copy);
    return preview.save();
  }

  document.getPages().forEach((page) => watermark(page, font, stamp));
  return document.save();
}
