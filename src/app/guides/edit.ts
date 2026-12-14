export const editGuides = {
  watermark: {
    intro: "Mark every page of a PDF with a diagonal text label such as DRAFT or FOR REVIEW.",
    howTo: "How to add a text watermark to a PDF",
    steps: [
      "Open the PDF and enter a short label in Watermark text, such as REVIEW COPY - MAY 2026.",
      "Choose Preview page 1 to see how the label looks over the page content.",
      "If the label obscures the text, lower Opacity and preview it again before choosing Download watermarked PDF.",
    ],
    note: "The label shrinks to fit each page. For a more prominent watermark, shorten the wording rather than increasing opacity.",
    faq: [
      ["Can I use a logo or a custom symbol?", "This tool accepts text only, up to 80 characters. Use Latin letters, numbers and common punctuation if the font cannot display a symbol."],
      ["Can I leave the cover unmarked?", "There’s no page selector for watermarks. Split off the cover, watermark the remaining pages, then merge the cover back in front."],
    ],
    related: ["split", "merge", "protect"],
  },
  "page-numbers": {
    intro: "Number a whole PDF or start on a later page to leave the cover and contents unnumbered.",
    howTo: "How to add page numbers to a PDF",
    steps: [
      "Open the PDF and leave Page ranges blank for all pages, or enter 3-12 to skip the first two pages of a 12-page report.",
      "Set Start at to the number you want on the first selected page, then choose Bottom center, Bottom right or Top right.",
      "Preview the first selected page to check the number’s position, then choose Download numbered PDF.",
    ],
    note: "New numbers sit on top of the page without moving existing content. If the footer is already full, try Top right instead.",
    faq: [
      ["Do skipped pages count toward the next number?", "No. With Page ranges set to 2-4, 7 and Start at set to 1, pages 2, 3 and 4 get numbers 1, 2 and 3. Page 7 gets 4."],
      ["How do I continue numbering from a previous volume?", "If the previous volume ends at 84, enter 85 in Start at. The starting value must be a whole number from 1 to 999,999."],
    ],
    related: ["organize", "merge", "bookmarks"],
  },
  "fill-and-sign": {
    intro: "Complete interactive PDF form fields and place a typed or hand-drawn signature on the page you choose.",
    howTo: "How to fill out and sign a PDF form",
    steps: [
      "Open the PDF and use Form fields to enter details, tick checkboxes or select answers from the available choices.",
      "Under Visible signature, type your name or choose Draw and sign in the pad, then select Use signature.",
      "Go to the signing page, click the signature line in the preview to move your signature there, then choose Download filled PDF.",
    ],
    note: "The signature is an image, not a certificate-based digital signature. If the recipient requires a digital certificate, use their signing process instead.",
    faq: [
      ["Why can’t I type on a blank line in my form?", "A printed line or a scan is not an interactive field. Only editable fields listed under Form fields accept changes. XFA forms, rich text and digital signature fields aren’t supported."],
      ["Can I sign a PDF that has no form fields?", "Yes. Use Visible signature even if the field list is empty. Clicking another spot moves the same signature rather than adding a second copy."],
    ],
    related: ["annotate", "redact", "protect"],
  },
  annotate: {
    intro: "Highlight a passage, attach a note or draw directly on a PDF page without changing the underlying text.",
    howTo: "How to highlight and comment on a PDF",
    steps: [
      "Open the PDF and go to the page you want to review.",
      "Choose Highlight text under Markup, select a passage and click Highlight selection.",
      "Choose Note, type a comment such as “Check this total” and click beside the figure. Select Download annotated PDF to save your marks.",
    ],
    note: "The PDF stores marks as annotations. Drawing over a name or account number does not remove it. Use Redact PDF for sensitive details.",
    faq: [
      ["How do I highlight a scanned page if I can’t select the words?", "Choose Highlight area and drag a rectangle over the line. This also works for charts, photos and handwritten text."],
      ["Can I circle a detail on a diagram?", "Choose Draw and trace a circle with your mouse, pen or finger. If the line misses the detail, use Undo and draw it again."],
    ],
    related: ["ocr", "replace", "redact"],
  },
  replace: {
    intro: "Correct a typo or update a repeated name in visible PDF text, one match at a time or throughout the document.",
    howTo: "How to find and replace text in a PDF",
    steps: [
      "Open an unsigned PDF and enter the old wording in Find text. For example, search for “May” with Match case on to skip lowercase “may”.",
      "Enter the new wording in Replace with. Use Next match to check the context, then choose Replace for one occurrence or Replace all for every match.",
      "Check the edited preview for spacing and missing characters, then choose Download edited PDF.",
    ],
    note: "Longer replacements are squeezed into the original width, and embedded fonts may lack new characters. If the result looks wrong, undo the edit and try shorter wording.",
    faq: [
      ["Why can’t I find a phrase I can see on the page?", "A match must fit within one visible text block. Try a single word if the phrase spans blocks. Scanned images, hidden OCR text and text inside nested graphics aren’t editable."],
      ["Can I remove a private address by leaving Replace with blank?", "A blank replacement deletes the visible match, but it isn’t secure redaction. Use Redact PDF to remove sensitive information from the copy you share."],
    ],
    related: ["annotate", "pdf-to-text", "redact"],
  },
} as const;
