import { expect, test } from "@playwright/test";

test("filters tools by category, name and action without losing keyboard navigation", async ({ page }) => {
  await page.goto("./");
  const search = page.getByRole("searchbox", { name: "Search tools" });
  const directory = page.getByRole("navigation", { name: "Tool directory" });
  const count = page.getByRole("search").getByRole("status");
  await search.fill("  SECURITY   password ");
  await expect(count).toHaveText("2 tools");
  await expect(directory.getByRole("link")).toHaveText([/Protect PDF/, /Unlock PDF/]);
  await expect(directory.getByRole("heading")).toHaveText(["Security"]);

  await search.fill("rotate");
  await expect(count).toHaveText("1 tool");
  await expect(directory.getByRole("link")).toContainText("Organize PDF");
  await search.fill("  REDACT  pdf ");
  const result = directory.getByRole("link", { name: /^Redact PDF/ });
  await expect(result).toBeVisible();
  await search.press("Tab");
  await page.keyboard.press("Tab");
  await expect(result).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Redact PDF", exact: true })).toBeVisible();
});

test("clears empty and filtered results on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./");
  const search = page.getByRole("searchbox");
  const links = page.getByRole("navigation", { name: "Tool directory" }).getByRole("link");
  await expect(search).toBeVisible();
  const original = await links.allTextContents();
  await search.fill("   ");
  await expect(links).toHaveText(original);
  await search.fill("nonexistent tool");
  await expect(page.getByText("No tools found")).toBeVisible();
  await expect(links).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Choose PDFs" })).toBeEnabled();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toBeFocused();
  await expect(links).toHaveText(original);
  await search.fill("jpg");
  await expect(links).toHaveText([/Images to PDF/, /PDF to images/]);
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(links).toHaveText(original);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
