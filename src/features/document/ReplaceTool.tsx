import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pagePath } from "../../app/tools";
import { openPdf } from "../../pdf/preview.service";
import type { ReplaceRequest, ReplaceResponse, TextRun } from "../../pdf/replace.worker";
import { DownloadButton } from "../workspace/DownloadButton";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { rectStyle } from "./DrawingSurface";
import type { DocumentToolProps } from "./EditOutput";
import { PagePicker, PagePreview } from "./PagePreview";

interface Match { id: number; start: number; end: number }

function findMatches(runs: TextRun[], changes: Map<number, string>, query: string, matchCase: boolean) {
  const matches: Match[] = [];
  if (!query.trim()) return matches;
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase ? "gu" : "giu");
  for (const [id, run] of runs.entries()) {
    const text = changes.get(id) ?? run.text;
    for (const match of text.matchAll(pattern)) {
      matches.push({ id, start: match.index, end: match.index + match[0].length });
    }
  }
  return matches;
}

export function ReplaceTool({ source, editor }: DocumentToolProps) {
  const worker = useRef<Worker | null>(null);
  const [runs, setRuns] = useState<TextRun[]>([]);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [page, setPage] = useState(0);
  const [changes, edit, history] = useEditHistory(new Map<number, string>());
  const [progress, setProgress] = useState("Reading PDF text…");
  const [error, setError] = useState("");
  const [copy, setCopy] = useState<{ output: Blob; pdf: PDFDocumentProxy }>();
  const busy = editor.job !== null || !!progress;

  useEffect(() => {
    const engine = new Worker(new URL("../../pdf/replace.worker.ts", import.meta.url), { type: "module" });
    worker.current = engine;
    const controller = new AbortController();
    function fail(message: string) {
      setError(message);
      setProgress("");
    }
    engine.onerror = () => fail("Could not start the local text editor. Reopen the tool and try again.");
    engine.onmessage = async ({ data }: MessageEvent<ReplaceResponse>) => {
      if (data.kind === "error") return fail(data.message);
      if (data.kind === "index") setRuns(data.runs);
      else {
        try {
          const pdf = await openPdf(data.output, controller.signal, { stopAtErrors: true });
          setCopy({ pdf, output: data.output });
        } catch {
          if (!controller.signal.aborted) fail("Could not preview the edited copy. Undo and try again.");
          return;
        }
      }
      setProgress("");
    };
    engine.postMessage({ kind: "index", file: source.file } satisfies ReplaceRequest);
    return () => {
      controller.abort();
      engine.terminate();
    };
  }, [source.file]);

  useEffect(() => () => { void copy?.pdf.loadingTask.destroy(); }, [copy]);

  useEffect(() => {
    setCopy(undefined);
    setError("");
    if (!changes.size) return;
    setProgress("Building preview…");
    worker.current!.postMessage({ kind: "build", changes: [...changes] } satisfies ReplaceRequest);
  }, [changes]);

  const matches = useMemo(() => findMatches(runs, changes, query, matchCase), [runs, changes, query, matchCase]);
  const current = Math.min(cursor, matches.length - 1);
  const match = matches[current];
  const run = match && runs[match.id];
  const text = match ? changes.get(match.id) ?? run.text : "";
  const previewPage = run?.page ?? page;

  function replace(all: boolean) {
    if (!match) return;
    const next = new Map(changes);
    // Build each block once, even if it has many occurrences. The replacement
    // is literal: dollar signs and backslashes have no special meaning.
    let i = all ? 0 : current;
    const limit = all ? matches.length : current + 1;
    while (i < limit) {
      const { id } = matches[i];
      const original = changes.get(id) ?? runs[id].text;
      let value = "";
      let offset = 0;
      while (i < limit && matches[i].id === id) {
        const { start, end } = matches[i++];
        value += original.slice(offset, start) + replacement;
        offset = end;
      }
      value += original.slice(offset);
      if (value === runs[id].text) next.delete(id);
      else next.set(id, value);
    }
    setPage(previewPage);
    setCursor(all ? 0 : current);
    edit(next);
  }

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Find and replace</h2>
        <DownloadButton label="Download edited PDF" handoff="pdf" disabled={busy || !copy}
          onClick={(next) => { if (copy) void editor.downloadGenerated("edited.pdf", async () => copy.output, next); }} />
      </div>
      <p className="panel-note">Search within visible text blocks. Scans and hidden OCR text aren’t edited. Longer text is fitted to the original width. For sensitive information, use <a href={`./${pagePath("redact")}`}>Redact PDF</a>.</p>
      <div className="replace-fields">
        <label>Find text
          <Input type="search" value={query} disabled={busy} placeholder="Search this PDF" maxLength={500}
            onChange={(event) => { setQuery(event.target.value); setCursor(0); }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matches.length && !event.nativeEvent.isComposing) {
                setCursor((current + (event.shiftKey ? -1 : 1) + matches.length) % matches.length);
              }
            }} />
        </label>
        <label>Replace with
          <Input value={replacement} disabled={busy} maxLength={500} placeholder="Leave blank to delete"
            onChange={(event) => setReplacement(event.target.value)} />
        </label>
      </div>
      <div className="document-toolbar">
        <label className="inline-field"><input type="checkbox" checked={matchCase} disabled={busy}
          onChange={(event) => { setMatchCase(event.target.checked); setCursor(0); }} /> Match case</label>
        <Button type="button" variant="outline" disabled={busy || !match || !!error || text.slice(match.start, match.end) === replacement}
          onClick={() => replace(false)}>Replace</Button>
        <Button type="button" variant="outline" disabled={busy || !match || !!error || matches.every(({ id, start, end }) =>
          (changes.get(id) ?? runs[id].text).slice(start, end) === replacement)} onClick={() => replace(true)}>Replace all</Button>
        <HistoryControls history={history} disabled={busy} />
      </div>
      {error && <p className="error-panel" role="alert">{error}</p>}
      <div className="document-toolbar">
        {match && <>
          <Button type="button" size="sm" variant="outline" disabled={busy || matches.length < 2}
            onClick={() => setCursor((current + matches.length - 1) % matches.length)}>Previous match</Button>
          <Button type="button" size="sm" variant="outline" disabled={busy || matches.length < 2}
            onClick={() => setCursor((current + 1) % matches.length)}>Next match</Button>
        </>}
        <p className="panel-note" role="status">{progress || (!runs.length && !error ? "No editable text found. Scanned images cannot be replaced."
          : match ? `${current + 1} of ${matches.length} · Page ${previewPage + 1}` : query.trim() ? "No matches found." : "")}</p>
      </div>
      {match && <p className="replace-context">{text.slice(Math.max(0, match.start - 65), match.start)}<mark>{text.slice(match.start, match.end)}</mark>{text.slice(match.end, match.end + 65)}</p>}
      {copy && <p className="panel-note">Edited copy ready. Check the layout before downloading. The original is unchanged.</p>}
      {!match && source.pageCount > 1 && <PagePicker page={page} count={source.pageCount} onPage={setPage} disabled={busy} />}
      {!error && !progress && <PagePreview key={copy ? "copy" : "source"} pdf={copy?.pdf ?? source.pdf} page={previewPage}>
        {run && <span className="replace-match" aria-hidden="true" style={rectStyle(run.area)} />}
      </PagePreview>}
    </>
  );
}
