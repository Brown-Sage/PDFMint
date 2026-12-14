import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";
import { decodePDFRawStream, degrees, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, rgb, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { pagePath, type Tool } from "../src/app/tools";

type PageDimensions = [width: number, height: number, rotation: number];

async function samplePdf(name: string, dimensions: PageDimensions[]) {
  const pdf = await PDFDocument.create();
  for (const [width, height, angle] of dimensions) {
    const page = pdf.addPage([width, height]);
    page.setRotation(degrees(angle));
    page.drawRectangle({ x: 20, y: 20, width: width - 40, height: height - 40, color: rgb(0.1, 0.3, 0.8) });
  }
  return { name, mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) };
}

const report = await samplePdf("Report.pdf", [[200, 300, 0], [220, 320, 90], [230, 330, 0]]);
const appendix = await samplePdf("Appendix.pdf", [[240, 160, 0]]);

async function openTool(page: Page, tool: Tool | "", chooseLabel = "Choose a PDF") {
  await page.goto(`./${pagePath(tool || null)}`);
  await expect(page.getByRole("button", { name: chooseLabel, exact: true })).toBeEnabled();
}

async function downloadFile(page: Page, label: string) {
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: label, exact: true }).click();
  const download = await downloadEvent;
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

async function dimensions(bytes: Uint8Array): Promise<PageDimensions[]> {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => [page.getWidth(), page.getHeight(), page.getRotation().angle]);
}

async function pageCommands(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => {
    const contents = page.node.Contents();
    if (!contents) return "";
    if (!(contents instanceof PDFArray)) throw new Error("Expected PDF content streams.");
    return Array.from({ length: contents.size() }, (_, index) =>
      new TextDecoder().decode(decodePDFRawStream(contents.lookup(index, PDFRawStream)).decode()),
    ).join("\n");
  });
}

async function scannedPdf(page: Page) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 440;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "black";
    context.font = "bold 46px sans-serif";
    context.fillText("Search this scanned page.", 48, 114);
    context.font = "34px sans-serif";
    context.fillText("PDF Workbench keeps the scan.", 48, 182);
    return canvas.toDataURL("image/png");
  });
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(png);
  const rotated = pdf.addPage([260, 400]);
  rotated.setCropBox(20, 20, 220, 360);
  rotated.setRotation(degrees(90));
  rotated.node.set(PDFName.of("UserUnit"), PDFNumber.of(1.5));
  rotated.drawImage(image, { x: 240, y: 20, width: 360, height: 220, rotate: degrees(90) });
  pdf.addPage([360, 220]).drawText("Existing selectable text");
  pdf.addPage([360, 220]);
  pdf.addPage([360, 220]).drawImage(image, { width: 360, height: 220 });
  return { name: "Scanned report.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) };
}

async function firstPagePixels(pdf: Awaited<ReturnType<typeof getDocument>["promise"]>) {
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const factory = pdf.canvasFactory as {
    create(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D };
  };
  const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas, viewport }).promise;
  return Buffer.from(context.getImageData(0, 0, canvas.width, canvas.height).data);
}

test("adds searchable text to selected scanned pages and preserves the original page geometry", async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const requests: string[] = [];
  const blocked: string[] = [];
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push(url.pathname);
    if (url.origin === "http://127.0.0.1:4190" && request.method() === "GET") return route.continue();
    blocked.push(request.url());
    return route.abort();
  });
  await page.goto("./");
  await page.getByRole("link", { name: /OCR PDF/ }).click();
  await expect(page.getByRole("button", { name: "Choose a PDF", exact: true })).toBeEnabled();
  const original = await scannedPdf(page);
  await page.getByLabel("Select PDF files").setInputFiles(original);
  const run = page.getByRole("button", { name: "Run OCR" });
  const ranges = page.getByLabel("Page ranges");
  await ranges.fill("5");
  await expect(run).toBeDisabled();
  await ranges.fill("1–3");
  await expect(run).toBeEnabled();
  expect(requests.some((path) => path.includes("/ocr/") || path.includes("ocr.worker"))).toBe(false);
  await run.click();
  await expect(page.getByText("1 made searchable · 1 already had text · 1 with no text found")).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  expect(requests).toContain("/pdf-workbench/ocr/eng.traineddata.gz");
  expect(requests.filter((path) => path.includes("-lstm.wasm.js"))).toHaveLength(1);
  expect(blocked).toEqual([]);

  const output = await downloadFile(page, "Download searchable PDF");
  expect(output.name).toBe("Scanned report-searchable.pdf");
  expect(await dimensions(output.bytes)).toEqual(await dimensions(original.buffer));
  expect((await pageCommands(output.bytes))[0]).toContain("3 Tr");
  const task = getDocument({ data: Uint8Array.from(output.bytes), useSystemFonts: true });
  const originalTask = getDocument({ data: Uint8Array.from(original.buffer), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const scanned = await pdf.getPage(1);
    expect(scanned.view).toEqual([20, 20, 240, 380]);
    expect(scanned.userUnit).toBe(1.5);
    const { items } = await scanned.getTextContent();
    expect(items.flatMap((item) => "str" in item ? [item.str] : []).join("")).toContain("Search this scanned page.");
    const first = items[0];
    if (!("str" in first)) throw new Error("Expected recognized text.");
    const viewport = scanned.getViewport({ scale: 1 });
    const [x, y] = viewport.convertToViewportPoint(first.transform[4], first.transform[5]);
    expect(x).toBeCloseTo(36, -1);
    expect(y).toBeCloseTo(85.5, -1);
    expect((await (await pdf.getPage(4)).getTextContent()).items).toHaveLength(0);
    expect((await firstPagePixels(pdf)).equals(await firstPagePixels(await originalTask.promise))).toBe(true);
  } finally {
    await Promise.all([task.destroy(), originalTask.destroy()]);
  }

  await page.getByLabel("Continue in another tool").selectOption("pdf-to-text");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Extract text" }).click();
  await expect(page.getByLabel("Extracted text")).toHaveValue(/Search this scanned page\..*Existing selectable text/s);
});

