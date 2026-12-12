# OCR PDF: implementation plan

Add **OCR PDF** as a single-file tool under **Convert**. It will make scanned English PDFs searchable and selectable by adding an invisible text layer to a copy. The original page images and other visible content stay in place. **PDF to text** continues to extract an existing text layer and can read the OCR result through the normal tool handoff.

## First release

1. Open a PDF, then choose all pages or enter ranges such as `1, 3–5`.
2. Select **Run OCR**. Show when the engine is loading, then show the current document page and progress through the selection. Offer **Cancel** during recognition.
3. Show counts for pages made searchable, pages already containing text, and pages where OCR found no usable text. If at least one page gained text, offer **Download searchable PDF** (`<original>-searchable.pdf`) and **Continue in another tool**. The copy contains all original pages in their original order.
4. If no pages gained text, explain why and keep the original. On an engine, render, or export error, show what failed and allow a retry. For an encrypted file, direct the user to **Unlock PDF** first.

English printed text is the initial target. If a page already has any non-whitespace extractable text, skip the entire page, even if it also contains a scan. This avoids duplicate layers when running OCR again. Adding text to just the scanned regions of a mixed page, replacing old OCR, automatic deskew/orientation, handwriting, and more languages are follow-ups. OCR can make mistakes on blurry scans and complex layouts; the original remains the reference.

## Engine and asset delivery

