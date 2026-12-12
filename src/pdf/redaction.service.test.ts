import { degrees, PDFDocument, PDFName, PDFNumber } from "pdf-lib";
import { getDocument, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, expect, it } from "vitest";
import { exportRedactedPdf, redactionViewport } from "./redaction.service";

let pdf: PDFDocumentProxy;

beforeAll(async () => {
  const source = await PDFDocument.create();
  const page = source.addPage([720, 510]);
  page.setCropBox(72, 24, 301.25, 410.75);
  page.setRotation(degrees(90));
  page.node.set(PDFName.of("UserUnit"), PDFNumber.of(2));
  source.addPage([14_400, 14_400]);
  source.addPage([14_400, 100]);
  const task = getDocument({ data: await source.save(), stopAtErrors: true });
  pdf = await task.promise;
  return () => task.destroy();
});

const area = { x: 0.25, y: 0.5, width: 0.5, height: 0.125 };
const approved = { page: 0, areas: [area] };

it.each([
  { reason: "no approvals", marks: [] },
  { reason: "a mark without any rectangles", marks: [approved, { page: 1, areas: [] }] },
  { reason: "a negative page", marks: [approved, { page: -1, areas: [area] }] },
  { reason: "a fractional page", marks: [approved, { page: 1.5, areas: [area] }] },
  { reason: "a page after the last one", marks: [approved, { page: 3, areas: [area] }] },
])("refuses to export with $reason", async ({ marks }) => {
  const completed: number[] = [];
  await expect(exportRedactedPdf(pdf, marks, new AbortController().signal, (page) => completed.push(page)))
    .rejects.toThrow(/redaction/i);
  expect(completed).toEqual([]);
});

it.each([
  { x: -0.001 }, { y: NaN }, { width: Infinity }, { width: 0 }, { height: -0.125 },
  { x: 0.501 }, { y: 0.876 }, { x: 1, width: Number.MIN_VALUE },
])("rejects an invalid rectangle in a multi-area approval: %o", async (invalid) => {
  const marks = [approved, { page: 1, areas: [area, { ...area, ...invalid }] }];
  const completed: number[] = [];
  await expect(exportRedactedPdf(pdf, marks, new AbortController().signal, (page) => completed.push(page)))
    .rejects.toThrow(/redaction/i);
  expect(completed).toEqual([]);
});

it("honors cancellation before loading or rasterizing any page", async () => {
  const signal = AbortSignal.abort();
  const completed: number[] = [];
  await expect(exportRedactedPdf(pdf, [approved], signal, (page) => completed.push(page))).rejects.toBe(signal.reason);
  expect(completed).toEqual([]);
});

it("renders the rotated visible crop in physical units at readable resolution", async () => {
  const viewport = redactionViewport(await pdf.getPage(1));
  expect(viewport.width / viewport.scale).toBeCloseTo(821.5);
  expect(viewport.height / viewport.scale).toBeCloseTo(602.5);
  expect(viewport.scale * 72).toBeGreaterThanOrEqual(180);
});

it.each([2, 3])("fits oversized page %i within both canvas limits after rounding", async (number) => {
  const viewport = redactionViewport(await pdf.getPage(number));
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  expect(width * height).toBeLessThanOrEqual(10_000_000);
  expect(Math.max(width, height)).toBeLessThanOrEqual(8192);
});
