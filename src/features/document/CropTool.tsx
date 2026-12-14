import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { rectangle } from "../../pdf/page-geometry";
import { parseSelection } from "../../pdf/page-ranges";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { DrawingSurface, rectStyle } from "./DrawingSurface";
import { EditOutput, type DocumentToolProps } from "./EditOutput";
import { PagePicker, PagePreview } from "./PagePreview";

const sides = ["Top", "Right", "Bottom", "Left"] as const;
const resetMargins = ["0", "0", "0", "0"];

export function CropTool({ source, editor }: DocumentToolProps) {
  const [page, setPage] = useState(0);
  const [settings, edit, history] = useEditHistory({ scope: "page", ranges: "", margins: resetMargins });
  const { scope, ranges, margins } = settings;
  const setMargins = (margins: string[], key?: string) => edit({ ...settings, margins }, key);
  const [top, right, bottom, left] = margins.map(Number);
  const area = { x: left / 100, y: top / 100, width: (100 - right - left) / 100, height: (100 - top - bottom) / 100 };
  const validArea = margins.every((margin) => margin.trim() && Number.isFinite(Number(margin)) && Number(margin) >= 0)
    && area.width >= 0.01 && area.height >= 0.01;
  const changed = margins.some((margin) => Number(margin) > 0);
  const disabled = editor.job !== null;
  let error = "";
  let indices: number[] = [];
  try {
    indices = scope === "all" ? Array.from({ length: source.pageCount }, (_, index) => index)
      : scope === "ranges" ? parseSelection(ranges, source.pageCount) : [page];
  } catch (failure) {
    error = (failure as Error).message;
  }

  return (
    <>
      <EditOutput title="Crop settings" label="Download cropped PDF" name="cropped.pdf" source={source} editor={editor}
        edit={validArea && changed && indices.length ? { kind: "crop", area, indices } : null} />
      <p className="panel-note">Drag to select the area to keep, or enter margins as percentages of the visible page. Cropping hides the margins; it does not remove their contents.</p>
      <div className="document-toolbar">
        <label className="inline-field">Apply to
          <NativeSelect value={scope} disabled={disabled} onChange={(event) => edit({ ...settings, scope: event.target.value })}>
            <option value="page">Current page</option>
            <option value="all">All pages</option>
            <option value="ranges">Page ranges</option>
          </NativeSelect>
        </label>
        {scope === "ranges" && <Input className="w-40" aria-label="Crop page ranges" placeholder="e.g. 1, 3-5"
          disabled={disabled} aria-invalid={Boolean(error)} value={ranges} onChange={(event) => edit({ ...settings, ranges: event.target.value }, "ranges")} />}
      </div>
      {error && <p className="field-error">{error}</p>}
      <div className="document-toolbar">
        {sides.map((side, index) => (
          <label className="inline-field" key={side}>{side} %
            <Input className="w-20" type="number" min={0} max={99} step="any" value={margins[index]} disabled={disabled}
              onChange={(event) => setMargins(margins.map((margin, position) => position === index ? event.target.value : margin), side)} />
          </label>
        ))}
        <Button variant="outline" type="button" disabled={disabled || margins === resetMargins} onClick={() => setMargins(resetMargins)}>Reset margins</Button>
        <HistoryControls history={history} disabled={disabled} />
      </div>
      {!validArea && <p className="field-error">Use nonnegative margins and leave at least 1% of the width and height.</p>}
      <PagePicker page={page} count={source.pageCount} onPage={setPage} disabled={disabled} />
      <PagePreview pdf={source.pdf} page={page}>
        <DrawingSurface label="Drag to select the area to keep" disabled={disabled} mode="rectangle" onDraw={(points) => {
          const selected = rectangle(points[0], points.at(-1)!);
          if (selected.width < 0.012 || selected.height < 0.012) return;
          setMargins([selected.y, 1 - selected.x - selected.width, 1 - selected.y - selected.height, selected.x]
            .map((margin) => String(Math.max(0, Math.round(margin * 1000) / 10))));
        }}>
          {(draft) => {
            const selection = draft.length > 1 ? rectangle(draft[0], draft.at(-1)!) : validArea && changed ? area : null;
            return selection && <span className="crop-outline" style={rectStyle(selection)} aria-hidden="true" />;
          }}
        </DrawingSurface>
      </PagePreview>
    </>
  );
}