[Tesseract.js](https://github.com/naptha/tesseract.js/tree/v7.0.0) runs the recognition engine in a browser worker, but its input is an image. Use PDF.js to render each eligible page and pdf-lib to write the recognized text back to the original PDF. Tesseract can emit its own PDF, but that output would need to be grafted back onto the original pages; keeping the writer in pdf-lib gives us control over geometry, original content, and text extraction. [OCRmyPDF's skip mode and text-layer rendering](https://ocrmypdf.readthedocs.io/en/stable/advanced.html#control-of-ocr-options) are useful references for the behavior.

- Start with `tesseract.js` and `tesseract.js-core` `7.0.0` and `@tesseract.js-data/eng` `1.0.0`. Pin the versions used for the runtime and copied assets together. The English package's `4.0.0_best_int/eng.traineddata.gz` is about 2.95 MB compressed. Record its provenance and include the applicable engine, language data, and font notices in the distribution.
- Extend [`vite.config.ts`](../vite.config.ts)'s `viteStaticCopy` setup to publish `dist/worker.min.js` from Tesseract.js, the core files, and `eng.traineddata.gz` under `ocr/`. For the v7 LSTM-only engine, the directory-based loader selects among `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`, and `tesseract-core-relaxedsimd-lstm.wasm.js`. Preserve the upstream filenames and verify all three variants are present in the production build; the `.wasm.js` variants package the WASM. The browser should fetch only the variant it uses.
- Give `createWorker("eng", OEM.LSTM_ONLY, ...)` explicit `workerPath`, directory `corePath`, and directory `langPath` settings, with `gzip: true` and `workerBlobURL: false`. Resolve absolute same-origin URLs from `import.meta.env.BASE_URL` and `document.baseURI`, as [`preview.service.ts`](../src/pdf/preview.service.ts) does. Verify both `/` and the `/pdf-workbench/` deployment path. Keep the OCR code and assets lazy so the tool directory and other tools incur no OCR download.
- Use `PSM.AUTO` as the starting point for page layout. Request `recognize(image, {}, { blocks: true })` explicitly: the default plain-text output does not include word boxes. Pass a local PNG `Blob`; PDFs, images, and recognized text never leave the browser. A first run can need same-origin asset downloads. Cold offline use would require an offline asset cache, which is outside this release.

## Recognition and PDF output

### 1. Select and render pages

Use `PreviewSource.pdf` from [`usePdfWorkspace.ts`](../src/features/workspace/usePdfWorkspace.ts). Reuse [`parseSelection`](../src/pdf/page-ranges.ts) for validation, deduplication, and document order; expand a blank field to all pages. For each selected page, check `getTextContent()` and confirm there is no non-whitespace `str` before rendering. Start the OCR worker only when the first eligible page is found.

Render one page at a time against white. Aim for roughly 300 DPI (`scale: 300 / 72`) and reduce the scale as needed from the actual PDF.js viewport dimensions. Start with a 10-megapixel, 8,192-pixel-per-side cap, including canvas rounding, and verify it on a phone before settling on it. This reduces memory pressure and affects only recognition resolution. Reuse [`renderPdfPageImage`](../src/pdf/pdf-to-images.service.ts) for cancellable rendering, encoding, and canvas cleanup. If OCR needs a render option for excluding interactive annotation appearances, add it without changing the existing PDF-to-images defaults.

### 2. Recognize and map word positions

Reuse one Tesseract worker per run. Walk blocks → paragraphs → lines → words in OCR reading order. Keep only nonblank words with finite, nonempty boxes, and retain only the compact text and placement data after each page. Release each PNG and raw OCR result before starting the next page.

Convert the OCR pixel coordinates with the **same viewport** used to render the page. Use `viewport.convertToPdfPoint()` for the baseline origin and points along the text's right and up directions. This accounts for rotation, crop offsets, scale, `/UserUnit`, and the top-left to bottom-left coordinate change. Use the line baseline where reliable, with a baseline estimated from the word box as a fallback. The first release honors the PDF's rotation; leave OCR-side auto-rotation off so boxes still refer to the rendered image. Keep viewport math separate from PDF writing so it can be tested with fixed boxes.

### 3. Append an invisible text layer

Send the file and mapped word positions to the dedicated OCR worker. That keeps fontkit out of the eagerly loaded shared export worker and lets cancellation stop an in-progress write. Open the original with `updateMetadata: false`, add text operations only to pages with usable words, and save with `updateFieldAppearances: false`. Keep the original page objects, dimensions, rotation, content, links, form fields, and bookmarks. A rewritten copy does not retain the validity of digital signatures; ask for an unsigned copy if a digital signature is detected.

- Implement the writer separately (for example, `src/pdf/pdf-ocr-text-layer.ts`). Use pdf-lib text operators with `TextRenderingMode.Invisible` (`3 Tr`), an isolated graphics state, and a text matrix derived from the mapped baseline. Size the text to the OCR box and fit its width using font metrics. This makes the text selectable while keeping the original visible.
- Embed one subset of static Latin Noto Sans using `@pdf-lib/fontkit`; confirm the resulting Unicode mapping and punctuation round-trip through PDF.js. The source asset is a WOFF wrapper and the writer embeds a TrueType subset. Check glyph coverage before writing so unsupported characters can't crash the export or silently turn into unrelated glyphs. The app's CSS webfont is separate from the PDF font.
- Preserve line order and word spacing. Verify full phrases can be found and copied; extracting isolated words correctly is insufficient if a viewer joins them or highlights the wrong region.

### 4. Wire up the tool and job lifecycle

| Area | Change |
| --- | --- |
| [`src/app/tools.ts`](../src/app/tools.ts), [`src/app/App.tsx`](../src/app/App.tsx) | Add `ocr` (`#ocr`) to Convert and register its directory icon. Use the existing shared file selection and incoming handoff path. |
| [`src/features/workspace/ToolWorkspace.tsx`](../src/features/workspace/ToolWorkspace.tsx) | Mount a new `src/features/document/OcrTool.tsx`, keyed by source ID. Use the current workspace layout, shadcn controls, an inline range validation message, and accessible progress/status. |
| `src/pdf/ocr.service.ts` | Coordinate page eligibility, rendering, recognition, coordinate mapping, and per-page results. Keep Tesseract-specific worker startup and cleanup inside the OCR implementation. |
| [`src/features/workspace/DownloadButton.tsx`](../src/features/workspace/DownloadButton.tsx), [`usePdfWorkspace.ts`](../src/features/workspace/usePdfWorkspace.ts) | Reuse `DownloadButton` with `handoff="pdf"` and `editor.downloadGenerated`. Use the already-built PDF blob for both actions, so downloading or handing off never repeats recognition. |

Give each run an `AbortController`. Prevent duplicate starts; cancel on source change or tool exit. Pass the signal to PDF.js rendering and terminate the per-run worker on abort, including while it is loading the engine or building the PDF. Ignore stale progress and results by checking the run identity and signal.

**Prototype worker startup cancellation before building the UI.** In the pinned v7 source, `createWorker()` returns its handle only after initialization, and `terminate()` does not settle outstanding recognition promises. Wrap OCR operations with an abort/error path that settles the app's own promises and test missing core/model assets. If the public API cannot reliably dispose of a worker during startup, validate a dedicated, per-run controller worker using Tesseract's browser bundle and verify that terminating it also stops the child worker. Give startup a deadline and surface a retryable error rather than waiting indefinitely.

## Implementation order and verification

1. **Prove delivery and recognition.** Build a small spike that renders one image-only PDF page and returns word boxes. Verify the production build under `/pdf-workbench/`, first-run same-origin requests only, no OCR payload on other routes, and a clean failure/retry with a blocked model request.
2. **Prove the text layer.** Use synthetic word boxes to test PDF.js coordinate mapping at 0°, 90°, 180°, and 270°, with an offset CropBox and non-default `/UserUnit`. Reopen an actual OCR result in PDF.js, confirm extracted phrases and punctuation, and compare before/after renders at the same scale. In a PDF viewer, search a phrase and drag-select its words on a rotated scan to check highlight alignment. Confirm page boxes and sample links, forms, and bookmarks survive the write.
3. **Connect and exercise the full workflow.** Add focused cases to [`e2e/pdf-tools.spec.ts`](../e2e/pdf-tools.spec.ts). Use a generated high-contrast image-only page fixture with known printed text, a page with native text, and an unselected scan. Assert that only eligible selected pages gain text and that passing the result to **PDF to text** works. Cover blank/no-text results, all pages already searchable, an invalid range, and cancellation/retry during startup and recognition. Confirm a canceled run never offers a download and a second pass doesn't duplicate text.
4. Run `npm run build`, `npm test`, and `npm run test:e2e`. Check the existing light/dark layouts on laptop and mobile, with one larger scan on a phone to evaluate speed, memory, and the render cap. Confirm the selected PDF is never sent in a network request; the app should only make asset requests for OCR.

## Primary references

- [Tesseract.js v7 API](https://github.com/naptha/tesseract.js/blob/v7.0.0/docs/api.md), [local asset setup](https://github.com/naptha/tesseract.js/blob/v7.0.0/docs/local-installation.md), [core loader](https://github.com/naptha/tesseract.js/blob/v7.0.0/src/worker-script/browser/getCore.js), and [worker lifecycle source](https://github.com/naptha/tesseract.js/blob/v7.0.0/src/createWorker.js)
- [Published English model files](https://data.jsdelivr.com/v1/package/npm/@tesseract.js-data/eng@1.0.0/flat) and [Tesseract guidance on scan quality and resolution](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html)
- [PDF.js viewport conversion](https://mozilla.github.io/pdf.js/api/draft/PageViewport.html) and [pdf-lib text rendering mode](https://pdf-lib.js.org/docs/api/enums/textrenderingmode)
