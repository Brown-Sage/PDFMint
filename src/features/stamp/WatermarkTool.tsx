import { useState } from "react";
import { exportStamp } from "../../pdf/export-client";
import type { PdfStamp } from "../../pdf/stamp.service";
import { DownloadButton } from "../workspace/DownloadButton";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";
import { StampPreview } from "./StampPreview";

export function WatermarkTool({ source, editor }: { source: PreviewSource; editor: PdfWorkspace }) {
  const [text, setText] = useState("");
  const [opacity, setOpacity] = useState(30);
  const locked = editor.job !== null;
  const stamp: PdfStamp | null = text.trim() ? { kind: "watermark", text: text.trim(), opacity: opacity / 100 } : null;

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Watermark settings</h2>
        <DownloadButton label="Download watermarked PDF" disabled={!stamp || locked} onClick={() => {
          if (!stamp) return;
          void editor.downloadGenerated("watermarked.pdf", async () => {
            const bytes = await exportStamp({ file: source.file, stamp });
            return new Blob([bytes], { type: "application/pdf" });
          });
        }} />
      </div>
      <div className="editor-toolbar">
        <label className="inline-field">
          Watermark text
          <input className="field" value={text} maxLength={80} disabled={locked} placeholder="e.g. DRAFT"
            onChange={(event) => setText(event.target.value)} />
        </label>
        <label className="inline-field">
          Opacity
          <input type="range" min={10} max={90} step={5} value={opacity} disabled={locked}
            aria-valuetext={`${opacity}%`} onChange={(event) => setOpacity(Number(event.target.value))} />
          <span>{opacity}%</span>
        </label>
      </div>
      <p className="panel-note">Places a diagonal text watermark on every page. Supports Latin text and common punctuation.</p>
      <StampPreview key={JSON.stringify(stamp)} file={source.file} stamp={stamp} page={0} disabled={locked} />
    </>
  );
}
