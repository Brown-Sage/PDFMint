import { degrees, PDFDocument } from "pdf-lib";

export type ImagePageSize = "fit" | "a4" | "letter";

export interface ImagePdfRequest {
  images: File[];
  pageSize: ImagePageSize;
}

export interface RasterPage {
  jpeg: Blob;
  width: number;
  height: number;
  rotation: number;
}

export async function rasterPagesToPdf(pages: RasterPage[]) {
  const pdf = await PDFDocument.create();
  for (const { jpeg, width, height, rotation } of pages) {
    const image = await pdf.embedJpg(await jpeg.arrayBuffer());
    const page = pdf.addPage([width, height]);
    page.setRotation(degrees(rotation));
    page.drawImage(image, { x: 0, y: 0, width, height });
  }
  return pdf.save();
}

async function embedImage(pdf: PDFDocument, file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return pdf.embedPng(bytes);
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Expected a JPEG or PNG image.");

  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    // The browser applies camera orientation metadata before the image is embedded.
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create an image canvas.");
    context.drawImage(image, 0, 0);
    const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
    return pdf.embedJpg(await jpeg.arrayBuffer());
  } finally {
    image.close();
  }
}

export async function imagesToPdf({ images, pageSize }: ImagePdfRequest) {
  if (images.length === 0) throw new Error("Add at least one image.");

  const pdf = await PDFDocument.create();
  for (const file of images) {
    try {
      const image = await embedImage(pdf, file);
      if (pageSize === "fit") {
        const scale = Math.min(0.75, 14400 / Math.max(image.width, image.height));
        const fitted = image.scale(scale);
        const page = pdf.addPage([fitted.width, fitted.height]);
        page.drawImage(image, { x: 0, y: 0, ...fitted });
      } else {
        const paper = pageSize === "a4" ? [595.28, 841.89] : [612, 792];
        const [width, height] = image.width > image.height ? paper.reverse() : paper;
        const page = pdf.addPage([width, height]);
        const fitted = image.scaleToFit(width - 48, height - 48);
        page.drawImage(image, {
          x: (width - fitted.width) / 2,
          y: (height - fitted.height) / 2,
          ...fitted,
        });
      }
    } catch {
      throw new Error(`Could not read “${file.name}” as a JPG or PNG. Remove it or try a different copy.`);
    }
  }
  return pdf.save();
}
