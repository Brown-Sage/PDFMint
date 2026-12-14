export const conversionGuides = {
  "images-to-pdf": {
    intro: "Combine JPG photos and PNG screenshots into one PDF, with each image on its own page.",
    howTo: "How to turn JPG and PNG images into a PDF",
    steps: [
      "Drop your images into the workspace, or choose them from your device.",
      "Use the arrows below each thumbnail to put the pages in order. Remove any duplicates with the × button.",
      "Choose Fit each image, A4 or US Letter under Page size, then select Download PDF.",
    ],
    note: "Fit each image makes the page match the image’s proportions. For printing, A4 and US Letter center the full image on the sheet with margins.",
    faq: [
      [
        "Can I mix portrait and landscape photos?",
        "Yes. Even on A4 or US Letter, the page turns to landscape for a wide image and back to portrait for a tall one. Neither image is stretched.",
      ],
      [
        "Can I search the words in a photo of a document?",
        "Not immediately. The PDF contains images, not selectable text. For photos of printed English, open the result in OCR PDF to add a searchable text layer.",
      ],
    ],
    related: ["ocr", "merge", "pdf-to-images"],
  },
  "pdf-to-images": {
    intro: "Save whole PDF pages as JPG or PNG images, including the text, photos and diagrams on each page.",
    howTo: "How to convert PDF pages to JPG or PNG",
    steps: [
      "Open a PDF and enter page numbers or ranges such as 1, 3-5. Leave Page ranges blank for every page.",
      "Choose JPG or PNG and set the resolution to 72, 144 or 216 pixels per inch.",
      "Check the selected thumbnails, then download a single image or a ZIP containing one image per page.",
    ],
    note: "Each image is limited to 24 megapixels and 8,192 pixels per side. Lower the resolution if a page is too large. If the images total more than 256 MB, export smaller batches.",
    faq: [
      [
        "Should I choose JPG or PNG?",
        "JPG usually makes smaller files for photos. PNG keeps fine lines and small lettering sharp without adding compression artifacts, which helps with charts and screenshots.",
      ],
      [
        "Can I save just one diagram from a page?",
        "This tool renders the entire visible page. Use Crop PDF to trim the page to the diagram first, then convert the cropped page to PNG.",
      ],
    ],
    related: ["crop", "images-to-pdf", "pdf-to-text"],
  },
  "pdf-to-text": {
    intro: "Copy selectable text from a few PDF pages or save the whole document’s text as a plain .txt file.",
    howTo: "How to extract text from a PDF",
    steps: [
      "Open the PDF and enter a range such as 2-4, 7, or leave Page ranges blank to read all pages.",
      "Select Extract text and check the preview for missing passages or unexpected line breaks.",
      "Choose Copy text to paste the result into another app, or Download text to save a .txt file.",
    ],
    note: "Pages with no selectable text are counted but left out of the result. A blank line separates the pages that do contain text.",
    faq: [
      [
        "Why can I see words on a page but get no text from it?",
        "The words may be part of a scanned image. For printed English, run OCR PDF first, then extract text from the searchable copy.",
      ],
      [
        "Will tables and columns keep their layout?",
        "No. Plain text has no table cells or page layout. Compare the preview with the PDF before relying on the order of columns or matching figures to row labels.",
      ],
    ],
    related: ["ocr", "extract", "replace"],
  },
  ocr: {
    intro: "Make scanned English documents searchable and selectable by adding an invisible text layer that leaves the page images intact.",
    howTo: "How to make a scanned PDF searchable with OCR",
    steps: [
      "Open a PDF containing scans of printed English pages.",
      "Enter the pages to recognize, or leave Page ranges blank for the whole document, then select Run OCR.",
      "Review the counts of searchable and skipped pages. If OCR added text, select Download searchable PDF.",
    ],
    note: "Recognition runs on your device. Faint print and blurry scans can lead to errors, so compare names and numbers you copy with the original page image.",
    faq: [
      [
        "Why did OCR skip a page that contains a scan?",
        "OCR skips the entire page if it already has selectable text, even when other words are inside an image. If no pages gain new text, there’s no new PDF to download.",
      ],
      [
        "Can I get a text file instead of a searchable PDF?",
        "Run OCR first, then open the searchable PDF in PDF to text. Choose Extract text followed by Download text to save the recognized words as a .txt file.",
      ],
    ],
    related: ["pdf-to-text", "images-to-pdf", "unlock"],
  },
} as const;
