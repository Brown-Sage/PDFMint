import { expect, test, type Page } from "@playwright/test";

const canonical = 'link[rel="canonical"]';
const description = 'meta[name="description"]';
const jsonLd = 'script[type="application/ld+json"]';

async function readGraph(page: Page) {
  const script = page.locator(jsonLd);
  await expect(script).toHaveCount(1);
  const data = JSON.parse(await script.textContent() ?? "");
  expect(data["@context"]).toBe("https://schema.org");
  return data["@graph"];
}

test.describe("static discovery", () => {
  test.use({ javaScriptEnabled: false });

  test("serves distinct crawlable HTML and metadata for every sitemap URL", async ({ page, request }) => {
    const home = await page.goto("./");
    expect(home?.status()).toBe(200);
    const homepageUrl = page.url();
    const homepageCanonical = await page.locator(canonical).getAttribute("href");
    if (!homepageCanonical) throw new Error("Missing homepage canonical URL");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const directory = await page.getByRole("navigation", { name: "Tool directory" }).getByRole("link")
      .evaluateAll((links: HTMLAnchorElement[]) => links.map((link) => ({
        href: link.href, name: link.querySelector("strong")?.textContent,
      })));
    const urls = directory.map(({ href }) => href);
    expect(urls).toHaveLength(20);
    expect(new Set(urls).size).toBe(20);
    const websiteId = `${homepageCanonical}#website`;
    const directoryId = `${homepageCanonical}#tool-results`;
    expect(await readGraph(page)).toEqual([
      expect.objectContaining({
        "@type": "WebSite", "@id": websiteId, url: homepageCanonical, name: "PDF Workbench",
        mainEntity: { "@id": directoryId },
      }),
      expect.objectContaining({
        "@type": "ItemList", "@id": directoryId,
        itemListElement: directory.map(({ href, name }, index) => ({
          "@type": "ListItem", position: index + 1, name,
          url: new URL(href.slice(homepageUrl.length), homepageCanonical).href,
        })),
      }),
    ]);

    const infoUrls = await page.getByRole("navigation", { name: "Site information" }).getByRole("link")
      .evaluateAll((links: HTMLAnchorElement[]) => links.map((link) => link.href));
    expect(infoUrls.sort()).toEqual(["about", "contact", "how-it-works", "privacy-policy", "terms"]
      .map((slug) => `${homepageUrl}${slug}/`));
    const titles = new Set([await page.title()]);
    const descriptions = new Set([await page.locator(description).getAttribute("content")]);
    const canonicalUrls = [homepageCanonical];
    const guides = new Set<string>();
    for (const url of urls) {
      expect(url.startsWith(homepageUrl)).toBe(true);
      expect(url).toMatch(/\/[a-z0-9-]+\/$/);
      const response = await page.goto(url);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const howTo = page.getByRole("heading", { level: 2, name: /^How to / });
      await expect(howTo).toBeVisible();
      guides.add(await howTo.innerText());
      await expect(page.locator("main ol > li")).toHaveCount(3);
      await expect(page.locator("details > summary")).toHaveCount(2);
      await page.locator("details > summary").first().click();
      await expect(page.locator("details[open]")).toHaveCount(1);
      const related = await page.getByRole("navigation", { name: "Related tools" }).getByRole("link")
        .evaluateAll((links: HTMLAnchorElement[]) => links.map((link) => link.href));
      expect(new Set(related).size).toBe(3);
      for (const href of related) {
        expect(href).not.toBe(url);
        expect(urls).toContain(href);
      }
      const expected = new URL(url.slice(homepageUrl.length), homepageCanonical).href;
      await expect(page.locator(canonical)).toHaveAttribute("href", expected);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", expected);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", await page.title());
      canonicalUrls.push(expected);
      titles.add(await page.title());
      const summary = await page.locator(description).getAttribute("content");
      expect(summary).toBeTruthy();
      const name = await page.getByRole("heading", { level: 1 }).innerText();
      expect(await readGraph(page)).toEqual([
        expect.objectContaining({
          "@type": "WebApplication", "@id": `${expected}#application`, url: expected,
          name, description: summary, isPartOf: { "@id": websiteId }, isAccessibleForFree: true,
          offers: { "@type": "Offer", price: 0, priceCurrency: "USD", url: expected },
        }),
        expect.objectContaining({
          "@type": "BreadcrumbList", "@id": `${expected}#breadcrumb`,
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "PDF tools", item: homepageCanonical },
            { "@type": "ListItem", position: 2, name, item: expected },
          ],
        }),
      ]);
      descriptions.add(summary);
    }
    expect(guides.size).toBe(urls.length);
    for (const url of infoUrls) {
      const response = await page.goto(url);
      expect(response?.status()).toBe(200);
      const expected = new URL(url.slice(homepageUrl.length), homepageCanonical).href;
      await expect(page.locator(canonical)).toHaveAttribute("href", expected);
      const heading = await page.getByRole("heading", { level: 1 }).innerText();
      const [entity] = await readGraph(page);
      expect(entity.url).toBe(expected);
      expect(entity.name).toBe(heading);
      expect(["AboutPage", "ContactPage", "WebPage"]).toContain(entity["@type"]);
      await expect(page.getByRole("article")).toBeVisible();
      titles.add(await page.title());
      descriptions.add(await page.locator(description).getAttribute("content"));
      canonicalUrls.push(expected);
    }
    expect(titles.size).toBe(canonicalUrls.length);
    expect(descriptions.size).toBe(canonicalUrls.length);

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

test("information pages work without PDF engines and link back to the directory", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await page.goto("./privacy-policy/");
  await expect(page.getByRole("button", { name: "Dark mode" })).toBeVisible();
  await page.getByRole("link", { name: "Contact the project" }).click();
  await expect(page).toHaveURL(/\/contact\/$/);
  await expect(page.getByRole("link", { name: "Visit GitHub Issues" })).toHaveAttribute("href",
    "https://github.com/Brown-Sage/pdf-workbench/issues");
  await expect(page.locator(canonical)).toHaveAttribute("href", /\/contact\/$/);
  expect((await readGraph(page))[0]["@type"]).toBe("ContactPage");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Privacy policy", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect(workers).toEqual([]);
  await page.getByRole("link", { name: "All tools" }).click();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
});

