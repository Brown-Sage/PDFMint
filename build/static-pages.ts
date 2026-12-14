import { createElement } from "react";
import { renderToString } from "react-dom/server";
import type { Plugin } from "vite";
import { getPageMetadata } from "../src/app/seo.ts";
import { PageShell } from "../src/app/PageShell.tsx";
import { information } from "../src/app/information.ts";
import { availableTools, pagePath, type SitePage } from "../src/app/tools.ts";

const defaultSiteUrl = "https://brown-sage.github.io/pdf-workbench/";

export function resolveSiteUrl(value: string | undefined): string {
  const input = value?.trim() || defaultSiteUrl;
  const url = URL.parse(input);
  // Disallow credentials and query/fragment delimiters even if their values are empty.
  if (!url || !/^https?:\/\/[^/?#@\\\s]+(?:\/[^?#\\\r\n\t]*)?$/i.test(input)) {
    throw new Error("SITE_URL must be an absolute HTTP(S) URL without credentials, a query, or a fragment (e.g. https://example.com/pdf-workbench/).");
  }
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/`;
  return url.href;
}

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => entities[character]);

export function staticPages(siteUrl: string): Plugin {
  return {
    name: "pdf-workbench:static-pages",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset" || typeof index.source !== "string") {
          this.error("Expected Vite to emit index.html before generating static pages.");
        }
        const template = index.source;
        const locations: string[] = [];

        function renderPage(page: SitePage) {
          const { title, canonical, tags, jsonLd } = getPageMetadata(page, siteUrl);
          const html = renderToString(createElement(PageShell, { page }));
          const canonicalText = escapeHtml(canonical);
          locations.push(`  <url><loc>${canonicalText}</loc></url>`);
          const metadata = [
            `<title>${escapeHtml(title)}</title>`,
            `<link rel="canonical" href="${canonicalText}" />`,
            `<script type="application/ld+json">${jsonLd}</script>`,
            ...tags.map(([attribute, name, content]) => `<meta ${attribute}="${name}" content="${escapeHtml(content)}" />`),
          ].join("\n    ");

          return template
            .replace('<base href="/">', `<base href="${page ? "../" : "./"}">`)
            .replace(/<!-- page metadata -->[\s\S]*?<!-- \/page metadata -->/, () => metadata)
            .replace('<div id="root"></div>', () => `<div id="root">${html}</div>`);
        }

        index.source = renderPage(null);
        for (const page of [...information, ...availableTools]) {
          this.emitFile({ type: "asset", fileName: `${pagePath(page)}index.html`, source: renderPage(page) });
        }

        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations.join("\n")}\n</urlset>\n`,
        });
        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source: `User-agent: *\nAllow: /\nSitemap: ${new URL("sitemap.xml", siteUrl).href}\n`,
        });
      },
    },
  };
}
