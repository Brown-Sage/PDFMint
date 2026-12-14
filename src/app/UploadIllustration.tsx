export function UploadIllustration() {
  return (
    <svg className="upload-illustration" viewBox="0 0 136 116" fill="none" aria-hidden="true">
      <path className="upload-orbit" d="M20 63c-7-18 10-36 38-43 28-8 57 1 62 17 6 18-13 39-41 47-28 7-53-3-59-21Z" />
      <path className="upload-spark" d="M22 26v12m-6-6h12M112 73v10m-5-5h10m-4-61v14m-7-7h14M27 80v8m-4-4h8" />
      <rect className="upload-sheet-back" x="39" y="23" width="49" height="68" rx="8" transform="rotate(-14 39 23)" />
      <path className="upload-sheet-front" d="M58 17h30l16 16v59a7 7 0 0 1-7 7H58a7 7 0 0 1-7-7V24a7 7 0 0 1 7-7Z" />
      <path className="upload-sheet-fold" d="M88 17v11a5 5 0 0 0 5 5h11M62 69h27M62 77h19" />
      <rect className="upload-sheet-label" x="61" y="42" width="31" height="17" rx="4" />
      <text className="upload-sheet-text" x="76.5" y="53.5" textAnchor="middle">PDF</text>
      <rect className="upload-sheet-label" x="87" y="75" width="33" height="33" rx="10" />
      <path className="upload-sheet-arrow" d="M103.5 95V83m-4 4 4-4 4 4m-10 6v6h12v-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
