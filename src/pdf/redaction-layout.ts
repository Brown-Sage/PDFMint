import type { PageViewport } from "pdfjs-dist";
import type { TextContent, TextItem, TextStyle } from "pdfjs-dist/types/src/display/api";
import type { OcrLine } from "./ocr-layout";
import type { PageRect } from "./page-geometry";
import type { RedactionSuggestion } from "./redaction-detection";
import { sensitiveSpans } from "./redaction-patterns";

type Size = Pick<PageViewport, "width" | "height">;
type Viewport = Size & Pick<PageViewport, "transform">;
type Area = (start: number, end: number) => PageRect | undefined;

function clipped(view: Size, left: number, top: number, right: number, bottom: number): PageRect | undefined {
  // Preview and export both round the bitmap dimensions up. Round the mask
  // outward too, so fractional character edges stay inside the suggestion.
  const width = Math.ceil(view.width);
  const height = Math.ceil(view.height);
  const x = Math.max(0, Math.floor(left)) / width;
  const y = Math.max(0, Math.floor(top)) / height;
  const x1 = Math.min(1, Math.ceil(right) / width);
  const y1 = Math.min(1, Math.ceil(bottom) / height);
  if (x1 > x && y1 > y) return { x, y, width: x1 - x, height: y1 - y };
}

// Match a visual line, then project each match back onto only the runs it spans.
class Line {
  private text = "";
  private parts: { start: number; end: number; area: Area }[] = [];

  constructor(private readonly results: RedactionSuggestion[], private readonly page: number) {}

  append(text: string, space: boolean, area: Area) {
    if (space) this.text += " ";
    const start = this.text.length;
    this.text += text;
    this.parts.push({ start, end: this.text.length, area });
  }

  finish() {
    if (!this.text) return;
    let first = 0;
    let previousEnd = 0;
    for (const { start, end, label } of sensitiveSpans(this.text)) {
      if (start < previousEnd) continue;
      previousEnd = end;
      while (this.parts[first].end <= start) first++;
      const areas: PageRect[] = [];
      for (let i = first; i < this.parts.length && this.parts[i].start < end; i++) {
        const part = this.parts[i];
        const area = part.area(Math.max(start, part.start) - part.start, Math.min(end, part.end) - part.start);
        if (area) areas.push(area);
      }
      if (areas.length) this.results.push({ page: this.page, areas, label });
    }
    this.parts.length = 0;
    this.text = "";
  }
}

interface Run {
  x: number; y: number;
  dx: number; dy: number;
  upX: number; upY: number;
  em: number; width: number;
}

function textRun(item: TextItem, style: TextStyle): Run {
  const [a, b, c, d, x, y] = item.transform;
  const scale = Math.hypot(a, b);
  const dx = (style.vertical ? b : a) / scale;
  const dy = (style.vertical ? -a : b) / scale;
  const upX = style.vertical ? a : c;
  const upY = style.vertical ? b : d;
  const em = Math.hypot(upX, upY);
  const width = style.vertical ? item.height : item.width;
  return { x, y, dx, dy, upX, upY, em, width };
}

function textArea(view: Viewport, run: Run, style: TextStyle, start: number, end: number) {
  const { x, y, dx, dy, upX, upY, em } = run;
  // The PDF text matrix supplies the baseline and ascent vectors. Apply the
  // full viewport transform (including crop, UserUnit and page rotation) to
  // the center and both half-axes of the padded character box.
  const ascent = Math.max(style.ascent || 0, 0.8) + 0.08;
  const descent = Math.max(-style.descent || 0, 0.22) + 0.08;
  const mid = (start + end) / 2;
  const rise = (ascent - descent) / 2;
  const cx = x + dx * mid + upX * rise;
  const cy = y + dy * mid + upY * rise;
  const halfWidth = (end - start) / 2 + em * 0.16;
  const halfHeight = (ascent + descent) / 2;
  const [a, b, c, d, e, f] = view.transform;
  const vx = a * cx + c * cy + e;
  const vy = b * cx + d * cy + f;
  const rx = Math.abs(a * dx + c * dy) * halfWidth + Math.abs(a * upX + c * upY) * halfHeight;
  const ry = Math.abs(b * dx + d * dy) * halfWidth + Math.abs(b * upX + d * upY) * halfHeight;
  return clipped(view, vx - rx, vy - ry, vx + rx, vy + ry);
}

export function textSuggestions(results: RedactionSuggestion[], page: number, view: Viewport, content: TextContent) {
  const line = new Line(results, page);
  let previous: Run | undefined;
  let space = false;
  let context: CanvasRenderingContext2D | null | undefined;
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const { str } = item;
    if (str.trim()) {
      const style = content.styles[item.fontName];
      const run = textRun(item, style);
      if (previous) {
        const { dx, dy, width } = previous;
        const x = run.x - previous.x;
        const y = run.y - previous.y;
        const em = Math.max(previous.em, run.em);
        const gap = x * dx + y * dy - width;
        if (dx * run.dx + dy * run.dy < 0.99 || Math.abs(x * dy - y * dx) > 0.3 * em ||
          gap < -0.35 * em || gap > 1.5 * em) {
          line.finish();
          space = false;
        } else if (gap > 0.16 * em) space = true;
      }

      // PDF.js gives a width for the entire run, not individual glyphs.
      // Estimate partial advances with the same fallback family as its text
      // layer, scaled to the real run width. Each substring is measured once.
      let total = 0;
      let cursor = 0;
      let advance = 0;
      line.append(str, space, (start, end) => {
        let left = start / str.length;
        let right = end / str.length;
        if (item.dir !== "ltr" || style.vertical) {
          left = 0;
          right = 1;
        } else if ((start || end < str.length) && style.fontFamily !== "monospace") {
          if (context === undefined) context = document.createElement("canvas").getContext("2d");
          if (context) {
            context.font = `100px ${style.fontFamily}`;
            total ||= context.measureText(str).width;
            if (total) {
              advance += context.measureText(str.slice(cursor, start)).width;
              left = advance / total;
              advance += context.measureText(str.slice(start, end)).width;
              right = advance / total;
              cursor = end;
            }
          }
        }
        return textArea(view, run, style, left * run.width, right * run.width);
      });
      previous = run;
      space = false;
    } else if (str) space = true;
    if (item.hasEOL) {
      line.finish();
      previous = undefined;
      space = false;
    }
  }
  line.finish();
}

export function scanSuggestions(results: RedactionSuggestion[], page: number, view: Size, scan: Size, lines: OcrLine[]) {
  const line = new Line(results, page);
  const sx = view.width / scan.width;
  const sy = view.height / scan.height;
  for (const { words } of lines) {
    let previous: OcrLine["words"][number] | undefined;
    for (const word of words) {
      const text = word.text.trim();
      const { x0, y0, x1, y1 } = word.bbox;
      if (!text || x1 <= x0 || y1 <= y0) continue;
      const height = y1 - y0;
      const gap = previous ? x0 - previous.bbox.x1 : 0;
      const em = previous ? Math.max(height, previous.bbox.y1 - previous.bbox.y0) : height;
      if (gap > 2 * em) line.finish();
      const space = gap > 0.15 * em && !previous?.text.endsWith("@") && !text.startsWith("@");
      const pad = Math.max(2, height * 0.1);
      line.append(text, space, () => clipped(view,
        (x0 - pad) * sx, (y0 - pad) * sy, (x1 + pad) * sx, (y1 + pad) * sy));
      previous = word;
    }
    line.finish();
  }
}
