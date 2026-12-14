import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { exportStamp } from "../../pdf/export-client";
import type { PdfStamp } from "../../pdf/stamp.service";
import { DownloadButton } from "../workspace/DownloadButton";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";
import { StampPreview } from "./StampPreview";

export function WatermarkTool({ source, editor }: { source: PreviewSource; editor: PdfWorkspace }) {
  const [{ text, opacity }, edit, history] = useEditHistory({ text: "", opacity: 30 });
  const locked = editor.job !== null;
  const stamp: PdfStamp | null = text.trim() ? { kind: "watermark", text: text.trim(), opacity: opacity / 100 } : null;

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Watermark settings</h2>
        <DownloadButton label="Download watermarked PDF" handoff="pdf" disabled={!stamp || locked} onClick={(next) => {
          if (!stamp) return;
          void editor.downloadGenerated("watermarked.pdf", async () => {
            const bytes = await exportStamp({ file: source.file, stamp });
            return new Blob([bytes], { type: "application/pdf" });
          }, next);
        }} />
      </div>
      <div className="editor-toolbar">
        <label className="inline-field">
          Watermark text
          <Input className="w-48" value={text} maxLength={80} disabled={locked} placeholder="e.g. DRAFT"
            onChange={(event) => edit({ text: event.target.value, opacity }, "text")} />
        </label>
        <div className="inline-field">
          Opacity
          <Slider className="w-28" min={10} max={90} step={5} value={opacity} disabled={locked}
            aria-label="Opacity" onValueChange={(value) => edit({ text, opacity: value }, "opacity")} />
          <span>{opacity}%</span>
        </div>
        <HistoryControls history={history} disabled={locked} />
      </div>
      <p className="panel-note">Places a diagonal text watermark on every page. Supports Latin text and common punctuation.</p>
      <StampPreview key={JSON.stringify(stamp)} file={source.file} stamp={stamp} page={0} disabled={locked} />
    </>
  );
}
