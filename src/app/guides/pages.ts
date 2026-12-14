export const pageGuides = {
  organize: {
    intro: "Rearrange individual pages from one or more PDFs, turn sideways scans upright, and leave out unwanted pages.",
    howTo: "How to rearrange, rotate, or remove PDF pages",
    steps: [
      "Open your PDFs and find the pages you want to change under Output pages.",
      "Drag a page into place, or select thumbnails and choose Rotate 90° or Remove from output.",
      "Check the final order and page count, then select Download PDF.",
    ],
    note: "Undo can restore a page removed from the output. It cannot reopen a file you closed under Source files.",
    faq: [
      ["How do I move several pages together?", "Select the pages, enter the position where the first one should land, then choose Move to. The pages move as a group in their current order."],
      ["Can I insert a cover from another PDF?", "Yes. Use Add PDFs to bring in the cover file, then select the cover page and move it to position 1. Remove any extra pages from the output."],
    ],
    related: ["merge", "extract", "page-numbers"],
  },
  merge: {
    intro: "Combine complete PDFs into one document in the order you choose, keeping each file’s pages together.",
    howTo: "How to merge multiple PDFs into one file",
    steps: [
      "Choose at least two PDFs, such as a report and its appendices.",
      "Under Source files, drag the files or use the up and down arrows to set their order.",
      "Check where each document begins in Output pages, then select Merge & download.",
    ],
    note: "Page order is preserved within each file, but bookmarks, interactive forms, and digital signatures may not carry over to the merged PDF.",
    faq: [
      ["Can I skip a cover sheet in the middle of the merged file?", "Use Organize PDF instead. It lets you remove just that sheet or move individual pages between sections."],
      ["How do I number the merged pages consecutively?", "Choose Add page numbers from Continue in… to number the combined PDF in one pass. Numbers already printed on the pages will still be visible."],
    ],
    related: ["organize", "page-numbers", "bookmarks"],
  },
  split: {
    intro: "Save chapters or other page ranges as separate PDFs and download multiple files together in a ZIP.",
    howTo: "How to split a PDF into separate files",
    steps: [
      "Open one PDF and use the Source pages thumbnails to find each section’s first and last pages.",
      "Enter the first range, such as 1-4, then choose Add range for each additional file, such as 5-9.",
      "Check the page count beside each range and download the ZIP, or download a PDF if you entered just one range.",
    ],
    note: "Each row accepts one page number or one continuous range. To save pages 1 and 5 together in a single PDF, use Extract pages instead.",
    faq: [
      ["Can two files share a page?", "Yes. Enter 1-3 and 3-6 in separate rows to include page 3 in both PDFs."],
      ["Do I have to include every page?", "No. Only the ranges you enter are exported. For example, start at page 2 to leave out a cover sheet."],
    ],
    related: ["extract", "organize", "merge"],
  },
  extract: {
    intro: "Pick pages from different parts of a PDF and save them together in one new file in their original order.",
    howTo: "How to extract selected pages into one PDF",
    steps: [
      "Open the source PDF and find the pages you want to keep in the thumbnail grid.",
      "Select thumbnails or enter a comma-separated list such as 1, 3-5 in Page ranges.",
      "Check the highlighted pages and the count on Download PDF, then download your selection.",
    ],
    note: "Overlapping ranges do not duplicate pages. For example, 2-4, 4-6 includes page 4 only once.",
    faq: [
      ["Can I put page 8 before page 2 by typing 8, 2?", "No. The result starts with page 2. Choose Organize PDF from Continue in… to change the order before downloading."],
      ["How do I save each selected page as a separate PDF?", "Use Split PDF and enter each page number in its own range row. Multiple PDFs download together as a ZIP."],
    ],
    related: ["split", "organize", "pdf-to-images"],
  },
  crop: {
    intro: "Trim blank borders from a scan or narrow the visible area of selected PDF pages.",
    howTo: "How to crop a PDF page or range",
    steps: [
      "Open the PDF and navigate to a page that shows the margins you want to trim.",
      "Drag a rectangle around the area to keep, or enter a percentage for each edge.",
      "Under Apply to, choose Current page, All pages, or Page ranges, then select Download cropped PDF.",
    ],
    note: "Cropping only hides content outside the rectangle. Use Redact PDF to remove sensitive information from the copy you share.",
    faq: [
      ["How do I crop the body of a report but keep the cover intact?", "Choose Page ranges and start at page 2. For a ten-page report, enter 2-10."],
      ["Will the same crop work on pages of different sizes?", "The margins are proportional. A 5% left margin trims more from a wide page than a narrow one. Preview both layouts to check that text stays inside the rectangle."],
    ],
    related: ["redact", "organize", "pdf-to-images"],
  },
  bookmarks: {
    intro: "Build a clickable PDF outline with chapter and subsection bookmarks, or fix links that point to the wrong page.",
    howTo: "How to add or edit PDF bookmarks",
    steps: [
      "Open the PDF and navigate to the first page of a section in the preview.",
      "Choose Add bookmark for that page and give it a title, or edit the title and destination of an existing entry.",
      "Use Preview to check each page destination, then select Download PDF with bookmarks.",
    ],
    note: "To rename an existing bookmark without changing its original link, edit only the title and leave the destination field blank.",
    faq: [
      ["How do I nest a subsection under a chapter?", "Navigate to the subsection’s first page, then choose Add child beside the chapter bookmark. Give the new entry a descriptive title."],
      ["What happens if I remove a parent bookmark?", "Remove deletes the bookmark and all entries nested beneath it, not the PDF pages they link to. Use Undo to restore the branch."],
    ],
    related: ["merge", "organize", "page-numbers"],
  },
  compress: {
    intro: "Reduce PDF file size and compare the original and compressed pages before deciding which copy to keep.",
    howTo: "How to compress a PDF and check image quality",
    steps: [
      "Choose one or more PDFs and review their original sizes under Selected PDFs.",
      "Start with Recommended compression and select Compress PDF or Compress PDFs.",
      "Review the savings and use Compare pages to check fine details before downloading individual PDFs or a batch ZIP.",
    ],
    note: "Compression optimizes the PDF structure and supported images without turning selectable text into pictures. Small print in scanned images can still lose sharpness.",
    faq: [
      ["Can I compress a PDF to a specific size, such as 2 MB?", "There is no exact size setting. Choose Try another level and use Extreme compression for a smaller file or Less compression to retain more image detail."],
      ["Why is a file missing from the batch ZIP?", "The ZIP contains only copies that became smaller. Check that file’s result for an error or a notice to keep the original."],
    ],
    related: ["split", "extract", "unlock"],
  },
} as const;
