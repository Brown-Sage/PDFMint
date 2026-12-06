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
| **Add watermark** | Preview and stamp a diagonal text watermark on every page, with adjustable opacity. Supports Latin text and common punctuation. |
| **Add page numbers** | Preview and number all or selected pages with a starting number and placement of your choice. |
| **Protect PDF** | Encrypt a PDF with a password using AES-256. The qpdf engine runs in a browser worker. |
| **Unlock PDF** | Download a decrypted copy by supplying the existing PDF password. |
| **Compress PDF** | Optimize losslessly or enter a maximum size in MB (1 MB = 1,000,000 bytes). The tool can re-encode supported embedded images while retaining PDF text and vectors. If you allow aggressive compression, it can also turn pages into images when the other methods miss the target; the resulting copy loses selectable text and interactive features. The tool reports the actual size and provides a comparison preview. |

## Run locally

Use Node.js 24 or newer.

```sh
npm ci --include=dev
npm run dev
```

Drop files on the home screen to open the organizer, or choose a specific tool. To try the production build locally:

```sh
npm run build
npm run preview
```

The `dist/` directory is ready for a static web host, including sites served from a subdirectory. GitHub Actions verifies each build and publishes default-branch builds to GitHub Pages.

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

For the offline demo, open the production preview, wait for **Choose PDFs** to become available, and go offline before adding the files. The page needs an initial load, and some PDFs may need additional viewer assets for previews. Password tools load their WebAssembly engine when opened. Page tools require unencrypted input; use **Unlock PDF** first if you know the password. Page exports do not guarantee preservation of interactive forms, bookmarks, or digital signatures.
