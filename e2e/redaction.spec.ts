import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { degrees, PDFDocument, PDFName, PDFNumber, rgb, StandardFonts } from "pdf-lib";
import { getDocument, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

async function openRedaction(page: Page, pdf: PDFDocument) {
  await page.goto("./");
  await page.getByRole("link", { name: /^Redact PDF/ }).click();
  await expect(page.getByRole("button", { name: "Choose a PDF" })).toBeEnabled();
  const bytes = await pdf.save();
  await page.getByLabel("Select PDF files").setInputFiles({ name: "Review.pdf", mimeType: "application/pdf", buffer: Buffer.from(bytes) });
  await expect(page.getByRole("group", { name: "Draw a redaction area on page 1" })).toBeVisible();
  return bytes;
}

async function drawBox(page: Page, left: number, top: number, right: number, bottom: number) {
  const surface = page.getByRole("group", { name: /Draw a redaction area on page/ });
  await surface.scrollIntoViewIfNeeded();
  const bounds = await surface.boundingBox();
  if (!bounds) throw new Error("No page preview.");
  const { x, y, width, height } = bounds;
  await page.mouse.move(x + left * width, y + top * height);
  await page.mouse.down();
  await page.mouse.move(x + right * width, y + bottom * height, { steps: 5 });
  await page.mouse.up();
}

async function applyAndDownload(page: Page) {
  await page.getByRole("button", { name: "Apply redactions" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download redacted PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Review-redacted.pdf");
  return Uint8Array.from(await readFile(await file.path()));
}

async function pagePixels(pdf: PDFDocumentProxy, pageNumber: number) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const factory = pdf.canvasFactory as {
    create(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D };
  };
  const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas, viewport }).promise;
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  return {
    pixel(x: number, y: number) {
      const offset = (Math.floor(y * height) * width + Math.floor(x * width)) * 4;
      return data.slice(offset, offset + 3);
    },
    countDark(left: number, top: number, right: number, bottom: number) {
      let count = 0;
      for (let y = Math.floor(top * height); y < bottom * height; y++) {
        for (let x = Math.floor(left * width); x < right * width; x++) {
          const i = (y * width + x) * 4;
          if (data[i] < 80 && data[i + 1] < 80 && data[i + 2] < 80) count++;
        }
      }
      return count;
    },
  };
}

test("manual redaction replaces source objects and masks the rotated, cropped page offline", async ({ page, context }) => {
  const input = await PDFDocument.create();
  const first = input.addPage([300, 430]);
  first.setCropBox(20.25, 30.5, 200.25, 320.25);
  first.setRotation(degrees(90));
  first.node.set(PDFName.of("UserUnit"), PDFNumber.of(1.25));
  first.drawRectangle({ x: 50, y: 75, width: 32, height: 40, color: rgb(1, 0, 0) });
  first.drawRectangle({ x: 140, y: 210, width: 40, height: 50, color: rgb(0, 0, 1) });
  first.drawText("Private text", { x: 50, y: 90, size: 8 });
  input.setTitle("Private title");
  await input.attach(Uint8Array.of(1, 2, 3), "private.txt");
  input.getForm().createTextField("Private form").addToPage(first, { x: 50, y: 270, width: 50, height: 20 });
  const second = input.addPage([180, 240]);
  second.drawRectangle({ x: 45, y: 60, width: 90, height: 120, color: rgb(0, 1, 0) });
  second.drawText("Public label", { x: 32, y: 215, size: 12 });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const originalBytes = await openRedaction(page, input);
  await context.setOffline(true);
  const apply = page.getByRole("button", { name: "Apply redactions" });
  await expect(apply).toBeDisabled();
  await drawBox(page, 0.12, 0.12, 0.30, 0.35);
  await expect(apply).toBeEnabled();
  await page.getByRole("button", { name: "Remove mark" }).click();
  await expect(apply).toBeDisabled();
  await drawBox(page, 0.30, 0.35, 0.12, 0.12);
  const bytes = await applyAndDownload(page);

  const outputDoc = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(outputDoc.getPageCount()).toBe(2);
  expect(outputDoc.getPage(0).getWidth()).toBeCloseTo(320.25 * 1.25);
  expect(outputDoc.getPage(0).getHeight()).toBeCloseTo(200.25 * 1.25);
  expect(outputDoc.getPage(0).getRotation().angle).toBe(0);
  expect(outputDoc.getPage(1).getSize()).toEqual({ width: 180, height: 240 });
  expect(outputDoc.getTitle()).toBeUndefined();
  expect(outputDoc.catalog.has(PDFName.of("AcroForm"))).toBe(false);
  const original = getDocument({ data: Uint8Array.from(originalBytes), useSystemFonts: true });
  const redacted = getDocument({ data: bytes, useSystemFonts: true });
  try {
    const result = await redacted.promise;
    expect(await result.getAttachments()).toBeNull();
    for (let i = 1; i <= 2; i++) expect((await (await result.getPage(i)).getTextContent()).items).toHaveLength(0);
    expect((await (await result.getPage(1)).getAnnotations()).length).toBe(0);
    const originalPixels = await pagePixels(await original.promise, 1);
    const resultPixels = await pagePixels(result, 1);
    expect(originalPixels.pixel(0.2, 0.2)[0]).toBeGreaterThan(240);
    expect(Math.max(...resultPixels.pixel(0.2, 0.2))).toBeLessThan(16);
    expect(resultPixels.pixel(0.62, 0.67)[2]).toBeGreaterThan(240);
    expect((await pagePixels(result, 2)).pixel(0.5, 0.5)[1]).toBeGreaterThan(240);
  } finally {
    await Promise.all([original.destroy(), redacted.destroy()]);
  }
});

