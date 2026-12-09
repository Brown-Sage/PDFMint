import { degrees, PDFDict, PDFDocument, PDFName, PDFRef, PDFStream } from "pdf-lib";
import { pagePoint, rectangle, visibleBox, type PageRect } from "./page-geometry";
import { addAnnotations, type Annotation } from "./pdf-annotations";
import { writeBookmarks, type Bookmark } from "./pdf-bookmarks";
import { fillFields, type FieldValue } from "./pdf-forms";

export interface SignaturePlacement {
  png: string;
  page: number;
  area: PageRect;
}

export type PdfEdit =
  | { kind: "crop"; indices: number[]; area: PageRect }
  | { kind: "annotate"; annotations: Annotation[] }
  | { kind: "bookmarks"; bookmarks: Bookmark[] }
  | { kind: "fill-and-sign"; changes: [string, FieldValue][]; signature?: SignaturePlacement }
  | { kind: "metadata" };

function removeMetadata(document: PDFDocument) {
  const { context } = document;
  const info = context.trailerInfo.Info;
  if (info instanceof PDFRef) context.delete(info);
  delete context.trailerInfo.Info;
  const key = PDFName.of("Metadata");
  for (const [, object] of context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) continue;
    const metadata = dict.get(key);
    dict.delete(key);
    if (metadata instanceof PDFRef) context.delete(metadata);
  }
}

export async function editPdf(file: File, edit: PdfEdit) {
  const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  switch (edit.kind) {
    case "crop":
      for (const index of edit.indices) {
        const page = document.getPage(index);
        const box = visibleBox(page);
        const { x, y, width, height } = edit.area;
        const area = rectangle(pagePoint(box, { x, y }), pagePoint(box, { x: x + width, y: y + height }));
        page.setCropBox(area.x, area.y, area.width, area.height);
      }
      break;
    case "annotate":
      addAnnotations(document, edit.annotations);
      break;
    case "bookmarks":
      writeBookmarks(document, edit.bookmarks);
      break;
    case "fill-and-sign": {
      fillFields(document, edit.changes);
      if (!edit.signature) break;
      const { png, page: index, area } = edit.signature;
      const page = document.getPage(index);
      const box = visibleBox(page);
      const image = await document.embedPng(png);
      const slotWidth = area.width * box.width;
      const slotHeight = area.height * box.height;
      const size = image.scaleToFit(slotWidth, slotHeight);
      const origin = box.position(
        area.x * box.width + (slotWidth - size.width) / 2,
        (1 - area.y - area.height) * box.height + (slotHeight - size.height) / 2,
      );
      page.drawImage(image, { ...origin, ...size, rotate: degrees(box.rotation) });
      break;
    }
    case "metadata":
      removeMetadata(document);
      break;
  }
  return document.save({ updateFieldAppearances: false });
}
