export const securityGuides = {
  protect: {
    intro: "Encrypt a PDF with AES-256 so recipients need a password to open the copy.",
    howTo: "How to password-protect a PDF",
    steps: [
      "Choose one PDF that opens without a password.",
      "Enter a strong, unique password in New password and type it again in Confirm password.",
      "Select Download protected PDF, then open the saved copy to check that your password works.",
    ],
    note: "Keep the password in a password manager. If you send the PDF by email, share the password through a separate channel, such as a phone call.",
    faq: [
      ["How long can the password be?", "Use a nonempty password of up to 127 UTF-8 bytes, with no null characters. Accented letters and many other characters take more than one byte each."],
      ["Does encryption hide sensitive details from someone who has the password?", "No. Anyone who opens the file can see the page contents. Use Redact PDF to remove details recipients should never see, then protect the redacted copy."],
    ],
    related: ["unlock", "redact", "metadata"],
  },
  unlock: {
    intro: "Use the current PDF password to save a decrypted copy for editing or printing without repeated password prompts.",
    howTo: "How to remove a PDF password",
    steps: [
      "Choose one encrypted PDF you have permission to unlock.",
      "Enter the password that opens the file in Current PDF password.",
      "Select Download unlocked PDF and save the copy somewhere only authorized readers can access.",
    ],
    note: "The original stays encrypted. Anyone with the unlocked copy can open it without a password, so check which file you attach before sending it.",
    faq: [
      ["Can I unlock a PDF if I forgot the password?", "No. This tool requires the existing password and cannot recover it. Ask the sender for the password or an unencrypted copy."],
      ["How do I change the password instead of removing it?", "Unlock the PDF with its current password, then open the decrypted copy in Protect PDF and set a new password."],
    ],
    related: ["protect", "organize", "fill-and-sign"],
  },
  metadata: {
    intro: "Inspect properties such as author, title and creation date, then remove document properties and XMP metadata from a PDF copy.",
    howTo: "How to remove metadata from a PDF",
    steps: [
      "Choose the PDF you plan to share.",
      "Review Document properties for names, dates, keywords and custom fields that could identify the source.",
      "Select Download PDF without metadata, then reopen the saved copy here to check its properties.",
    ],
    note: "Page content, comments and attachments remain in the copy. Check those separately for names, contact details and other identifying information.",
    faq: [
      ["Can I remove the author but keep the title?", "No. The export clears the document information and XMP metadata together. You can inspect individual fields but cannot choose which ones to keep."],
      ["What if the metadata preview cannot be read?", "You can still export the copy. A failed preview does not mean the PDF has no metadata, so check the saved file in a PDF viewer’s document properties before sharing."],
    ],
    related: ["redact", "protect", "unlock"],
  },
  redact: {
    intro: "Permanently remove marked text or images from a PDF copy by rebuilding each page as a masked image.",
    howTo: "How to redact sensitive information in a PDF",
    steps: [
      "Choose a PDF and draw boxes over sensitive areas, or select Find sensitive info to get suggestions.",
      "Approve or reject each dashed suggestion. Check every page and draw extra boxes over anything missed or only partly covered.",
      "Select Apply redactions, then Download redacted PDF. Inspect every page of the saved copy before sharing it.",
    ],
    note: "Every page becomes image-only, even pages without marks. The copy loses selectable text, interactive forms, links, attachments and original metadata. Unmarked visible details remain.",
    faq: [
      ["Can a reader move a black box to reveal the original text?", "No. The black areas are part of the exported page images, not removable shapes over the original text. Keep the original PDF separately if you need the removed information later."],
      ["What does Find sensitive info look for?", "It checks for email addresses, phone numbers, card numbers, Aadhaar and PAN, using English OCR on pages without selectable text. It can miss matches, and you need to mark details such as faces and signatures yourself."],
    ],
    related: ["metadata", "protect", "ocr"],
  },
} as const;
