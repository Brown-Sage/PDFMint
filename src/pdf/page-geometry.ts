import type { PDFPage } from "pdf-lib";

export interface Point { x: number; y: number }
export interface PageRect extends Point { width: number; height: number }

export function rectangle(from: Point, to: Point): PageRect {
  return {
    x: Math.min(from.x, to.x), y: Math.min(from.y, to.y),
    width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y),
  };
}

// PDF coordinates have a bottom-left origin; the preview uses the rotated visible box.
export function visibleBox(page: PDFPage) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const left = Math.max(crop.x, media.x);
  const bottom = Math.max(crop.y, media.y);
  const right = Math.min(crop.x + crop.width, media.x + media.width);
  const top = Math.min(crop.y + crop.height, media.y + media.height);
  const { x, y, width, height } = right > left && top > bottom
    ? { x: left, y: bottom, width: right - left, height: top - bottom } : media;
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

export function pagePoint(box: ReturnType<typeof visibleBox>, point: Point) {
  return box.position(point.x * box.width, (1 - point.y) * box.height);
}