test("keyboard users can read a FAQ and follow a related tool on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./merge-pdf/");
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  const question = page.locator("details > summary").first();
  await question.press("Enter");
  await expect(page.locator("details[open]")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const link = page.getByRole("navigation", { name: "Related tools" }).getByRole("link").first();
  const destination = await link.evaluate((anchor: HTMLAnchorElement) => anchor.href);
  const title = await link.innerText();
  await link.press("Enter");
  await expect(page).toHaveURL(destination);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(title.trim());
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.locator("details[open]")).toHaveCount(0);
});

test("a FAQ opened before JavaScript loads stays open as the editor starts", async ({ page }) => {
  await page.route("**/*.js", async (route) => {
    await page.locator("details[open]").waitFor();
    await route.continue();
  });
  await page.goto("./merge-pdf/", { waitUntil: "commit" });
  await page.locator("details > summary").first().click();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  await expect(page.locator("details[open]")).toHaveCount(1);
});

test("clean routes preserve navigation history, metadata and legacy bookmarks", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  const homeTitle = await page.title();
  const homeGraph = await readGraph(page);
  const merge = page.getByRole("link", { name: /Merge PDFs/ });
  const newTab = page.context().waitForEvent("page");
  await merge.click({ modifiers: ["ControlOrMeta"] });
  const opened = await newTab;
  await expect(opened).toHaveURL(/\/pdf-workbench\/merge-pdf\/$/);
  const mergeGraph = await readGraph(opened);
  await opened.close();
  await expect(page).toHaveTitle(homeTitle);
  await merge.click();
  await expect(page).toHaveURL(/\/pdf-workbench\/merge-pdf\/$/);
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();
  await expect(page).toHaveTitle(/Merge PDF/i);
  await expect(page.locator(canonical)).toHaveAttribute("href", /\/merge-pdf\/$/);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /\/merge-pdf\/$/);
  expect(await readGraph(page)).toEqual(mergeGraph);

  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "Search tools" })).toBeVisible();
  await expect(page).toHaveTitle(homeTitle);
  expect(await readGraph(page)).toEqual(homeGraph);
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Merge PDFs", exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Merge PDF/i);
  expect(await readGraph(page)).toEqual(mergeGraph);
  await page.reload();
  await expect(page.getByRole("button", { name: "Choose PDFs", exact: true })).toBeEnabled();

  await page.goto("./?source=bookmark#redact");
  await expect(page).toHaveURL(/\/pdf-workbench\/redact-pdf\/\?source=bookmark$/);
  await expect(page.getByRole("heading", { name: "Redact PDF", exact: true })).toBeVisible();
  await expect(page.locator(canonical)).toHaveAttribute("href", /\/redact-pdf\/$/);
  expect(await readGraph(page)).toContainEqual(expect.objectContaining({
    "@type": "WebApplication", url: await page.locator(canonical).getAttribute("href"),
  }));
  expect(errors).toEqual([]);
});
