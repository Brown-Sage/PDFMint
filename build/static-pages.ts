import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "vite";
import { guides } from "../src/app/guides/index.ts";
import { getPageMetadata } from "../src/app/seo.ts";
import { ToolGuide } from "../src/app/ToolGuide.tsx";
import { information } from "../src/app/information.ts";
import { SiteFooter, SiteInfo } from "../src/app/SiteInfo.tsx";
import { pagePath, toolGroups, tools, type SitePage, type Tool } from "../src/app/tools.ts";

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
const homeHref = `./${pagePath(null)}`;
const startup = `<div class="drop-zone startup" role="status">Starting the local PDF tools…</div>
    <noscript><p class="panel-note">Enable JavaScript to work on PDFs in your browser.</p></noscript>`;

function toolIcon(category: string) {
  return `<span class="tool-icon" data-category="${escapeHtml(category)}" aria-hidden="true">
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6" />
    </svg>
  </span>`;
}

function renderHeader(isHome: boolean) {
  return `<header class="site-header">
  <div class="shell header-inner">
    <a class="brand" href="${homeHref}"><img class="brand-mark" src="./favicon.svg" alt="" width="35" height="35" /> <span>PDF <strong>Workbench</strong></span></a>
    <nav class="site-nav" aria-label="Main navigation"><a href="${homeHref}"${isHome ? ' aria-current="page"' : ""}>All tools</a></nav>
  </div>
</header>`;
}

function renderHome() {
  const groups = toolGroups.map(({ title, ids }) => {
    const entries = ids.map((tool) => `<li>
      <a class="tool-link" href="${escapeHtml(`./${pagePath(tool)}`)}">
        ${toolIcon(title)}
        <span class="tool-copy"><strong>${escapeHtml(tools[tool].title)}</strong><span>${escapeHtml(tools[tool].description)}</span></span>
        <span class="tool-arrow" aria-hidden="true">↗</span>
      </a>
    </li>`).join("\n");
    const name = escapeHtml(title);
    return `<section class="tool-group" aria-label="${name}">
    <div class="tool-group-heading"><h3>${name}</h3><span>${ids.length} tools</span></div>
    <ul>${entries}</ul>
  </section>`;
  }).join("\n");

  return `<main class="shell home">
  <section class="home-hero" aria-labelledby="home-title">
    <div class="hero-copy">
      <span class="hero-kicker">Private by design</span>
      <h1 id="home-title">A better way to <span>work with PDFs.</span></h1>
      <p>Edit, organize, and convert your PDFs right in your browser. No accounts. No uploads.</p>
    </div>
    <div class="intake-panel">${startup}</div>
  </section>
  <div class="directory">
    <div class="directory-header"><h2 id="tools-title">Tool directory</h2></div>
    <nav id="tool-results" aria-labelledby="tools-title">${groups}</nav>
  </div>
</main>`;
}

function renderTool(tool: Tool, category: string) {
  const title = escapeHtml(tools[tool].title);
  return `<main class="shell workspace" data-tool="${escapeHtml(tool)}">
  <nav class="breadcrumbs" aria-label="Breadcrumb">
    <a href="${homeHref}"><span aria-hidden="true">←</span> PDF tools</a>
    <span aria-hidden="true">›</span>
    <span aria-current="page">${title}</span>
  </nav>
  <div class="workspace-heading">
    ${toolIcon(category)}
    <div><h1>${title}</h1><p>${escapeHtml(guides[tool].intro)}</p></div>
  </div>
  ${startup}
  ${renderToStaticMarkup(createElement(ToolGuide, { tool }))}
</main>`;
}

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

        function renderPage(page: SitePage, main: string) {
          const { title, canonical, tags, jsonLd } = getPageMetadata(page, siteUrl);
          const footer = renderToStaticMarkup(createElement(SiteFooter, { current: page && typeof page === "object" ? page : undefined }));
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
            .replace('<div id="root"></div>', () => `<div id="root">\n${renderHeader(page === null)}\n${main}\n${footer}\n</div>`);
        }

        index.source = renderPage(null, renderHome());
        for (const page of information) {
          const main = renderToStaticMarkup(createElement(SiteInfo, { page }));
          this.emitFile({ type: "asset", fileName: `${pagePath(page)}index.html`, source: renderPage(page, main) });
        }
        for (const { title, ids } of toolGroups) {
          for (const tool of ids) {
            this.emitFile({ type: "asset", fileName: `${pagePath(tool)}index.html`, source: renderPage(tool, renderTool(tool, title)) });
          }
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
