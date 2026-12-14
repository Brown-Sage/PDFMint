export const repository = "https://github.com/Brown-Sage/pdf-workbench";

export const information = [
  {
    slug: "about", label: "About", title: "About PDF Workbench", type: "AboutPage",
    description: "PDF Workbench is a free collection of browser tools for editing and converting documents without sending them to a processing server.",
    sections: [
      ["Start with a task", "Choose a tool for a specific job, or drop a PDF on the home page to organize it. For example, you can reorder a report, merge it with an appendix and add page numbers without creating an account."],
      ["Keep control of your files", "The browser reads the files you select. Changes stay in the current tab until you download a copy. You can inspect the project’s source code on GitHub to see how the tools work."],
      ["Know when to use another editor", "For complex layouts, edit the original source document when possible. If you need a certificate-based signature, use a dedicated signing service. Always check the exported PDF before replacing an original."],
    ],
    action: ["See how local processing works", "./how-it-works/"],
  },
  {
    slug: "how-it-works", label: "How it works", title: "How PDF Workbench works", type: "WebPage",
    description: "Follow a PDF from file selection through local processing to download, and learn which resources need an internet connection.",
    sections: [
      ["1. Open a file", "Choose a tool and select or drop a file. The browser gives the app access to that file. PDF.js renders page previews on your device; there’s no upload queue."],
      ["2. Make changes", "Background workers handle tasks such as exporting pages and recognizing text. Tools load extra resources as needed, including the English OCR model and the password encryption engine. Keep an internet connection for tools and resources you haven’t loaded yet."],
      ["3. Review and save", "Download the result as a new file. Where available, use Continue in another tool to pass a copy directly to the next step. For example, you can merge reports, then number the combined pages. Save your work before reloading or closing the tab."],
      ["If a large document stalls", "Processing uses your device’s memory. Close unused tabs, try fewer pages at a time or choose a lower image resolution. Keep your original until you’ve checked every page of the result."],
    ],
    action: ["Merge PDFs", "./merge-pdf/"],
  },
  {
    slug: "privacy-policy", label: "Privacy", title: "Privacy policy", type: "WebPage",
    description: "What PDF Workbench processes on your device, what your browser stores and what the website host can see.",
    sections: [
      ["Documents and passwords", "PDF Workbench processes files, document text, signatures and PDF passwords in your browser. The app does not send these to a processing server or store them in an online account. It does not run advertising or analytics scripts."],
      ["Browser storage", "The app saves your selected light or dark theme in local storage. Your browser may cache site assets such as fonts and OCR data. Clearing site data removes the saved preference. Downloads and anything you copy to the clipboard remain under your device’s control."],
      ["Website requests", "Loading a page or tool requests files from the website host. The host may log your IP address, browser information, requested paths and access times. These requests are separate from the documents you open. Do not put sensitive information in URLs."],
      ["Shared devices and external links", "Close the tab when you finish and remove any sensitive downloads from shared devices. Links to GitHub open a separate service with its own privacy policy. Issue reports are public; never include a private document or password."],
    ],
    action: ["Contact the project", "./contact/"],
  },
  {
    slug: "terms", label: "Terms", title: "Terms of use", type: "WebPage",
    description: "Read the conditions for using PDF Workbench, including file permissions, output review and the limits of PDF editing tools.",
    sections: [
      ["Use files you’re authorized to edit", "Only process documents you have permission to use. Respect copyright, confidentiality and applicable law. Use the password removal tool only when you’re authorized and know the existing password."],
      ["Keep originals and check results", "The tools are provided as is, without a guarantee of accuracy or suitability for a particular purpose. Conversions may change formatting or remove interactive features. Editing a signed PDF can invalidate a digital signature. Keep a separate original and review the saved copy."],
      ["Sensitive or legally important documents", "OCR and automated redaction suggestions can miss information. Check every page before sharing. A drawn or typed signature is a visible mark, not identity verification or a certificate-based digital signature. Confirm the recipient’s requirements before relying on it."],
    ],
    action: ["Read the privacy policy", "./privacy-policy/"],
  },
  {
    slug: "contact", label: "Contact", title: "Contact PDF Workbench", type: "ContactPage",
    description: "Report a problem, suggest a PDF tool or ask a question through the project’s public GitHub issue tracker.",
    sections: [
      ["Check existing reports", "Search the issue tracker for the tool name or error message. If you find the same problem, add useful details to that report instead of opening a duplicate. A GitHub account is required to post."],
      ["Help reproduce the problem", "Include the tool, browser version, operating system, steps you took and what happened instead. For file-specific issues, describe the page count and whether the PDF is scanned, encrypted or contains forms."],
      ["Keep private information out", "GitHub issues are public. Do not post private files, passwords, identifying screenshots or sensitive security details. If an example is necessary, create a new document with fictional information."],
    ],
    action: ["Visit GitHub Issues", `${repository}/issues`],
  },
] as const;

export type InfoPage = (typeof information)[number];
