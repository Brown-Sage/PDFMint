import { Input } from "@/components/ui/input";
import { createPagePlan, planPage } from "../../pdf/page-plan";
import { formatSelection, parseSelection } from "../../pdf/page-ranges";
import { DownloadButton, pageCountLabel } from "../workspace/DownloadButton";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { PageGrid } from "../workspace/PageGrid";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";

interface ExtractToolProps {
  editor: PdfWorkspace;
  source: PreviewSource;
}

export function ExtractTool({ editor, source }: ExtractToolProps) {
  const [text, setText, history] = useEditHistory("");
  const pages = createPagePlan([source]);
  let indices: number[] = [];
  let error = "";
  try {
    indices = parseSelection(text, source.pageCount);
  } catch (failure) {
    error = (failure as Error).message;
  }
  const selected = new Set(indices.map((index) => pages[index].id));
  const locked = editor.job !== null;

  function togglePage(id: string) {
    const index = pages.findIndex((page) => page.id === id);
    const next = indices.includes(index) ? indices.filter((item) => item !== index) : [...indices, index];
    next.sort((left, right) => left - right);
    setText(formatSelection(next));
  }

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Pages to extract</h2>
        <DownloadButton
          label={`Download PDF · ${pageCountLabel(indices.length)}`}
          disabled={locked || indices.length === 0}
          handoff="pdf"
          onClick={(next) => void editor.download([{
            name: "extracted-pages.pdf",
            pages: indices.map((index) => planPage(source.id, index)),
          }], "extracted-pages.pdf", next)}
        />
      </div>
      <div className="extract-field">
        <label htmlFor="extract-ranges">Page ranges</label>
        <Input
          id="extract-ranges"
          value={text}
          placeholder="e.g. 1, 3-5"
          disabled={locked}
          aria-invalid={Boolean(error)}
          aria-describedby="extract-range-info"
          onChange={(event) => setText(event.target.value, "ranges")}
        />
        <p id="extract-range-info" className={error ? "field-error" : "panel-note"}>
          {error || "Select thumbnails or enter ranges separated by commas. Pages export in source order."}
        </p>
      </div>
      <HistoryControls history={history} disabled={locked} />
      <PageGrid pages={pages} sources={[source]} selected={selected} disabled={locked} onToggle={togglePage} />
    </>
  );
}
