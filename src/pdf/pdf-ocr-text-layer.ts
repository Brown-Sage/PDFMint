import fontkit from "@pdf-lib/fontkit";
import {
  beginText, endText, EncryptedPDFError, PDFAcroSignature, PDFDict, PDFDocument, PDFName, popGraphicsState,
  pushGraphicsState, setFontAndSize, setTextMatrix, setTextRenderingMode, showText, TextRenderingMode,
} from "pdf-lib";
import type { OcrPage } from "./ocr-layout";

export async function writeOcrTextLayer(file: File, pages: OcrPage[], fontData: ArrayBuffer) {
  const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }).catch((error: unknown) => {
    if (error instanceof EncryptedPDFError) throw new Error("Unlock this PDF before running OCR.");
    throw error;
  });
  const hasSignature = document.catalog.getAcroForm()?.getAllFields().some(([field]) =>
    field instanceof PDFAcroSignature && field.dict.lookupMaybe(PDFName.of("V"), PDFDict)?.has(PDFName.of("ByteRange")));
  if (hasSignature) throw new Error("This PDF is digitally signed. Run OCR on an unsigned copy to preserve the signature.");

  document.registerFontkit(fontkit);
  const font = await document.embedFont(fontData, { subset: true, customName: "NotoSans-OCR" });
  const available = new Set(font.getCharacterSet());
  const fontHeight = font.heightAtSize(1);
  let added = 0;
  for (const { index, words } of pages) {
    const operators = [];
    for (const { text, matrix: [a, b, c, d, x, y] } of words) {
      if (Array.from(text).some((char) => !available.has(char.codePointAt(0)!))) continue;
      const width = font.widthOfTextAtSize(text, 1);
      if (!(width > 0)) continue;
      operators.push(setTextMatrix(a / width, b / width, c / fontHeight, d / fontHeight, x, y), showText(font.encodeText(text)));
    }
    if (operators.length === 0) continue;

    const page = document.getPage(index);
    const fontKey = page.node.newFontDictionary(font.name, font.ref);
    page.pushOperators(pushGraphicsState(), beginText(), setFontAndSize(fontKey, 1), setTextRenderingMode(TextRenderingMode.Invisible));
    // Bound argument counts on pages with very large numbers of words.
    for (let offset = 0; offset < operators.length; offset += 1024) {
      page.pushOperators(...operators.slice(offset, offset + 1024));
    }
    page.pushOperators(endText(), popGraphicsState());
    added += 1;
  }

  if (added === 0) return { added };
  const bytes = await document.save({ updateFieldAppearances: false });
  return { added, output: new Blob([new Uint8Array(bytes)], { type: "application/pdf" }) };
}
