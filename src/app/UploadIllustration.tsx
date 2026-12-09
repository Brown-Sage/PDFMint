import { DotPattern } from "@/components/ui/dot-pattern";

export function UploadIllustration() {
  return (
    <div className="upload-illustration" aria-hidden="true">
      <DotPattern className="upload-dots" width={8} height={8} cr={0.75} />
      <svg viewBox="0 0 180 116" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M23 14v12m-6-6h12m122 67v12m-6-6h12M145 26h12m-6-6v12M24 90h12m-6-6v12" className="upload-registration" />
        <g transform="rotate(-13 79 56)">
          <rect className="upload-sheet-back" x="49" y="15" width="62" height="85" rx="2" />
          <path d="M59 30h24m-24 8h40m-40 7h32" />
        </g>
        <path className="upload-sheet-front" d="M70 13h44l16 16v71a2 2 0 0 1-2 2H70a2 2 0 0 1-2-2V15a2 2 0 0 1 2-2Z" />
        <path d="M114 13v16h16M80 70h35m-35 7h24m-24 7h13" />
        <rect className="upload-sheet-label" x="80" y="37" width="31" height="19" rx="1" />
        <text className="upload-sheet-text" x="95.5" y="50" textAnchor="middle">PDF</text>
        <rect className="upload-sheet-label" x="112" y="66" width="35" height="35" rx="2" />
        <path className="upload-sheet-arrow" d="M129.5 89V76m-5 5 5-5 5 5m-13 7v4h16v-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