test("reviews text and OCR suggestions without applying rejected matches", async ({ page }) => {
  const input = await PDFDocument.create();
  const font = await input.embedFont(StandardFonts.Helvetica);
  const first = input.addPage([360, 200]);
  first.drawText("private", { x: 30, y: 143, size: 16, font });
  first.drawText("@example.com", { x: 30 + font.widthOfTextAtSize("private", 16), y: 143, size: 16, font });
  first.drawText("public@example.org", { x: 30, y: 53, size: 16, font });
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, 1080, 600);
    context.fillStyle = "black";
    context.font = "52px sans-serif";
    context.fillText("scans@example.net", 90, 174);
    return canvas.toDataURL();
  });
  const scan = await input.embedPng(png);
  input.addPage([360, 200]).drawImage(scan, { x: 0, y: 0, width: 360, height: 200 });

  await page.setViewportSize({ width: 375, height: 800 });
  await openRedaction(page, input);
  const model = "**/ocr/eng.traineddata.gz";
  const requested = page.waitForEvent("request", (request) => request.url().endsWith(".traineddata.gz"));
  await page.route(model, () => {});
  await page.getByRole("button", { name: "Find sensitive info" }).click();
  await requested;
  await page.getByRole("button", { name: "Cancel scan" }).click();
  await expect(page.getByText("Scan canceled.")).toBeVisible();
  await page.unroute(model);
  await page.getByRole("button", { name: "Find sensitive info" }).click();
  await expect(page.getByText("3 suggestions to review.")).toBeVisible({ timeout: 15_000 });
  const reviews = page.getByRole("region", { name: "Review marks" }).getByRole("listitem");
  await expect(reviews).toHaveCount(3);
  await expect(reviews.getByText(/@example/)).toHaveCount(0);
  await reviews.nth(0).getByRole("button", { name: "Approve" }).click();
  const apply = page.getByRole("button", { name: "Apply redactions" });
  await expect(apply).toBeDisabled();
  await reviews.nth(1).getByRole("button", { name: "Reject" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(reviews).toHaveCount(3);
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(reviews).toHaveCount(2);
  await reviews.nth(1).getByRole("button", { name: /Show Email .* on page 2/ }).click();
  await expect(page.getByRole("group", { name: "Draw a redaction area on page 2" })).toBeVisible();
  await reviews.nth(1).getByRole("button", { name: "Approve" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const bytes = await applyAndDownload(page);
  const pdf = getDocument({ data: bytes, useSystemFonts: true });
  try {
    const result = await pdf.promise;
    const text = await pagePixels(result, 1);
    expect(Math.max(...text.pixel(0.21, 0.25))).toBeLessThan(20);
    expect(text.countDark(0.08, 0.65, 0.52, 0.76)).toBeGreaterThan(100);
    expect(Math.min(...text.pixel(0.1, 0.653))).toBeGreaterThan(230);
    expect(Math.max(...(await pagePixels(result, 2)).pixel(0.22, 0.264))).toBeLessThan(20);
  } finally {
    await pdf.destroy();
  }
  await page.getByLabel("Continue in another tool").selectOption("pdf-to-text");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Extract text" }).click();
  await expect(page.getByText("2 selected pages had no selectable text.")).toBeVisible();
});

test("rejects out-of-bounds coordinate marks and invalidates stale exports", async ({ page }) => {
  const input = await PDFDocument.create();
  input.addPage([260, 320]).drawText("Private");
  await openRedaction(page, input);
  await page.getByText("Enter an area by coordinates").click();
  await page.getByLabel("Left %", { exact: true }).fill("90");
  await page.getByLabel("Top %", { exact: true }).fill("10");
  await page.getByLabel("Width %", { exact: true }).fill("20");
  await page.getByLabel("Height %", { exact: true }).fill("20");
  await page.getByRole("button", { name: "Mark area" }).click();
  await expect(page.getByRole("alert")).toContainText("cannot exceed 100%");
  const apply = page.getByRole("button", { name: "Apply redactions" });
  await expect(apply).toBeDisabled();
  await page.getByLabel("Left %", { exact: true }).fill("80");
  await page.getByRole("button", { name: "Mark area" }).click();
  await apply.click();
  const download = page.getByRole("button", { name: "Download redacted PDF" });
  await expect(download).toBeEnabled();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(download).toHaveCount(0);
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(apply).toBeEnabled();
  await page.getByRole("button", { name: "Remove mark" }).click();
  await expect(download).toHaveCount(0);
  await expect(apply).toBeDisabled();
});
