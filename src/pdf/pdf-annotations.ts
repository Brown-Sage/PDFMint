import { PDFHexString, type PDFDocument } from "pdf-lib";
import { pagePoint, rectangle, visibleBox, type PageRect, type Point } from "./page-geometry";

export type Annotation =
  | { kind: "highlight"; page: number; areas: PageRect[] }
  | { kind: "note"; page: number; at: Point; text: string }
  | { kind: "ink"; page: number; points: Point[] };

function coordinates(points: Point[]) {
  return points.flatMap(({ x, y }) => [x, y]);
}

export function addAnnotations(document: PDFDocument, annotations: Annotation[]) {
  const { context } = document;
  for (const annotation of annotations) {
    const page = document.getPage(annotation.page);
    const box = visibleBox(page);
    const common = { Type: "Annot", P: page.ref, F: 4 };

    if (annotation.kind === "note") {
      const { x, y } = pagePoint(box, annotation.at);
      const note = context.obj({
        ...common, Subtype: "Text", Name: "Comment", C: [1, 0.82, 0.12],
        Rect: [x - 8, y - 8, x + 8, y + 8], Contents: PDFHexString.fromText(annotation.text),
      });
      page.node.addAnnot(context.register(note));
      continue;
    }

    if (annotation.kind === "highlight") {
      const quads = annotation.areas.map(({ x, y, width, height }) => [
        { x, y }, { x: x + width, y }, { x, y: y + height }, { x: x + width, y: y + height },
      ].map((point) => pagePoint(box, point)));
      const boxes = quads.map((corners) => rectangle(corners[0], corners[3]));
      const [left, bottom, right, top] = boxes.reduce(([left, bottom, right, top], { x, y, width, height }) => [
        Math.min(left, x), Math.min(bottom, y), Math.max(right, x + width), Math.max(top, y + height),
      ], [Infinity, Infinity, -Infinity, -Infinity]);
      const paths = boxes.map(({ x, y, width, height }) => [x - left, y - bottom, width, height]
        .map((number) => number.toFixed(4)).join(" ") + " re").join("\n");
      const appearance = context.flateStream(
        `q /Paint gs 1 0.82 0.12 rg\n${paths}\nf Q`,
        {
          Type: "XObject", Subtype: "Form", BBox: [0, 0, right - left, top - bottom],
          Resources: { ExtGState: { Paint: { Type: "ExtGState", ca: 0.35, BM: "Multiply" } } },
        },
      );
      const highlight = context.obj({
        ...common, Subtype: "Highlight", C: [1, 0.82, 0.12],
        Rect: [left, bottom, right, top],
        QuadPoints: coordinates(quads.flat()), AP: { N: context.register(appearance) },
      });
      page.node.addAnnot(context.register(highlight));
      continue;
    }

    if (annotation.points.length < 2) continue;
    const points = annotation.points.map((point) => pagePoint(box, point));
    const [left, bottom, right, top] = points.reduce(([left, bottom, right, top], { x, y }) => [
      Math.min(left, x), Math.min(bottom, y), Math.max(right, x), Math.max(top, y),
    ], [Infinity, Infinity, -Infinity, -Infinity]);
    const x = left - 2;
    const y = bottom - 2;
    const path = points.map((point, index) => `${point.x - x} ${point.y - y} ${index ? "l" : "m"}`).join("\n");
    const appearance = context.flateStream(`q 0.13 0.29 0.54 RG 2 w 1 J 1 j\n${path}\nS Q`, {
      Type: "XObject", Subtype: "Form", BBox: [0, 0, right + 2 - x, top + 2 - y], Resources: {},
    });
    const ink = context.obj({
      ...common, Subtype: "Ink", C: [0.13, 0.29, 0.54], BS: { W: 2, S: "S" },
      Rect: [x, y, right + 2, top + 2], InkList: [coordinates(points)], AP: { N: context.register(appearance) },
    });
    page.node.addAnnot(context.register(ink));
  }
}
