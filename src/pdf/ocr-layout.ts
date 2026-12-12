import type { PageViewport } from "pdfjs-dist";

export interface OcrLine {
  baseline: { x0: number; y0: number; x1: number; y1: number };
  words: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[];
}

export interface OcrWord {
  text: string;
  matrix: [number, number, number, number, number, number];
}

export interface OcrPage {
  index: number;
  words: OcrWord[];
}

export function mapOcrWords(viewport: Pick<PageViewport, "convertToPdfPoint">, lines: OcrLine[]) {
  const mapped: OcrWord[] = [];
  for (const line of lines) {
    const { x0: left, y0: start, x1: right, y1: end } = line.baseline;
    for (const word of line.words) {
      const { x0, y0, x1, y1 } = word.bbox;
      const text = word.text.normalize("NFC").trim();
      if (!text || ![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) continue;

      const height = y1 - y0;
      const baseline = start + (end - start) * (x0 - left) / (right - left);
      const y = baseline >= y0 + height / 2 && baseline <= y1 + height / 4
        ? baseline : y1 - height * 0.12;
      const [x, bottom] = viewport.convertToPdfPoint(x0, y);
      const [nextX, nextY] = viewport.convertToPdfPoint(x1, y);
      const [topX, topY] = viewport.convertToPdfPoint(x0, y - height);
      mapped.push({ text, matrix: [nextX - x, nextY - bottom, topX - x, topY - bottom, x, bottom] });
    }
  }
  return mapped;
}
