import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { exportStamp } from "../../pdf/export-client";
import { parseSelection } from "../../pdf/page-ranges";
import type { NumberPlacement, PdfStamp } from "../../pdf/stamp.service";
import { DownloadButton } from "../workspace/DownloadButton";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";
import { StampPreview } from "./StampPreview";

export function PageNumbersTool({ source, editor }: { source: PreviewSource; editor: PdfWorkspace }) {
  const [settings, edit, history] = useEditHistory({ text: "", start: "1", placement: "bottom-center" as NumberPlacement });
  const { text, start, placement } = settings;
  const locked = editor.job !== null;
  let indices: number[] = [];
  let rangeError = "";
  try {
    indices = text.trim()
      ? parseSelection(text, source.pageCount)
      : Array.from({ length: source.pageCount }, (_, index) => index);
  } catch (failure) {
    rangeError = (failure as Error).message;
  }
  const startNumber = Number(start);
  const validStart = Number.isInteger(startNumber) && startNumber > 0 && startNumber <= 999999;
  const stamp: PdfStamp | null = indices.length > 0 && validStart
    ? { kind: "page-numbers", indices, start: startNumber, placement }
    : null;

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Page number settings</h2>
        <DownloadButton label="Download numbered PDF" handoff="pdf" disabled={!stamp || locked} onClick={(next) => {
          if (!stamp) return;
          void editor.downloadGenerated("numbered.pdf", async () => {
            const bytes = await exportStamp({ file: source.file, stamp });
            return new Blob([bytes], { type: "application/pdf" });
          }, next);
        }} />
      </div>
      <div className="editor-toolbar">
        <label className="inline-field">
          Placement
          <NativeSelect value={placement} disabled={locked}
            onChange={(event) => edit({ ...settings, placement: event.target.value as NumberPlacement })}>
            <option value="bottom-center">Bottom center</option>
            <option value="bottom-right">Bottom right</option>
            <option value="top-right">Top right</option>
          </NativeSelect>
        </label>
        <label className="inline-field">
          Start at
          <Input className="w-24" type="number" min={1} max={999999} step={1} value={start}
            disabled={locked} aria-invalid={!validStart} aria-describedby={!validStart ? "start-number-error" : undefined}
            onChange={(event) => edit({ ...settings, start: event.target.value }, "start")} />
        </label>
        <HistoryControls history={history} disabled={locked} />
      </div>
      {!validStart && <p className="field-error" id="start-number-error">Enter a whole number from 1 to 999,999.</p>}
      <div className="extract-field">
        <label htmlFor="number-page-ranges">Page ranges</label>
        <Input id="number-page-ranges" value={text} placeholder="All pages" disabled={locked}
          aria-invalid={Boolean(rangeError)} aria-describedby="number-range-info"
          onChange={(event) => edit({ ...settings, text: event.target.value }, "ranges")} />
        <p id="number-range-info" className={rangeError ? "field-error" : "panel-note"}>
          {rangeError || "Leave blank for every page. Numbering starts on the first selected page and skips unselected pages."}
        </p>
      </div>
      <StampPreview key={JSON.stringify(stamp)} file={source.file} stamp={stamp} page={indices[0] ?? 0} disabled={locked} />
    </>
  );
}
