import { availableTools, pagePath, tools, type SitePage, type Tool } from "./tools.ts";

declare const __SITE_URL__: string;

const siteName = "PDF Workbench";
const home = {
  title: "Free PDF Tools in Your Browser",
  description: "Edit, organize, convert, and protect PDFs with 20 free browser tools. Your files stay on your device, with no accounts or uploads.",
};
const toolPages = {
  organize: {
    title: "Organize PDF Pages",
    description: "Reorder, rotate, and remove pages from one or more PDFs. Review your changes before exporting a new PDF from your browser.",
  },
  merge: {
    title: "Merge PDF Files",
    description: "Combine multiple PDFs into one file. Drag files into the order you want and download the merged PDF without uploading your documents.",
  },
  split: {
    title: "Split a PDF by Page Range",
    description: "Split a PDF into separate files by entering page ranges. Save one range as a PDF or download multiple ranges together as a ZIP.",
  },
  extract: {
    title: "Extract Pages from a PDF",
    description: "Select PDF pages by thumbnail or enter page ranges. Export the selected pages in their original order as a new PDF.",
  },
  "images-to-pdf": {
    title: "Convert JPG and PNG Images to PDF",
    description: "Arrange JPG and PNG images and combine them into one PDF. Each image becomes a separate page at its original aspect ratio.",
  },
  "pdf-to-images": {
    title: "Convert PDF Pages to JPG or PNG",
    description: "Turn selected or all PDF pages into JPG or PNG images. Choose a resolution and download multiple pages together as a ZIP.",
  },
  "pdf-to-text": {
    title: "Extract Selectable Text from a PDF",
    description: "Copy or download selectable text from a PDF. Extract text from the entire document or only the page ranges you need.",
  },
  ocr: {
    title: "OCR a Scanned PDF",
    description: "Make scanned English PDFs searchable and selectable while preserving how the pages look. Optical character recognition runs on your device.",
  },
  crop: {
    title: "Crop PDF Pages",
    description: "Trim PDF margins by dragging a crop rectangle or setting margins manually. Apply the crop to one page, a range, or the entire PDF.",
  },
  "fill-and-sign": {
    title: "Fill and Sign a PDF",
    description: "Fill interactive PDF form fields and place a visible typed or drawn signature. Save the finished copy without uploading your document.",
  },
  annotate: {
    title: "Annotate a PDF",
    description: "Highlight PDF pages, add notes, and draw freehand. Download a copy with your annotations directly from your browser.",
  },
  replace: {
    title: "Find and Replace Text in a PDF",
    description: "Find selectable text in a PDF and replace one match or all matches. Preview your edits before saving the updated copy.",
  },
  bookmarks: {
    title: "Edit PDF Bookmarks",
    description: "Add, rename, nest, or remove PDF bookmarks. Change where a bookmark points and save an updated document outline in a new copy.",
  },
  metadata: {
    title: "Inspect and Remove PDF Metadata",
    description: "Inspect PDF properties and save a copy without its document information or XMP metadata. The original file stays unchanged.",
  },
  redact: {
    title: "Redact Sensitive Content in a PDF",
    description: "Mark sensitive text and images for removal. Save a flattened, redacted PDF copy you can review before sharing.",
  },
  watermark: {
    title: "Add a Text Watermark to a PDF",
    description: "Preview a diagonal text watermark with adjustable opacity, then stamp it across every page of a PDF on your device.",
  },
  "page-numbers": {
    title: "Add Page Numbers to a PDF",
    description: "Number every PDF page or just the ranges you choose. Set the starting number and position, and preview the result before saving.",
  },
  protect: {
    title: "Password-Protect a PDF",
    description: "Require a password to open a PDF with AES-256 encryption. Create the password-protected copy locally in your browser.",
  },
  unlock: {
    title: "Unlock a PDF with Its Password",
    description: "Enter the existing PDF password to remove encryption and download an unlocked copy. Your file and password stay on your device.",
  },
  compress: {
    title: "Compress PDF Files",
    description: "Reduce the size of one or more PDFs with three compression levels. Compare file sizes and page previews before downloading the results.",
  },
} satisfies Record<Tool, typeof home>;

function directoryGraph(canonical: string) {
  const directoryId = `${canonical}#tool-results`;
  return [
    {
      "@type": "WebSite",
      "@id": `${canonical}#website`,
      url: canonical,
      name: siteName,
      description: home.description,
      mainEntity: { "@id": directoryId },
    },
    {
      "@type": "ItemList",
      "@id": directoryId,
      name: "Tool directory",
      itemListElement: availableTools.map((tool, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: tools[tool].title,
        url: new URL(pagePath(tool), canonical).href,
      })),
    },
  ];
}

function pageGraph(page: NonNullable<SitePage>, canonical: string, siteUrl: string) {
  const name = typeof page === "string" ? tools[page].title : page.title;
  return [
    typeof page === "object" ? {
      "@type": page.type,
      "@id": `${canonical}#page`,
      url: canonical,
      name,
      description: page.description,
      isPartOf: { "@id": `${siteUrl}#website` },
    } : {
      "@type": "WebApplication",
      "@id": `${canonical}#application`,
      url: canonical,
      name,
      description: toolPages[page].description,
      isPartOf: { "@id": `${siteUrl}#website` },
      applicationCategory: "UtilitiesApplication",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: 0, priceCurrency: "USD", url: canonical },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonical}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "PDF tools", item: siteUrl },
        { "@type": "ListItem", position: 2, name, item: canonical },
      ],
    },
  ];
}

export function getPageMetadata(page: SitePage, siteUrl: string) {
  const copy = typeof page === "string" ? toolPages[page] : page ?? home;
  const title = `${copy.title} | ${siteName}`;
  const { description } = copy;
  const canonical = new URL(pagePath(page), siteUrl).href;
  const image = new URL("social-card.png", siteUrl).href;

  return {
    title,
    canonical,
    // Script data isn't HTML-decoded. Escape '<' in JSON so no value can end the script.
    jsonLd: JSON.stringify({
      "@context": "https://schema.org",
      "@graph": page ? pageGraph(page, canonical, siteUrl) : directoryGraph(canonical),
    }).replaceAll("<", "\\u003c"),
    tags: [
      ["name", "description", description],
      ["property", "og:title", title],
      ["property", "og:description", description],
      ["property", "og:url", canonical],
      ["property", "og:type", "website"],
      ["property", "og:site_name", siteName],
      ["property", "og:image", image],
      ["property", "og:image:width", "1200"],
      ["property", "og:image:height", "630"],
      ["name", "twitter:card", "summary_large_image"],
      ["name", "twitter:title", title],
      ["name", "twitter:description", description],
      ["name", "twitter:image", image],
    ] as const,
  };
}

export function applyPageMetadata(page: SitePage) {
  const { title, canonical, tags, jsonLd } = getPageMetadata(page, __SITE_URL__);
  const { head } = document;
  document.title = title;

  let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    head.append(link);
  }
  link.href = canonical;

  let script = head.querySelector<HTMLScriptElement>('script[type="application/ld+json"]');
  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    head.append(script);
  }
  if (script.textContent !== jsonLd) script.textContent = jsonLd;

  for (const [attribute, name, content] of tags) {
    let meta = head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute(attribute, name);
      head.append(meta);
    }
    meta.content = content;
  }
}
