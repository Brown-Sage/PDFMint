import type { PDFDocumentProxy } from "pdfjs-dist";
import { OcrSession } from "./ocr.service";
import type { PageRect } from "./page-geometry";
import { scanSuggestions, textSuggestions } from "./redaction-layout";
import { redactionViewport } from "./redaction.service";

export type RedactionSuggestion = { page: number; areas: PageRect[]; label: string };

export async function findSensitiveInfo(
  pdf: PDFDocumentProxy, signal: AbortSignal, onProgress: (pageNumber: number, usingOcr: boolean) => void,
): Promise<RedactionSuggestion[]> {
  const suggestions: RedactionSuggestion[] = [];
  const session = new OcrSession(signal);
  try {
    for (let index = 0; index < pdf.numPages; index++) {
      signal.throwIfAborted();
      onProgress(index + 1, false);
      const page = await pdf.getPage(index + 1);
      signal.throwIfAborted();
      const view = redactionViewport(page);
      const content = await page.getTextContent();
      signal.throwIfAborted();
      if (content.items.some((item) => "str" in item && item.str.trim())) {
        textSuggestions(suggestions, index, view, content);
      } else {
        onProgress(index + 1, true);
        const { viewport, lines } = await session.recognize(page);
        signal.throwIfAborted();
        scanSuggestions(suggestions, index, view, viewport, lines);
      }
    }
    return suggestions;
  } catch (error) {
    signal.throwIfAborted();
    throw error;
  } finally {
    session.close();
  }
}