test("recovers from a failed or canceled model load and skips a page on the second OCR pass", async ({ page, context }) => {
  await openTool(page, "ocr");
  const original = await scannedPdf(page);
  const input = page.getByLabel("Select PDF files");
  await input.setInputFiles(original);
  await page.getByLabel("Page ranges").fill("1");
  const run = page.getByRole("button", { name: "Run OCR" });
  const model = "**/ocr/eng.traineddata.gz";
  await context.route(model, (route) => route.abort());
  await run.click();
  await expect(page.getByRole("alert")).toContainText("Could not load the OCR engine or English language data.");
  await context.unroute(model);

  const requested = page.waitForEvent("request", (request) => request.url().endsWith(".traineddata.gz"));
  await context.route(model, () => {});
  await run.click();
  await requested;
  await page.getByRole("button", { name: "Cancel OCR" }).click();
  await expect(page.getByText("OCR canceled. Your original is unchanged.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download searchable PDF" })).toHaveCount(0);
  await context.unroute(model);

  await run.click();
  const output = await downloadFile(page, "Download searchable PDF");
  await input.setInputFiles({ name: output.name, mimeType: "application/pdf", buffer: output.bytes });
  await page.getByLabel("Page ranges").fill("1");
  await run.click();
  await expect(page.getByText("0 made searchable · 1 already had text · 0 with no text found")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download searchable PDF" })).toHaveCount(0);
});

test("follows the system theme until the header toggle sets a preference", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");
  const root = page.locator("html");
  const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
  const header = page.getByRole("banner");
  const uploadPanel = page.locator(".intake-panel");
  const panelColor = () => uploadPanel.evaluate((panel) => getComputedStyle(panel).backgroundColor);
  await expect(root).toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(header).toHaveCSS("background-color", await panelColor());

  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).not.toHaveClass(/\bdark\b/);
  await expect(header).toHaveCSS("background-color", await panelColor());
  await toggle.press("Space");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: /Merge PDFs/ }).click();
  await expect(page.getByRole("heading", { name: "Merge PDFs", exact: true })).toBeVisible();
  await page.reload();
  await expect(root).toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute("aria-pressed", "true");

  await toggle.click();
  await expect(root).not.toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("reveals the new theme from the toggle and skips the reveal with reduced motion", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("./");
  const root = page.locator("html");
  const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
  const bounds = await toggle.boundingBox();
  if (!bounds) throw new Error("The theme toggle is not visible.");

  await toggle.click();
  const frame = await page.waitForFunction(() => {
    const root = document.documentElement;
    const reveal = getComputedStyle(root, "::view-transition-new(root)");
    if (reveal.animationName !== "theme-reveal" || !reveal.clipPath.startsWith("circle(")) return null;

    return {
      x: Number.parseFloat(root.style.getPropertyValue("--theme-reveal-x")),
      y: Number.parseFloat(root.style.getPropertyValue("--theme-reveal-y")),
    };
  });
  expect(await frame.jsonValue()).toEqual({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
  await expect(root).not.toHaveAttribute("data-theme-reveal", "");
  await expect(root).toHaveClass(/\bdark\b/);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.click();
  await expect(root).not.toHaveClass(/\bdark\b/);
  await expect(root).not.toHaveAttribute("data-theme-reveal", "");
});

test("passes a merged and numbered PDF between tools without downloading", async ({ page, context }) => {
  await openTool(page, "merge", "Choose PDFs");
  await context.setOffline(true);
  await page.getByLabel("Select PDF files").setInputFiles([report, appendix]);
  const target = page.getByLabel("Continue in another tool");
  const proceed = page.getByRole("button", { name: "Continue", exact: true });
  let downloads = 0;
  page.on("download", () => { downloads += 1; });
  await target.selectOption("page-numbers");
  await proceed.click();
  await expect(page.getByRole("heading", { name: "Add page numbers", exact: true })).toBeVisible();
  await expect(page.getByText("merged.pdf", { exact: true })).toBeVisible();
  await target.selectOption("pdf-to-text");
  await proceed.click();
  await expect(page.getByRole("heading", { name: "PDF to text", exact: true })).toBeVisible();
  await expect(page.getByText("numbered.pdf", { exact: true })).toBeVisible();
  await page.getByLabel("Page ranges").fill("2-3");
  await page.getByRole("button", { name: "Extract text" }).click();
  await expect(page.getByLabel("Extracted text")).toHaveValue("2\n\n3");
  expect(downloads).toBe(0);
  const { bytes } = await downloadFile(page, "Download text");
  expect(bytes.toString()).toBe("2\n\n3");
});

test("crops only selected pages using their rotated visible coordinates", async ({ page }) => {
  await openTool(page, "crop");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  await page.getByLabel("Apply to").selectOption("ranges");
  await page.getByLabel("Crop page ranges").fill("2");
  await page.getByLabel("Top %").fill("10");
  await page.getByLabel("Left %").fill("20");
  const { bytes } = await downloadFile(page, "Download cropped PDF");
  const output = await PDFDocument.load(bytes);
  expect(output.getPage(0).getCropBox()).toEqual({ x: 0, y: 0, width: 200, height: 300 });
  expect(output.getPage(1).getCropBox()).toEqual({ x: 22, y: 64, width: 198, height: 256 });
  expect(output.getPage(1).getRotation().angle).toBe(90);
  expect(output.getPageCount()).toBe(3);
});

test("replaces literal matches in selectable text, including rotated pages, and exports the current revision", async ({ page }) => {
  const input = await PDFDocument.create();
  const first = input.addPage([340, 260]);
  first.drawText("Order A.1 and a.1", { x: 25, y: 200, size: 14 });
  first.drawText("Also A01", { x: 25, y: 160, size: 14 });
  const last = input.addPage([300, 240]);
  last.drawText("A.1", { x: 40, y: 130, size: 12 });
  last.setRotation(degrees(90));
  await page.setViewportSize({ width: 375, height: 800 });
  await openTool(page, "replace");
  await page.getByLabel("Select PDF files").setInputFiles({
    name: "Orders.pdf", mimeType: "application/pdf", buffer: Buffer.from(await input.save()),
  });
  const find = page.getByRole("searchbox", { name: "Find text" });
  const replacement = page.getByLabel("Replace with");
  const download = page.getByRole("button", { name: "Download edited PDF" });
  await find.fill("A.1");
  await expect(page.getByText("1 of 3 · Page 1")).toBeVisible();
  await page.getByLabel("Match case").check();
  await expect(page.getByText("1 of 2 · Page 1")).toBeVisible();
  await page.getByRole("button", { name: "Next match" }).click();
  await expect(page.getByText("2 of 2 · Page 2")).toBeVisible();
  await expect(page.getByRole("img", { name: "Preview of page 2" })).toBeVisible();
  await replacement.fill("Order 99");
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(download).toBeEnabled();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(download).toBeDisabled();
  await expect(page.getByText("2 of 2 · Page 2")).toBeVisible();
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(download).toBeEnabled();
  await page.getByLabel("Match case").uncheck();
  await replacement.fill("$5");
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(page.getByText("No matches found.")).toBeVisible();
  await expect(download).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const { bytes } = await downloadFile(page, "Download edited PDF");
  expect(await dimensions(bytes)).toEqual([[340, 260, 0], [300, 240, 90]]);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const text = async (number: number) => (await (await pdf.getPage(number)).getTextContent()).items
      .flatMap((item) => "str" in item ? [item.str] : []).join(" ");
    expect(await text(1)).toMatch(/Order \$5 and \$5\s+Also A01/);
    expect(await text(2)).toBe("Order 99");
  } finally {
    await task.destroy();
  }
  await find.fill("Order 99");
  await replacement.fill("");
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  const deleted = await downloadFile(page, "Download edited PDF");
  const check = getDocument({ data: new Uint8Array(deleted.bytes) });
  try {
    const lastPage = await (await check.promise).getPage(2);
    expect((await lastPage.getTextContent()).items).toEqual([]);
  } finally {
    await check.destroy();
  }
});

