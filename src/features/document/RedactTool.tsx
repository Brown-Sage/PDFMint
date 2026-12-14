import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rectangle, type PageRect } from "../../pdf/page-geometry";
import { openPdf } from "../../pdf/preview.service";
import { findSensitiveInfo, type RedactionSuggestion } from "../../pdf/redaction-detection";
import { exportRedactedPdf, redactionViewport } from "../../pdf/redaction.service";
import { DownloadButton } from "../workspace/DownloadButton";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { DrawingSurface, rectStyle } from "./DrawingSurface";
import type { DocumentToolProps } from "./EditOutput";
import { PagePicker, PagePreview } from "./PagePreview";

type Mark = RedactionSuggestion & { id: number; pending: boolean };

export function RedactTool({ source, editor }: DocumentToolProps) {
  const [page, setPage] = useState(0);
  const [readyPage, setReadyPage] = useState(-1);
  const [{ marks, scanDone }, edit, history] = useEditHistory({ marks: [] as Mark[], scanDone: false });
  const [focused, setFocused] = useState<number>();
  const [operation, setOperation] = useState<"scan" | "export">("scan");
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [coordinateError, setCoordinateError] = useState("");
  const [output, setOutput] = useState<Blob>();
  const active = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const preview = useRef<HTMLDivElement>(null);
  const pendingCount = marks.filter((mark) => mark.pending).length;
  const markedCount = marks.length - pendingCount;
  const busy = Boolean(progress) || editor.job !== null;
  const canApply = !busy && markedCount > 0 && pendingCount === 0 && !output;

  useEffect(() => () => {
    const controller = active.current;
    active.current = null;
    controller?.abort();
  }, []);

  function changePage(next: number) {
    if (next !== page) {
      setReadyPage(-1);
      setPage(next);
      setCoordinateError("");
    }
    setFocused(undefined);
  }

  function invalidateOutput() {
    setOutput(undefined);
    setNotice("");
    setError("");
    setFocused(undefined);
  }

  function updateMarks(update: (current: Mark[]) => Mark[]) {
    edit({ marks: update(marks), scanDone });
    invalidateOutput();
  }

  function addArea(area: PageRect) {
    const mark = { id: nextId.current++, label: "Manual area", page, areas: [area], pending: false };
    updateMarks((current) => [...current, mark]);
  }

  function addByCoordinates(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const [left, top, width, height] = ["Left", "Top", "Width", "Height"].map((side) => Number(data.get(side)));
    if (left + width > 100 || top + height > 100) {
      setCoordinateError("Left plus width and top plus height cannot exceed 100%.");
      return;
    }
    addArea(rectangle({ x: left / 100, y: top / 100 }, { x: (left + width) / 100, y: (top + height) / 100 }));
    setCoordinateError("");
    form.reset();
  }

  function viewMark(mark: Mark) {
    changePage(mark.page);
    setFocused(mark.id);
    preview.current?.scrollIntoView({ block: "start" });
  }

  async function run(kind: "scan" | "export") {
    if (active.current || busy || (kind === "export" && !canApply)) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setOperation(kind);
    setError("");
    setNotice("");
    setProgress(kind === "scan" ? "Checking for sensitive information…" : "Building redacted copy…");
    try {
      if (kind === "scan") {
        const found = await findSensitiveInfo(source.pdf, signal, (pageNumber, usingOcr) => {
          setProgress(`${usingOcr ? "Reading scanned" : "Checking"} page ${pageNumber} of ${source.pageCount}…`);
        });
        signal.throwIfAborted();
        const suggestions = found.map((mark) => ({ ...mark, id: nextId.current++, pending: true }));
        edit({ marks: [...marks, ...suggestions], scanDone: true });
        if (suggestions.length) setOutput(undefined);
        setNotice(suggestions.length ? `${suggestions.length} ${suggestions.length === 1 ? "suggestion" : "suggestions"} to review.`
          : "No suggestions found. Check every page yourself before sharing.");
      } else {
        // The regular preview tolerates broken source objects; never do that for a redacted copy.
        const strictPdf = await openPdf(source.file, signal, { stopAtErrors: true });
        let result: Blob;
        try {
          result = await exportRedactedPdf(strictPdf, marks, signal, (pageNumber) => {
            setProgress(`Building redacted copy: page ${pageNumber} of ${source.pageCount}…`);
          });
        } finally {
          await strictPdf.loadingTask.destroy();
        }
        signal.throwIfAborted();
        setOutput(result);
        setNotice("Redacted copy ready. The original is unchanged.");
      }
    } catch (failure) {
      if (active.current !== controller) return;
      if (signal.aborted) setNotice(kind === "scan" ? "Scan canceled." : "Export canceled. No copy was created.");
      else setError(failure instanceof Error ? failure.message : "Could not finish redaction. Try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setProgress("");
      }
    }
  }

  return (
    <div className="redaction-tool">
      <div className="panel-title panel-heading">
        <h2>Mark areas to redact</h2>
        <Badge variant="secondary">{markedCount} marked</Badge>
      </div>
      <p className="panel-note">Draw a box over anything you want to remove. Black boxes are marked for removal. Check that each dashed suggestion covers the whole item before approving it.</p>
      <div className="document-toolbar">
        <Button type="button" variant="outline" disabled={busy || scanDone} onClick={() => void run("scan")}>Find sensitive info</Button>
        <HistoryControls history={history} disabled={busy} onStep={invalidateOutput} />
        {progress && operation === "scan" && <Button type="button" variant="outline" onClick={() => active.current?.abort()}>Cancel scan</Button>}
        <p className="panel-note redaction-scan-note">
          Checks for emails, phone numbers, cards, Aadhaar and PAN, using English OCR on image-only pages. It can miss sensitive content.
        </p>
      </div>
      <p className="job-status" role="status">{operation === "scan" && (progress || notice)}</p>
      {error && operation === "scan" && <p className="error-panel" role="alert">{error}</p>}
      <div className="redaction-page-preview" ref={preview}>
        {source.pageCount > 1 && <PagePicker page={page} count={source.pageCount} onPage={changePage} disabled={busy} />}
        <PagePreview pdf={source.pdf} page={page} viewportFor={redactionViewport} onReady={setReadyPage}>
          <DrawingSurface label={`Draw a redaction area on page ${page + 1}`} disabled={busy} mode="rectangle" onDraw={(points) => {
            const area = rectangle(points[0], points.at(-1)!);
            if (area.width >= 0.002 && area.height >= 0.002) addArea(area);
          }}>
            {(draft) => <>
              {marks.map((mark) => mark.page === page && mark.areas.map((area, index) => (
                <span key={`${mark.id}-${index}`} className="redaction-mask" aria-hidden="true" data-pending={mark.pending}
                  data-focused={mark.id === focused} style={rectStyle(area)} />
              )))}
              {draft.length > 1 && <span className="redaction-mask" aria-hidden="true" style={rectStyle(rectangle(draft[0], draft[1]))} />}
            </>}
          </DrawingSurface>
        </PagePreview>
      </div>
      <details className="redaction-coordinates">
        <summary>Enter an area by coordinates</summary>
        <form className="document-toolbar" onSubmit={addByCoordinates}>
          {["Left", "Top", "Width", "Height"].map((side, index) => (
            <label className="inline-field" key={side}>{side} %
              <Input name={side} type="number" required min={index < 2 ? 0 : 0.1} max={100} step="any" disabled={busy || readyPage !== page} />
            </label>
          ))}
          <Button type="submit" variant="outline" disabled={busy || readyPage !== page}>Mark area</Button>
        </form>
        {coordinateError && <p className="field-error" role="alert">{coordinateError}</p>}
      </details>
      <section className="redaction-review" aria-labelledby="redaction-review-title">
        <div className="panel-title panel-heading">
          <h3 id="redaction-review-title">Review marks</h3>
          {pendingCount > 0 && <Badge variant="outline">{pendingCount} pending</Badge>}
        </div>
        {marks.length === 0 ? <p className="panel-note">No areas marked yet.</p> : (
          <ol className="redaction-list">
            {marks.map((mark) => (
              <li key={mark.id}>
                <Button type="button" variant="ghost" className="redaction-mark-link" disabled={busy}
                  aria-label={`Show ${mark.label} ${mark.id} on page ${mark.page + 1}`} onClick={() => viewMark(mark)}>
                  {mark.label} · Page {mark.page + 1}
                </Button>
                <div className="redaction-review-actions">
                  {mark.pending && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
                    updateMarks((current) => current.map((entry) => entry.id === mark.id ? { ...entry, pending: false } : entry));
                  }}>Approve</Button>}
                  <Button type="button" size="sm" variant="ghost" disabled={busy}
                    onClick={() => updateMarks((current) => current.filter(({ id }) => id !== mark.id))}>
                    {mark.pending ? "Reject" : "Remove mark"}
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="redaction-export" aria-labelledby="redaction-export-title">
        <div className="panel-title"><h3 id="redaction-export-title">Redacted copy</h3></div>
        <p className="panel-note">Check every page before applying. The new copy is image-only: it has no selectable text, live forms, links, attachments, or original metadata.</p>
        {pendingCount > 0 && <p className="panel-note">Approve or reject every suggestion before applying redactions.</p>}
        <div className="document-toolbar">
          {output ? (
            <DownloadButton label="Download redacted PDF" handoff="pdf" disabled={busy} onClick={(next) => {
              const name = `${source.file.name.replace(/\.pdf$/i, "")}-redacted.pdf`;
              void editor.downloadGenerated(name, async () => output, next);
            }} />
          ) : <Button type="button" disabled={!canApply} onClick={() => void run("export")}>Apply redactions</Button>}
          {progress && operation === "export" && <Button type="button" variant="outline" onClick={() => active.current?.abort()}>Cancel export</Button>}
        </div>
        <p className="job-status" role="status">{operation === "export" && (progress || notice)}</p>
        {error && operation === "export" && <p className="error-panel" role="alert">{error}</p>}
      </section>
    </div>
  );
}
