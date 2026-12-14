import { Plus, X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Tool } from "../../app/tools";
import { createPagePlan, planPage } from "../../pdf/page-plan";
import { parseRange, rangeIndices } from "../../pdf/page-ranges";
import { DownloadButton } from "../workspace/DownloadButton";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { PageGrid } from "../workspace/PageGrid";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";

interface SplitToolProps {
  editor: PdfWorkspace;
  source: PreviewSource;
}

export function SplitTool({ editor, source }: SplitToolProps) {
  const [ranges, setRanges, history] = useEditHistory([{ id: 1, text: "" }]);
  const lastId = useRef(1);
  const locked = editor.job !== null;
  const validated = ranges.map(({ text }) => {
    if (!text.trim()) return { range: null, error: "" };
    try {
      return { range: parseRange(text, source.pageCount), error: "" };
    } catch (error) {
      return { range: null, error: (error as Error).message };
    }
  });
  const zip = ranges.length > 1;
  const canDownload = !locked && validated.every(({ range }) => range !== null);

  function download(next?: Tool) {
    const outputs = validated.flatMap(({ range }, index) => {
      if (!range) return [];
      const prefix = zip ? `${String(index + 1).padStart(2, "0")}-` : "";
      return [{
        name: `${prefix}pages-${range.start}${range.start === range.end ? "" : `-${range.end}`}.pdf`,
        pages: rangeIndices(range).map((pageIndex) => planPage(source.id, pageIndex)),
      }];
    });
    if (outputs.length === ranges.length) {
      void editor.download(outputs, zip ? "split-pdfs.zip" : outputs[0].name, next);
    }
  }

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Output files</h2>
        <DownloadButton
          label={zip ? `Download ${ranges.length} PDFs as ZIP` : "Download PDF"}
          disabled={!canDownload}
          handoff={zip ? undefined : "pdf"}
          onClick={download}
        />
      </div>
      <p className="panel-note">Each range creates a separate PDF. For example, enter <strong>2-5</strong> for pages 2 through 5.</p>
      <ol className="range-list">
        {ranges.map(({ id, text }, index) => {
          const { range, error } = validated[index];
          return (
            <li className="range-row" key={id}>
              <label htmlFor={`split-range-${id}`}>Page range {index + 1}</label>
              <Input
                id={`split-range-${id}`}
                value={text}
                placeholder="e.g. 1-3"
                disabled={locked}
                aria-invalid={Boolean(error)}
                aria-describedby={`split-range-info-${id}`}
                onChange={(event) => {
                  const value = event.target.value;
                  setRanges((current) => current.map((item) => item.id === id ? { id, text: value } : item), String(id));
                }}
              />
              <Button variant="ghost" size="icon" type="button" disabled={locked || ranges.length === 1}
                aria-label={`Remove page range ${index + 1}`}
                onClick={() => setRanges((current) => current.filter((item) => item.id !== id))}>
                <X size={17} aria-hidden="true" />
              </Button>
              <span id={`split-range-info-${id}`} className={error ? "field-error" : "range-info"}>
                {error || (range ? `${range.end - range.start + 1} ${range.end === range.start ? "page" : "pages"}` : "")}
              </span>
            </li>
          );
        })}
      </ol>
      <Button variant="outline" type="button" disabled={locked} onClick={() => {
        const id = ++lastId.current;
        setRanges((current) => [...current, { id, text: "" }]);
      }}>
        <Plus size={16} aria-hidden="true" /> Add range
      </Button>
      <HistoryControls history={history} disabled={locked} />
      <h3 className="preview-title">Source pages</h3>
      <PageGrid pages={createPagePlan([source])} sources={[source]} />
    </>
  );
}
