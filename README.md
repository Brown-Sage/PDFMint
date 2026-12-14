# PDF Workbench

A browser-based PDF workspace. Documents are processed on your device.

| Tool | What it does |
| --- | --- |
| **Organize PDF** | Rearrange, rotate, or remove pages from one or more PDFs. Undo page edits before exporting. |
| **Merge PDFs** | Arrange complete PDFs and merge them in that order. |
| **Split PDF** | Export one PDF per range. Multiple ranges download together as a ZIP. |
| **Extract pages** | Select thumbnails or enter page ranges to export one PDF in source order. |
| **Images to PDF** | Arrange JPG and PNG images, then export one image per page at its natural aspect ratio. |
| **PDF to images** | Export selected or all pages in JPG or PNG, at up to 216 pixels per PDF inch. Multi-page exports download as a ZIP. Images are limited to 24 megapixels and 8,192 pixels per side, and batches to 256 MB of encoded images. |
| **PDF to text** | Copy or download selectable text from all pages or specific ranges. Image-only scans need a text layer. |
| **OCR PDF** | Make scanned English pages searchable and selectable without changing how they look. OCR runs on your device and skips pages that already have selectable text. |
| **Crop PDF** | Drag a crop rectangle or set margins for the current page, ranges, or every page. |
| **Add watermark** | Preview and stamp a diagonal text watermark on every page, with adjustable opacity. Supports Latin text and common punctuation. |
| **Add page numbers** | Preview and number all or selected pages with a starting number and placement of your choice. |
| **Fill and sign** | Fill standard interactive PDF form fields and place a visible typed or drawn signature. |
| **Annotate PDF** | Add highlights, notes, and freehand ink as PDF annotations. |
| **Find and replace text** | Search visible PDF text blocks and replace one match or all matches. Preview the edited copy before saving. |
| **Edit bookmarks** | Add, rename, retarget, nest, and remove bookmarks in the PDF outline. |
| **Remove metadata** | Inspect document properties and export a copy without the document info and XMP metadata. |
| **Redact PDF** | Mark areas manually or review local suggestions for email addresses, phone numbers, card numbers, Aadhaar, and PAN. Suggestions use English OCR on pages without selectable text and can miss sensitive content. Check every page before sharing. |
| **Protect PDF** | Encrypt a PDF with a password using AES-256. The qpdf engine runs in a browser worker. |
| **Unlock PDF** | Download a decrypted copy by supplying the existing PDF password. |
| **Compress PDF** | Choose Extreme, Recommended, or Less compression for one or more PDFs. The tool optimizes document structure and supported embedded images without rasterizing text. Compare sizes and pages, download individual results, or save a batch as a ZIP. |

## Run locally

Use Node.js 24 or newer.

```sh
npm ci --include=dev
npm run dev
```

Use **Search tools** to filter by name, action, or category. For example, search for `rotate`, `JPG`, or `security`. Press Escape to clear the search.

Choose or drop files on the home screen to start a new session in **Organize PDF**. Use **Add PDFs** inside the workspace to keep the current files and add more. **Start over** clears the open files and their unsaved edits without changing the original PDFs.

For tools that produce a single PDF, select a destination in **Continue in…** to open the result in another tool without downloading it first.

Use **Undo** and **Redo** for page edits, merge order, split and extract ranges, crops, form and signature changes, annotations, bookmarks, redaction marks, stamps, and text replacements. Outside input fields, use Ctrl/⌘+Z to undo and Ctrl/⌘+Shift+Z to redo. History holds up to 50 edits per tool. Adding or closing files is not undoable.

**Find and replace text** loads PDFium locally and edits the original text objects in a copy. Matches must fit within a single visible text block. Scanned images, hidden OCR layers, nested graphics, and signed documents are not supported. Some embedded fonts have only a subset of characters. Longer replacements are squeezed to fit; check the preview. Use **Redact PDF**, not replacement, to remove sensitive content.

Redaction builds a new PDF from masked page images, rather than covering the source with removable shapes. Every page in the redacted copy is image-only, so it has no selectable text, interactive features, attachments, or original file metadata. Unmarked content that is visible on the page is retained. The original PDF is unchanged.

To try the production build locally:

```sh
npm run build
npm run preview
```

The `dist/` directory contains the home page, all 20 tools, and the About, How it works, Privacy, Terms and Contact pages. Publish it to a static host that serves `index.html` for directory URLs such as `/merge-pdf/` and redirects slashless directory URLs to the trailing-slash version. No server-side rendering or SPA rewrite is required.

Set `SITE_URL` to the public HTTP(S) URL, including any deployment subdirectory, to set the canonical links, social previews, and sitemap for that deployment:

```sh
SITE_URL=https://example.com/pdf-workbench/ npm run build
```

Leave it unset or empty to use `https://brown-sage.github.io/pdf-workbench/`. GitHub Actions reads the `SITE_URL` repository variable, verifies each build, and publishes default-branch builds to GitHub Pages.

The build emits `sitemap.xml` and `robots.txt`. Crawlers look for `robots.txt` only at the origin root (`https://example.com/robots.txt`), not in a project subdirectory. For a subdirectory deployment such as a GitHub Pages project site, list the project's absolute sitemap URL in the origin's `robots.txt` if you control it, or submit the sitemap directly to the search engine.

## Checks

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

## How it works

- `src/features/workspace` owns shared import and export state, while each tool handles its own controls.
- `src/pdf/page-plan.ts` describes the output order for the preview and exporter.
- `src/pdf/preview.service.ts` reads local files using PDF.js.
- `src/pdf/export.worker.ts` runs the `pdf-lib` export off the UI thread.
- `src/pdf/ocr.worker.ts` runs Tesseract.js and builds a searchable copy. The English model (`4.0.0_best_int` from `@tesseract.js-data/eng`) and the engine are served by the app and loaded when needed.

For the offline demo, open the production preview, wait for **Choose PDFs** to become available, and go offline before adding the files. The page needs an initial load, and some PDFs may need additional viewer assets for previews. Password tools load their WebAssembly engine after you select a PDF. Wait for the download button to become available before going offline. Page tools require unencrypted input; use **Unlock PDF** first if you know the password. Page exports do not guarantee preservation of interactive forms, bookmarks, or digital signatures.