test("does not offer replacement on image-only PDFs", async ({ page }) => {
  await openTool(page, "replace");
  await page.getByLabel("Select PDF files").setInputFiles(appendix);
  await expect(page.getByText(/No editable text found/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Replace all" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Download edited PDF" })).toBeDisabled();
});

test("writes real highlight, text note, and ink annotations", async ({ page }) => {
  await openTool(page, "annotate");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  const markup = page.getByLabel("Markup");
  const preview = page.locator(".drawing-overlay");
  async function draw() {
    await preview.scrollIntoViewIfNeeded();
    const frame = await preview.boundingBox();
    if (!frame) throw new Error("No page preview.");
    await page.mouse.move(frame.x + frame.width * 0.2, frame.y + frame.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width * 0.5, frame.y + frame.height * 0.4, { steps: 8 });
    await page.mouse.up();
  }
  await draw();
  await markup.selectOption("note");
  await page.getByRole("textbox", { name: "Note text" }).fill("Check this paragraph.");
  await page.getByRole("button", { name: "Place note on page 1" }).press("Enter");
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Check this paragraph.")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByRole("list", { name: "Notes on page 1" })).toContainText("Check this paragraph.");
  await markup.selectOption("ink");
  await draw();
  const { bytes } = await downloadFile(page, "Download annotated PDF");
  const output = await PDFDocument.load(bytes);
  const annots = output.getPage(0).node.Annots()!;
  expect(annots.size()).toBe(3);
  expect(Array.from({ length: annots.size() }, (_, index) => annots.lookup(index, PDFDict).get(PDFName.of("Subtype"))?.toString()))
    .toEqual(["/Highlight", "/Text", "/Ink"]);
  expect(annots.lookup(1, PDFDict).lookup(PDFName.of("Contents"), PDFHexString).decodeText()).toBe("Check this paragraph.");
});

test("highlights selected text on a rotated page", async ({ page }) => {
  const input = await PDFDocument.create();
  const rotated = input.addPage([260, 320]);
  rotated.drawText("Selected words", { x: 40, y: 180, size: 14 });
  rotated.setRotation(degrees(90));
  await openTool(page, "annotate");
  await page.getByLabel("Select PDF files").setInputFiles({
    name: "Rotated.pdf", mimeType: "application/pdf", buffer: Buffer.from(await input.save()),
  });
  await page.getByLabel("Markup").selectOption("text");
  const line = page.locator(".document-text-layer span").filter({ hasText: "Selected words" });
  await expect(line).toBeVisible();
  await line.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.getByRole("button", { name: "Highlight selection" }).click();
  const { bytes } = await downloadFile(page, "Download annotated PDF");
  const output = await PDFDocument.load(bytes);
  const annotation = output.getPage(0).node.Annots()!.lookup(0, PDFDict);
  expect(annotation.lookup(PDFName.of("QuadPoints"), PDFArray).size()).toBe(8);
  const bounds = annotation.lookup(PDFName.of("Rect"), PDFArray).asRectangle();
  expect(Math.abs(bounds.x - 40)).toBeLessThan(3);
  expect(bounds.y).toBeGreaterThan(170);
  expect(bounds.y + bounds.height).toBeLessThan(195);
});

