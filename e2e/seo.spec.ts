import { expect, test } from "@playwright/test";

const canonical = 'link[rel="canonical"]';
const description = 'meta[name="description"]';

test.describe("static discovery", () => {
  test.use({ javaScriptEnabled: false });

  test("serves distinct crawlable HTML and metadata for every sitemap URL", async ({ page, request }) => {
    const home = await page.goto("./");
    expect(home?.status()).toBe(200);
    const homepageUrl = page.url();
    const homepageCanonical = await page.locator(canonical).getAttribute("href");
    if (!homepageCanonical) throw new Error("Missing homepage canonical URL");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const urls = await page.getByRole("navigation", { name: "Tool directory" }).getByRole("link")
      .evaluateAll((links: HTMLAnchorElement[]) => links.map((link) => link.href));
    expect(urls).toHaveLength(20);
    expect(new Set(urls).size).toBe(20);

    const titles = new Set([await page.title()]);
    const descriptions = new Set([await page.locator(description).getAttribute("content")]);
    const canonicalUrls = [homepageCanonical];
    for (const url of urls) {
      expect(url.startsWith(homepageUrl)).toBe(true);
      expect(url).toMatch(/\/[a-z0-9-]+\/$/);
      const response = await page.goto(url);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const expected = new URL(url.slice(homepageUrl.length), homepageCanonical).href;
      await expect(page.locator(canonical)).toHaveAttribute("href", expected);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", expected);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", await page.title());
      canonicalUrls.push(expected);
      titles.add(await page.title());
      const summary = await page.locator(description).getAttribute("content");
      expect(summary).toBeTruthy();
      descriptions.add(summary);
    }
    expect(titles.size).toBe(21);
    expect(descriptions.size).toBe(21);

    const sitemap = await request.get(new URL("sitemap.xml", homepageUrl).href);
    expect(sitemap.ok()).toBe(true);
    const locations = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locations.sort()).toEqual(canonicalUrls.sort());
    const robots = await request.get(new URL("robots.txt", homepageUrl).href);
    expect(robots.ok()).toBe(true);
    expect(await robots.text()).toContain(`Sitemap: ${new URL("sitemap.xml", homepageCanonical).href}`);

    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toBe(new URL("social-card.png", homepageCanonical).href);
    const preview = await request.get(new URL("social-card.png", homepageUrl).href);
    expect(preview.headers()["content-type"]).toContain("image/png");
  });
});

test("clean routes preserve navigation history, metadata and legacy bookmarks", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  const homeTitle = await page.title();
  const merge = page.getByRole("link", { name: /Merge PDFs/ });
  const newTab = page.context().waitForEvent("page");
  await merge.click({ modifiers: ["ControlOrMeta"] });
  const opened = await newTab;
  await expect(opened).toHaveURL(/\/pdf-workbench\/merge-pdf\/$/);
  await opened.close();
  await expect(page).toHaveTitle(homeTitle);
  await merge.click();
  await expect(page).toHaveURL(/\/pdf-workbench\/merge-pdf\/$/);
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  await expect(page).toHaveTitle(/Merge PDF/i);
  await expect(page.locator(canonical)).toHaveAttribute("href", /\/merge-pdf\/$/);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /\/merge-pdf\/$/);

  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "Search tools" })).toBeVisible();
  await expect(page).toHaveTitle(homeTitle);
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Merge PDFs", exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Merge PDF/i);
  await page.reload();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();

  await page.goto("./?source=bookmark#redact");
  await expect(page).toHaveURL(/\/pdf-workbench\/redact-pdf\/\?source=bookmark$/);
  await expect(page.getByRole("heading", { name: "Redact PDF", exact: true })).toBeVisible();
  await expect(page.locator(canonical)).toHaveAttribute("href", /\/redact-pdf\/$/);
  expect(errors).toEqual([]);
});
