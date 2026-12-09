import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";
import { decodePDFRawStream, degrees, PDFArray, PDFDocument, PDFRawStream, rgb, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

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

async function openTool(page: Page, tool: string, chooseLabel = "Choose a PDF") {
  await page.goto(tool ? `./#${tool}` : "./");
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
    if (!(contents instanceof PDFArray)) throw new Error("Expected PDF content streams.");
    return Array.from({ length: contents.size() }, (_, index) =>
      new TextDecoder().decode(decodePDFRawStream(contents.lookup(index, PDFRawStream)).decode()),
    ).join("\n");
  });
}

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

  const cards = page.locator(".page-card");
  await cards.nth(1).scrollIntoViewIfNeeded();
  await cards.nth(3).locator("[draggable]").dragTo(cards.nth(1), { steps: 12 });
  await expect(cards.nth(1).getByRole("checkbox", { name: "Select page 2 of Report.pdf" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();

  const { name, bytes } = await downloadFile(page, "Download PDF · 4 pages");
  expect(name).toBe("organized.pdf");
  expect(await dimensions(bytes)).toEqual([[200, 300, 0], [230, 330, 0], [240, 160, 0], [220, 320, 180]]);
});

test("merges complete files in the chosen source order", async ({ page }) => {
  await openTool(page, "merge", "Choose PDFs");
  await page.getByLabel("Select PDF files").setInputFiles([report, appendix, {
    name: "Broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF"),
  }]);
  await expect(page.getByRole("alert")).toContainText("Broken.pdf");
  await page.getByRole("button", { name: "Move Appendix.pdf up" }).click();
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
  await page.getByLabel("Format").selectOption("jpg");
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

  await page.goto("./#unlock");
  await page.getByLabel("Select PDF to unlock").setInputFiles({
    name: protectedPdf.name, mimeType: "application/pdf", buffer: protectedPdf.bytes,
  });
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

// Keep the compression tests for when the route is re-enabled.
test.skip("lossless compression gives a smaller PDF with searchable text and a page comparison", async ({ page }) => {
  const original = await compressiblePdf();
  await openTool(page, "compress");
  await page.getByLabel("Select PDF to compress").setInputFiles(original);
  await page.getByRole("button", { name: "Optimize PDF" }).click();
  await expect(page.getByText(/% smaller/)).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Compare pages" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  await page.getByRole("button", { name: "Hide comparison" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);

  const result = await downloadFile(page, "Download optimized PDF");
  expect(result.name).toBe("Unoptimized-optimized.pdf");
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
});

test.skip("does not offer a compressed download when the result is not smaller", async ({ page }) => {
  await openTool(page, "compress");
  await page.getByLabel("Select PDF to compress").setInputFiles(appendix);
  await page.getByRole("button", { name: "Optimize PDF" }).click();
  await expect(page.getByText("This method did not make the PDF smaller. Keep your original.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download optimized PDF" })).toHaveCount(0);
});

test.skip("cancelling compression terminates the worker and permits a retry", async ({ page }) => {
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
  await openTool(page, "compress");
  await page.getByLabel("Select PDF to compress").setInputFiles(original);
  await page.getByRole("button", { name: "Optimize PDF" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-compression-test", "blocked");
  await page.getByRole("button", { name: "Cancel compression" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-compression-test", "terminated");
  await expect(page.getByText("Compression canceled. The original is unchanged.")).toBeVisible();
  await page.getByRole("button", { name: "Optimize PDF" }).click();
  await expect(page.getByRole("button", { name: "Download optimized PDF" })).toBeEnabled();
});

test.skip("compression directs protected PDFs to the unlock tool", async ({ page }) => {
  await openTool(page, "protect");
  await page.getByLabel("Select PDF to protect").setInputFiles(appendix);
  await page.getByLabel("New password", { exact: true }).fill("test-only-passphrase");
  await page.getByLabel("Confirm password", { exact: true }).fill("test-only-passphrase");
  const protectedPdf = await downloadFile(page, "Download protected PDF");

  await openTool(page, "compress");
  await page.getByLabel("Select PDF to compress").setInputFiles({
    name: protectedPdf.name, mimeType: "application/pdf", buffer: protectedPdf.bytes,
  });
  await page.getByRole("button", { name: "Optimize PDF" }).click();
  await expect(page.getByRole("alert")).toContainText("Unlock this PDF before compressing it.");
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

test.skip("compresses an image-heavy PDF from over 5 MB to a 1 MB target without rasterizing its text", async ({ page }) => {
  await openTool(page, "compress");
  const pdf = await PDFDocument.create();
  const source = pdf.addPage([400, 500]);
  const image = await pdf.embedJpg(await noiseImage(page, 2300, "image/jpeg"));
  source.drawImage(image, { x: 0, y: 0, width: 400, height: 400 });
  source.drawText("Selectable PDF text", { x: 25, y: 450, size: 16 });
  const buffer = Buffer.from(await pdf.save());
  expect(buffer.length).toBeGreaterThan(5_000_000);

  await page.getByLabel("Select PDF to compress").setInputFiles({ name: "Images.pdf", mimeType: "application/pdf", buffer });
  await page.getByRole("spinbutton", { name: "Target size (MB)" }).fill("1");
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText("Target met.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Image quality reduced/)).toBeVisible();
  const result = await downloadFile(page, "Download optimized PDF");
  expect(result.bytes.length).toBeLessThanOrEqual(1_000_000);
  expect(await dimensions(result.bytes)).toEqual([[400, 500, 0]]);

  const task = getDocument({ data: Uint8Array.from(result.bytes), useSystemFonts: true });
  try {
    const output = await task.promise;
    const page = await output.getPage(1);
    const text = await page.getTextContent();
    expect(text.items).toContainEqual(expect.objectContaining({ str: "Selectable PDF text" }));
  } finally {
    await task.destroy();
  }
});

test.skip("re-encodes supported PNG image streams and can render the optimized result", async ({ page }) => {
  await openTool(page, "compress");
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(await noiseImage(page, 540, "image/png"));
  pdf.addPage([400, 400]).drawImage(image, { x: 0, y: 0, width: 400, height: 400 });
  const buffer = Buffer.from(await pdf.save());

  await page.getByLabel("Select PDF to compress").setInputFiles({ name: "Scan.pdf", mimeType: "application/pdf", buffer });
  await page.getByRole("spinbutton", { name: "Target size (MB)" }).fill("0.2");
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText("Target met.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Image quality reduced/)).toBeVisible();
  await page.getByRole("button", { name: "Compare pages" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  const result = await downloadFile(page, "Download optimized PDF");
  expect(result.bytes.length).toBeLessThanOrEqual(200_000);
});

test.skip("uses lossless compression when it meets the target and reports an unreachable target honestly", async ({ page }) => {
  const original = await compressiblePdf();
  await openTool(page, "compress");
  await page.getByLabel("Select PDF to compress").setInputFiles(original);
  const target = page.getByRole("spinbutton", { name: "Target size (MB)" });
  await target.fill("0.01");
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText("Target met.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Image quality reduced/)).toHaveCount(0);

  await target.fill("0.001");
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText(/Target not met/)).toBeVisible();
  const result = await downloadFile(page, "Download optimized PDF");
  expect(result.bytes.length).toBeGreaterThan(1_000);
  expect(result.bytes.length).toBeLessThan(original.buffer.length);

  await target.fill("1");
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText("The original already meets the target.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download optimized PDF" })).toHaveCount(0);
});

async function maskedScan(page: Page) {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(await noiseImage(page, 900, "image/png", true));
  const first = pdf.addPage([280, 400]);
  first.setCropBox(15, 20, 220, 300);
  first.setRotation(degrees(90));
  first.drawImage(image, { x: 15, y: 20, width: 220, height: 300 });
  first.drawText("Selectable label on scan", { x: 30, y: 290, size: 14 });
  const second = pdf.addPage([220, 300]);
  second.drawImage(image, { x: 0, y: 0, width: 220, height: 300 });
  return { name: "Masked-Scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) };
}

test.skip("uses the aggressive fallback only when allowed and preserves the visible size and rotation of scanned pages", async ({ page }) => {
  await openTool(page, "compress");
  const source = await maskedScan(page);
  await page.getByLabel("Select PDF to compress").setInputFiles(source);
  await page.getByRole("spinbutton", { name: "Target size (MB)" }).fill("0.045");
  const fallback = page.getByRole("checkbox", { name: "Allow aggressive compression if needed" });
  await expect(fallback).not.toBeChecked();
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText(/Target not met/)).toBeVisible();
  await expect(page.getByText(/Pages were converted/)).toHaveCount(0);

  await fallback.check();
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText("Target met.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Pages were converted/)).toBeVisible();
  const result = await downloadFile(page, "Download optimized PDF");
  expect(result.bytes.length).toBeLessThanOrEqual(45_000);
  expect(await dimensions(result.bytes)).toEqual([[220, 300, 90], [220, 300, 0]]);
  expect((await pageCommands(result.bytes))[0]).not.toContain(" Tj");

  await page.getByRole("button", { name: "Compare pages" }).click();
  await expect(page.locator('canvas[data-ready="true"]')).toHaveCount(2);
  const wasm = await page.request.get("./pdfjs/wasm/openjpeg.wasm");
  expect(wasm.ok()).toBe(true);
  expect((await wasm.body()).subarray(0, 4)).toEqual(Buffer.from([0, 97, 115, 109]));
});

test.skip("can cancel aggressive compression during page rendering and run it again", async ({ page }) => {
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    let paused = false;
    HTMLCanvasElement.prototype.toBlob = function (...args: Parameters<HTMLCanvasElement["toBlob"]>) {
      if (!paused) {
        paused = true;
        document.documentElement.dataset.rasterTest = "encoding";
        return;
      }
      toBlob.apply(this, args);
    };
  });
  await openTool(page, "compress");
  await page.getByLabel("Select PDF to compress").setInputFiles(await maskedScan(page));
  await page.getByRole("spinbutton", { name: "Target size (MB)" }).fill("0.15");
  await page.getByRole("checkbox", { name: "Allow aggressive compression if needed" }).check();
  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-raster-test", "encoding");
  await page.getByRole("button", { name: "Cancel compression" }).click();
  await expect(page.getByText("Compression canceled. The original is unchanged.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download optimized PDF" })).toHaveCount(0);

  await page.getByRole("button", { name: "Compress to target" }).click();
  await expect(page.getByText("Target met.", { exact: true })).toBeVisible();
});