test("fills interactive fields and stamps a drawn signature on the chosen page", async ({ page, context }) => {
  const input = await PDFDocument.create();
  const first = input.addPage([260, 320]);
  input.addPage([280, 340]);
  const form = input.getForm();
  form.createTextField("Full name").addToPage(first, { x: 10, y: 240, width: 120, height: 22 });
  form.createCheckBox("Approved").addToPage(first, { x: 10, y: 200 });
  const payload = { name: "Form.pdf", mimeType: "application/pdf", buffer: Buffer.from(await input.save()) };
  await openTool(page, "fill-and-sign");
  await context.setOffline(true);
  await page.getByLabel("Select PDF files").setInputFiles(payload);
  await page.getByLabel("Full name", { exact: true }).fill("Casey Taylor");
  await page.getByLabel("Approved", { exact: true }).check();
  await page.getByLabel("Signature style").selectOption("draw");
  const pad = page.getByRole("group", { name: "Draw your signature" });
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) throw new Error("No signature pad.");
  await page.mouse.move(box.x + 25, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 125, box.y + 45, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Use signature" }).click();
  await expect(page.getByAltText("Signature placement")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByAltText("Signature placement")).toHaveCount(0);
  await expect(page.getByLabel("Approved", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  const { bytes } = await downloadFile(page, "Download filled PDF");
  const output = await PDFDocument.load(bytes);
  expect(output.getForm().getTextField("Full name").getText()).toBe("Casey Taylor");
  expect(output.getForm().getCheckBox("Approved").isChecked()).toBe(true);
  expect(output.getPage(1).node.Resources()?.lookup(PDFName.of("XObject"), PDFDict).keys()).toHaveLength(1);
});

test("adds nested bookmarks, then removes document info and XMP without losing the outline", async ({ page }) => {
  const input = await PDFDocument.create();
  input.addPage([260, 320]);
  input.addPage([280, 340]);
  input.setAuthor("Private author");
  input.setTitle("Private title");
  input.catalog.set(PDFName.of("Metadata"), input.context.register(input.context.stream(
    '<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:description>Private XMP</dc:description></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>',
    { Type: "Metadata", Subtype: "XML" },
  )));
  await openTool(page, "bookmarks");
  await page.getByLabel("Select PDF files").setInputFiles({
    name: "Outline.pdf", mimeType: "application/pdf", buffer: Buffer.from(await input.save()),
  });
  await page.getByRole("button", { name: "Add bookmark for page 1" }).click();
  await page.getByRole("textbox", { name: "Bookmark 1 title" }).fill("Section");
  await page.getByRole("button", { name: "Add child to bookmark 1" }).click();
  await page.getByRole("textbox", { name: "Bookmark 2 title" }).fill("Details");
  await page.getByRole("spinbutton", { name: "Bookmark 2 destination page" }).fill("2");
  await page.getByLabel("Continue in another tool").selectOption("metadata");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Private author", { exact: true })).toBeVisible();
  const { bytes } = await downloadFile(page, "Download PDF without metadata");
  const output = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(output.getPageCount()).toBe(2);
  expect(output.context.trailerInfo.Info).toBeUndefined();
  expect(output.catalog.has(PDFName.of("Metadata"))).toBe(false);
  expect(bytes.includes("Private XMP")).toBe(false);
  const root = output.catalog.lookup(PDFName.of("Outlines"), PDFDict);
  const section = root.lookup(PDFName.of("First"), PDFDict);
  const child = section.lookup(PDFName.of("First"), PDFDict);
  expect(section.lookup(PDFName.of("Title"), PDFHexString).decodeText()).toBe("Section");
  expect(child.lookup(PDFName.of("Title"), PDFHexString).decodeText()).toBe("Details");
  expect(child.lookup(PDFName.of("Dest"), PDFArray).get(0)).toBe(output.getPage(1).ref);
});

test("organizes PDFs offline, then exports the edited order and rotation after undo", async ({ page, context }) => {
  await openTool(page, "", "Choose PDFs");
  await context.setOffline(true);
  await page.getByLabel("Select PDF files").setInputFiles([report, appendix]);
  await expect(page.getByRole("heading", { name: "Organize PDF", exact: true })).toBeVisible();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(4);

  await page.getByRole("checkbox", { name: "Select page 2 of Report.pdf" }).check();
  await page.getByRole("button", { name: "Rotate 90°" }).click();
  await page.getByRole("spinbutton", { name: "Move to output position" }).fill("4");
  await page.getByRole("button", { name: "Move to", exact: true }).click();
  await page.getByRole("button", { name: "Remove from output" }).click();
  await expect(page.getByRole("button", { name: "Download PDF · 3 pages" })).toBeEnabled();
  await page.getByRole("button", { name: "Undo" }).click();

  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.getByRole("button", { name: "Download PDF · 3 pages" })).toBeEnabled();
  await page.getByRole("button", { name: "Undo" }).click();
  const cards = page.locator(".page-card");
  await cards.nth(1).scrollIntoViewIfNeeded();
  await cards.nth(3).locator("[draggable]").dragTo(cards.nth(1), { steps: 12 });
  await expect(cards.nth(1).getByRole("checkbox", { name: "Select page 2 of Report.pdf" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Redo" })).toBeDisabled();
  await page.getByRole("button", { name: "Undo" }).click();

  const { name, bytes } = await downloadFile(page, "Download PDF · 4 pages");
  expect(name).toBe("organized.pdf");
  expect(await dimensions(bytes)).toEqual([[200, 300, 0], [230, 330, 0], [240, 160, 0], [220, 320, 180]]);
});

test("homepage uploads and drops replace the previous organizer session", async ({ page }) => {
  await openTool(page, "", "Choose PDFs");
  const input = page.getByLabel("Select PDF files");
  const home = page.getByRole("link", { name: "All tools", exact: true });
  const sources = page.getByRole("complementary", { name: "Source files" });

  await input.setInputFiles(report);
  await page.getByRole("checkbox", { name: "Select page 1 of Report.pdf" }).check();
  await page.getByRole("button", { name: "Rotate 90°" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  await home.click();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  await input.setInputFiles(appendix);
  await expect(sources.getByRole("listitem")).toHaveCount(1);
  await expect(sources.getByText("Appendix.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);

  await home.click();
  const drop = await page.evaluateHandle(({ name, mimeType, bytes }) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([Uint8Array.from(bytes)], name, { type: mimeType }));
    dataTransfer.items.add(new File(["not a PDF"], "Broken.pdf", { type: mimeType }));
    return dataTransfer;
  }, { name: report.name, mimeType: report.mimeType, bytes: [...report.buffer] });
  await page.locator(".home .drop-zone").dispatchEvent("drop", { dataTransfer: drop });
  await expect(page.getByRole("alert")).toContainText("Broken.pdf");
  await expect(sources.getByRole("listitem")).toHaveCount(1);
  await expect(sources.getByText("Report.pdf", { exact: true })).toBeVisible();
  const { bytes } = await downloadFile(page, "Download PDF · 3 pages");
  expect(await dimensions(bytes)).toEqual(await dimensions(report.buffer));
});

test("failed fresh imports do not expose old files, and Start over clears an additive workspace", async ({ page }) => {
  await openTool(page, "organize", "Choose PDFs");
  const input = page.getByLabel("Select PDF files");
  const broken = { name: "Broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") };
  await input.setInputFiles(report);
  await expect(page.getByRole("button", { name: "Download PDF · 3 pages" })).toBeEnabled();

  await page.getByRole("link", { name: "All tools", exact: true }).click();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  await input.setInputFiles(broken);
  await expect(page.getByRole("alert")).toContainText("Broken.pdf");
  await expect(page.getByRole("button", { name: /^Download PDF/ })).toHaveCount(0);

  await input.setInputFiles(report);
  await page.getByRole("checkbox", { name: "Select page 1 of Report.pdf" }).check();
  await page.getByRole("button", { name: "Rotate 90°" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add PDFs", exact: true }).click();
  await (await chooser).setFiles([appendix, broken]);
  await expect(page.getByRole("alert")).toContainText("Broken.pdf");
  await expect(page.getByRole("button", { name: "Download PDF · 4 pages" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await input.setInputFiles(appendix);
  await expect(page.getByRole("button", { name: "Download PDF · 1 page" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("merges complete files in the chosen source order", async ({ page }) => {
  await openTool(page, "merge", "Choose PDFs");
  await page.getByLabel("Select PDF files").setInputFiles([report, appendix, {
    name: "Broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF"),
  }]);
  await expect(page.getByRole("alert")).toContainText("Broken.pdf");
  await page.getByRole("button", { name: "Move Appendix.pdf up" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Move Appendix.pdf up" })).toBeEnabled();
  await page.getByRole("button", { name: "Redo" }).click();
  const { name, bytes } = await downloadFile(page, "Merge & download · 4 pages");
  expect(name).toBe("merged.pdf");
  expect((await dimensions(bytes)).map(([width]) => width)).toEqual([240, 200, 220, 230]);
});

test("validates mobile split ranges and downloads one PDF per range in a ZIP", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openTool(page, "split");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  await page.getByRole("textbox", { name: "Page range 1" }).fill("1-9");
  await expect(page.getByRole("button", { name: "Download PDF", exact: true })).toBeDisabled();
  await page.getByRole("textbox", { name: "Page range 1" }).fill("1-2");
  await page.getByRole("button", { name: "Add range" }).click();
  await page.getByRole("textbox", { name: "Page range 2" }).fill("3");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  const { name, bytes } = await downloadFile(page, "Download 2 PDFs as ZIP");
  expect(name).toBe("split-pdfs.zip");
  const outputs = unzipSync(bytes);
  expect(Object.keys(outputs)).toEqual(["01-pages-1-2.pdf", "02-pages-3.pdf"]);
  expect(await dimensions(outputs["01-pages-1-2.pdf"])).toEqual([[200, 300, 0], [220, 320, 90]]);
  expect(await dimensions(outputs["02-pages-3.pdf"])).toEqual([[230, 330, 0]]);
});

test("keeps extraction checkboxes and typed ranges in sync", async ({ page }) => {
  await openTool(page, "extract");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  const ranges = page.getByRole("textbox", { name: "Page ranges" });
  await ranges.fill("3, 1");
  await expect(page.getByRole("checkbox", { name: "Select page 3 of Report.pdf" })).toBeChecked();
  await page.getByRole("checkbox", { name: "Select page 1 of Report.pdf" }).uncheck();
  await expect(ranges).toHaveValue("3");
  await page.getByRole("checkbox", { name: "Select page 2 of Report.pdf" }).check();
  await expect(ranges).toHaveValue("2-3");
  const { bytes } = await downloadFile(page, "Download PDF · 2 pages");
  expect(await dimensions(bytes)).toEqual([[220, 320, 90], [230, 330, 0]]);
});

test("an export failure keeps organizer edits available for retry", async ({ page }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    let failed = false;
    Worker.prototype.postMessage = function (message: unknown, options?: unknown) {
      if (!failed && message && typeof message === "object" && "outputs" in message) {
        failed = true;
        queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", {
          data: { ok: false, message: "Test export failure" },
        })));
      } else {
        Reflect.apply(send, this, [message, options]);
      }
    };
  });
  await openTool(page, "organize", "Choose PDFs");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  await page.getByRole("checkbox", { name: "Select page 2 of Report.pdf" }).check();
  await page.getByRole("button", { name: "Remove from output" }).click();
  await page.getByRole("button", { name: "Download PDF · 2 pages" }).click();
  await expect(page.getByRole("alert")).toContainText("Test export failure");
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
  const { bytes } = await downloadFile(page, "Download PDF · 2 pages");
  expect(await dimensions(bytes)).toEqual([[200, 300, 0], [230, 330, 0]]);
});

test("converts JPG and PNG images in the selected order without a network connection", async ({ page, context }) => {
  await openTool(page, "images-to-pdf", "Choose images");
  const images = await page.evaluate(() => [
    { name: "Portrait.png", type: "image/png", width: 100, height: 200 },
    { name: "Landscape.jpg", type: "image/jpeg", width: 240, height: 120 },
  ].map(({ name, type, width, height }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const drawing = canvas.getContext("2d")!;
    drawing.fillStyle = "blue";
    drawing.fillRect(0, 0, width, height);
    return { name, mimeType: type, base64: canvas.toDataURL(type).split(",")[1] };
  }));
  await context.setOffline(true);
  await page.getByLabel("Select image files").setInputFiles(images.map(({ base64, ...image }) => ({
    ...image, buffer: Buffer.from(base64, "base64"),
  })));
  await page.getByRole("button", { name: "Move Landscape.jpg earlier" }).click();
  const result = await downloadFile(page, "Download PDF");
  expect(result.name).toBe("images.pdf");
  expect(await dimensions(result.bytes)).toEqual([[180, 90, 0], [75, 150, 0]]);
});

test("exports PDF pages as rotated, correctly sized PNGs and a single JPG", async ({ page, context }) => {
  await openTool(page, "pdf-to-images");
  await context.setOffline(true);
  await page.getByLabel("Select PDF files").setInputFiles(report);
  await page.getByRole("textbox", { name: "Page ranges" }).fill("1-2");
  const archive = await downloadFile(page, "Download 2 images as ZIP");
  expect(archive.name).toBe("pdf-pages.zip");
  const images = unzipSync(archive.bytes);
  expect(Object.keys(images)).toEqual(["page-001.png", "page-002.png"]);
  expect(Object.values(images).map((image) => {
    const bytes = Buffer.from(image);
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  })).toEqual([[400, 600], [640, 440]]);
  await page.getByRole("textbox", { name: "Page ranges" }).fill("3");
  await page.getByRole("combobox", { name: "Format", exact: true }).selectOption("jpg");
  const image = await downloadFile(page, "Download JPG");
  expect(image.name).toBe("page-003.jpg");
  expect(image.bytes.subarray(0, 2).toString("hex")).toBe("ffd8");
});

test("previews a text watermark and preserves source pages in the download", async ({ page }) => {
  await openTool(page, "watermark");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  await page.getByRole("textbox", { name: "Watermark text" }).fill("DRAFT");
  await page.getByRole("button", { name: "Preview page 1" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(1);
  const result = await downloadFile(page, "Download watermarked PDF");
  expect(await dimensions(result.bytes)).toEqual([[200, 300, 0], [220, 320, 90], [230, 330, 0]]);
  for (const commands of await pageCommands(result.bytes)) {
    expect(commands).toContain("<4452414654> Tj");
    expect(commands).toContain("0.1 0.3 0.8 rg");
  }
});

test("numbers only selected pages and uses the starting number on the first selected page", async ({ page }) => {
  await openTool(page, "page-numbers");
  await page.getByLabel("Select PDF files").setInputFiles(report);
  await page.getByRole("textbox", { name: "Page ranges" }).fill("2-3");
  await page.getByRole("spinbutton", { name: "Start at" }).fill("9");
  await page.getByLabel("Placement").selectOption("top-right");
  await page.getByRole("button", { name: "Preview page 2" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(1);
  const result = await downloadFile(page, "Download numbered PDF");
  const commands = await pageCommands(result.bytes);
  expect(commands[0]).not.toContain(" Tj");
  expect(commands[1]).toContain("<39> Tj");
  expect(commands[2]).toContain("<3130> Tj");
  expect(await dimensions(result.bytes)).toEqual([[200, 300, 0], [220, 320, 90], [230, 330, 0]]);
});

test("creates an AES-256 protected PDF that can only be opened with the supplied password", async ({ page, context }) => {
  await openTool(page, "protect");
  await page.getByLabel("Select PDF to protect").setInputFiles(report);
  await page.getByLabel("New password", { exact: true }).fill("test-only-passphrase");
  await page.getByLabel("Confirm password", { exact: true }).fill("mismatch");
  await expect(page.getByRole("button", { name: "Download protected PDF" })).toBeDisabled();
  await page.getByLabel("Confirm password", { exact: true }).fill("test-only-passphrase");
  await expect(page.getByRole("button", { name: "Download protected PDF" })).toBeEnabled();
  await context.setOffline(true);

  const result = await downloadFile(page, "Download protected PDF");
  expect(result.name).toBe("protected.pdf");
  const source = result.bytes.toString("latin1");
  expect(source).toMatch(/\/Encrypt\s+\d+\s+\d+\s+R/);
  expect(source).toMatch(/\/CFM\s*\/AESV3/);

  const locked = getDocument({ data: Uint8Array.from(result.bytes) });
  await expect(locked.promise).rejects.toMatchObject({ name: "PasswordException" });
  await locked.destroy();
  const unlocked = getDocument({ data: Uint8Array.from(result.bytes), password: "test-only-passphrase" });
  expect((await unlocked.promise).numPages).toBe(3);
  await unlocked.destroy();
});

test("unlocks a PDF offline with its existing password and lets the user retry a wrong password", async ({ page, context }) => {
  await openTool(page, "protect");
  await page.getByLabel("Select PDF to protect").setInputFiles(report);
  await page.getByLabel("New password", { exact: true }).fill("known-password");
  await page.getByLabel("Confirm password", { exact: true }).fill("known-password");
  const protectedPdf = await downloadFile(page, "Download protected PDF");

  await openTool(page, "ocr");
  await page.getByLabel("Select PDF files").setInputFiles({
    name: protectedPdf.name, mimeType: "application/pdf", buffer: protectedPdf.bytes,
  });
  const error = page.getByRole("alert");
  await expect(error).toContainText("This PDF requires a password.");
  await error.getByRole("button", { name: "Unlock PDF" }).click();
  await expect(page.getByText(protectedPdf.name, { exact: true })).toBeVisible();
  await page.getByLabel("Current PDF password").fill("wrong-password");
  await expect(page.getByRole("button", { name: "Download unlocked PDF" })).toBeEnabled();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Download unlocked PDF" }).click();
  await expect(page.getByRole("alert")).toContainText("That password did not open this PDF.");

  await page.getByLabel("Current PDF password").fill("known-password");
  const result = await downloadFile(page, "Download unlocked PDF");
  expect(result.name).toBe("unlocked.pdf");
  expect(await dimensions(result.bytes)).toEqual([[200, 300, 0], [220, 320, 90], [230, 330, 0]]);
});

async function compressiblePdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const firstPage = pdf.addPage([200, 300]);
  firstPage.drawText("Searchable text", { x: 24, y: 240, size: 16, font });
  firstPage.node.addContentStream(pdf.context.register(
    pdf.context.stream(`q\n%${"uncompressed content ".repeat(5000)}\nQ\n`),
  ));
  const secondPage = pdf.addPage([220, 320]);
  secondPage.setRotation(degrees(90));
  return { name: "Unoptimized.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save({ useObjectStreams: false })) };
}

test("uses Recommended by default and compares pages of the smaller, searchable PDF", async ({ page }) => {
  const original = await compressiblePdf();
  await page.goto("./");
  await page.getByRole("link", { name: /Compress PDF/ }).click();
  await page.getByLabel("Select PDFs to compress").setInputFiles(original);
  await expect(page.getByRole("radio", { name: "Recommended compression" })).toBeChecked();
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page.getByText(/% smaller/)).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Compare pages" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Hide comparison" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);

  const result = await downloadFile(page, "Download compressed PDF");
  expect(result.name).toBe("Unoptimized-compressed.pdf");
  expect(result.bytes.length).toBeLessThan(original.buffer.length);
  expect(await dimensions(result.bytes)).toEqual([[200, 300, 0], [220, 320, 90]]);
  const task = getDocument({ data: Uint8Array.from(result.bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const text = await (await pdf.getPage(1)).getTextContent();
    expect(text.items).toContainEqual(expect.objectContaining({ str: "Searchable text" }));
  } finally {
    await task.destroy();
  }
  await page.getByLabel("Continue in another tool").selectOption("pdf-to-text");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Unoptimized-compressed.pdf", { exact: true })).toBeVisible();
});

test("keeps an already-small file and lets the user try another level", async ({ page }) => {
  await openTool(page, "compress", "Choose PDFs");
  await page.getByLabel("Select PDFs to compress").setInputFiles(appendix);
  const compress = page.getByRole("button", { name: "Compress PDF", exact: true });
  await compress.click();
  await expect(page.getByText("This level did not make the PDF smaller. Keep your original.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download compressed PDF" })).toHaveCount(0);
  await page.getByRole("button", { name: "Try another level" }).click();
  await page.getByRole("radio", { name: "Extreme compression" }).check();
  await compress.click();
  await expect(page.getByText("This level did not make the PDF smaller. Keep your original.")).toBeVisible();
});

test("cancelling compression terminates the worker and permits a retry", async ({ page }) => {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    const terminate = Worker.prototype.terminate;
    let held: Worker | undefined;
    Worker.prototype.postMessage = function (message: { type?: string; progress?: boolean }, ...args: unknown[]) {
      if (!held && message?.type === "job" && message.progress) {
        held = this;
        document.documentElement.dataset.compressionTest = "blocked";
        return;
      }
      Reflect.apply(post, this, [message, ...args]);
    };
    Worker.prototype.terminate = function () {
      if (held === this) document.documentElement.dataset.compressionTest = "terminated";
      Reflect.apply(terminate, this, []);
    };
  });
  const original = await compressiblePdf();
  await openTool(page, "compress", "Choose PDFs");
  await page.getByLabel("Select PDFs to compress").setInputFiles(original);
  const compress = page.getByRole("button", { name: "Compress PDF", exact: true });
  await compress.click();
  await expect(page.locator("html")).toHaveAttribute("data-compression-test", "blocked");
  await page.getByRole("button", { name: "Cancel compression" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-compression-test", "terminated");
  await expect(page.getByText("Compression canceled. Your originals are unchanged.")).toBeVisible();
  await compress.click();
  await expect(page.getByRole("button", { name: "Download compressed PDF" })).toBeEnabled();
});

test("compression directs protected PDFs to Unlock PDF with the original attached", async ({ page }) => {
  await openTool(page, "protect");
  await page.getByLabel("Select PDF to protect").setInputFiles(appendix);
  await page.getByLabel("New password", { exact: true }).fill("test-only-passphrase");
  await page.getByLabel("Confirm password", { exact: true }).fill("test-only-passphrase");
  const protectedPdf = await downloadFile(page, "Download protected PDF");

  await openTool(page, "compress", "Choose PDFs");
  await page.getByLabel("Select PDFs to compress").setInputFiles({
    name: protectedPdf.name, mimeType: "application/pdf", buffer: protectedPdf.bytes,
  });
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Unlock this PDF before compressing it.");
  await page.getByRole("button", { name: "Unlock PDF", exact: true }).click();
  await expect(page.getByText(protectedPdf.name, { exact: true })).toBeVisible();
});

async function noiseImage(page: Page, size: number, type: "image/jpeg" | "image/png", masked = false) {
  const imageData = await page.evaluate(({ size, type, masked }) => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { alpha: masked })!;
    const pixels = context.createImageData(canvas.width, canvas.height);
    let seed = 71;
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
      for (let channel = 0; channel < 3; channel++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        pixels.data[offset + channel] = seed >>> 24;
      }
      pixels.data[offset + 3] = masked && offset % 29 === 0 ? 160 : 255;
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL(type, 0.99).split(",")[1];
  }, { size, type, masked });
  return Buffer.from(imageData, "base64");
}

test("the three presets trade image quality for size and preserve selectable text", async ({ page }) => {
  await openTool(page, "compress", "Choose PDFs");
  const pdf = await PDFDocument.create();
  const source = pdf.addPage([400, 500]);
  const image = await pdf.embedJpg(await noiseImage(page, 1900, "image/jpeg"));
  source.drawImage(image, { x: 0, y: 0, width: 400, height: 400 });
  source.drawText("Selectable PDF text", { x: 25, y: 450, size: 16 });
  const buffer = Buffer.from(await pdf.save());
  await page.getByLabel("Select PDFs to compress").setInputFiles({ name: "Images.pdf", mimeType: "application/pdf", buffer });
  let previousSize = buffer.length;
  for (const level of ["Less compression", "Recommended compression", "Extreme compression"]) {
    await page.getByRole("radio", { name: level, exact: true }).check();
    await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
    await expect(page.getByText("Image quality reduced.", { exact: true })).toBeVisible();
    const { bytes } = await downloadFile(page, "Download compressed PDF");
    expect(bytes.length).toBeLessThan(previousSize);
    expect(await dimensions(bytes)).toEqual([[400, 500, 0]]);
    previousSize = bytes.length;
    const task = getDocument({ data: Uint8Array.from(bytes), useSystemFonts: true });
    try {
      const output = await task.promise;
      const text = await (await output.getPage(1)).getTextContent();
      expect(text.items).toContainEqual(expect.objectContaining({ str: "Selectable PDF text" }));
    } finally {
      await task.destroy();
    }
    await page.getByRole("button", { name: "Try another level" }).click();
  }
});

test("re-encodes supported PNG image streams and renders the comparison", async ({ page }) => {
  await openTool(page, "compress", "Choose PDFs");
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(await noiseImage(page, 540, "image/png"));
  pdf.addPage([400, 400]).drawImage(image, { x: 0, y: 0, width: 400, height: 400 });
  const buffer = Buffer.from(await pdf.save());

  await page.getByLabel("Select PDFs to compress").setInputFiles({ name: "Scan.pdf", mimeType: "application/pdf", buffer });
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page.getByText(/Image quality reduced/)).toBeVisible();
  await page.getByRole("button", { name: "Compare pages" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  const result = await downloadFile(page, "Download compressed PDF");
  expect(result.bytes.length).toBeLessThan(buffer.length);
});

test("batch compression keeps per-file outcomes and archives only smaller copies", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const original = await compressiblePdf();
  await openTool(page, "compress", "Choose PDFs");
  const input = page.getByLabel("Select PDFs to compress");
  await input.setInputFiles([original, appendix]);
  await input.setInputFiles([original, { name: "Broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") }]);
  await expect(page.getByRole("heading", { name: "Selected PDFs (4)", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Compress PDFs", exact: true }).click();
  await expect(page.getByText(/2 of 4 PDFs made smaller/)).toBeVisible();
  await expect(page.getByText("Broken.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText(/Keep your original/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const archive = await downloadFile(page, "Download as ZIP");
  expect(archive.name).toBe("compressed-pdfs.zip");
  const files = unzipSync(archive.bytes);
  expect(Object.keys(files)).toEqual(["Unoptimized-compressed.pdf", "Unoptimized-compressed-2.pdf"]);
  for (const compressed of Object.values(files)) {
    expect(compressed.byteLength).toBeLessThan(original.buffer.byteLength);
    expect(await dimensions(compressed)).toEqual([[200, 300, 0], [220, 320, 90]]);
  }
});

test("Extreme keeps page boxes, soft masks, and text when other images are compressed", async ({ page }) => {
  await openTool(page, "compress", "Choose PDFs");
  const pdf = await PDFDocument.create();
  const masked = await pdf.embedPng(await noiseImage(page, 250, "image/png", true));
  const jpeg = await pdf.embedJpg(await noiseImage(page, 900, "image/jpeg"));
  const first = pdf.addPage([280, 400]);
  first.setCropBox(15, 20, 220, 300);
  first.setRotation(degrees(90));
  first.drawImage(jpeg, { x: 15, y: 20, width: 220, height: 250 });
  first.drawImage(masked, { x: 15, y: 20, width: 120, height: 150 });
  first.drawText("Selectable label on scan", { x: 30, y: 290, size: 14 });
  const buffer = Buffer.from(await pdf.save());
  await page.getByLabel("Select PDFs to compress").setInputFiles({ name: "Masked scan.pdf", mimeType: "application/pdf", buffer });
  await page.getByRole("radio", { name: "Extreme compression" }).check();
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  const { bytes } = await downloadFile(page, "Download compressed PDF");
  const output = await PDFDocument.load(bytes);
  expect(output.getPage(0).getCropBox()).toEqual({ x: 15, y: 20, width: 220, height: 300 });
  expect(output.getPage(0).getRotation().angle).toBe(90);
  expect(output.context.enumerateIndirectObjects().some(([, object]) =>
    object instanceof PDFRawStream && object.dict.has(PDFName.of("SMask")))).toBe(true);
  expect((await pageCommands(bytes))[0]).toContain(" Tj");
});

test("PDF handoff into compression opens the result as a selected file", async ({ page }) => {
  await openTool(page, "organize", "Choose PDFs");
  await page.getByLabel("Select PDF files").setInputFiles(appendix);
  await page.getByLabel("Continue in another tool").selectOption("compress");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("organized.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Recommended compression" })).toBeChecked();
});
