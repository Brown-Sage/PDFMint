import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OcrEncryptedError, runOcr, type OcrProgress } from "../../pdf/ocr.service";
import { parseSelection } from "../../pdf/page-ranges";
import { DownloadButton } from "../workspace/DownloadButton";
import type { DocumentToolProps } from "./EditOutput";

function progressLabel(progress: OcrProgress) {
  if (progress.stage === "starting") return "Loading the English OCR engine…";
  if (progress.stage === "building") return "Building searchable PDF…";
  const action = progress.stage === "checking" ? "Checking" : "Recognizing";
  return `${action} page ${progress.page} (${progress.position} of ${progress.total} selected)…`;
}

export function OcrTool({ source, editor }: DocumentToolProps) {
  const [ranges, setRanges] = useState("");
  const [progress, setProgress] = useState<OcrProgress>();
  const [result, setResult] = useState<Awaited<ReturnType<typeof runOcr>>>();
  const [failure, setFailure] = useState<Error>();
  const [canceled, setCanceled] = useState(false);
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => {
    const active = task.current;
    task.current = null;
    active?.abort();
  }, []);

  let indices: number[] = [];
  let invalid = "";
  try {
    indices = ranges.trim() ? parseSelection(ranges, source.pageCount)
      : Array.from({ length: source.pageCount }, (_, index) => index);
  } catch (error) {
    invalid = (error as Error).message;
  }

  async function recognize() {
    if (task.current || editor.job || indices.length === 0) return;
    const controller = new AbortController();
    task.current = controller;
    setProgress({ stage: "checking", page: indices[0] + 1, position: 1, total: indices.length });
    setResult(undefined);
    setFailure(undefined);
    setCanceled(false);
    try {
      const output = await runOcr(source.pdf, source.file, indices, controller.signal, (next) => {
        if (!controller.signal.aborted) setProgress(next);
      });
      controller.signal.throwIfAborted();
      setResult(output);
    } catch (error) {
      if (task.current !== controller) return;
      if (controller.signal.aborted) setCanceled(true);
      else setFailure(error instanceof Error ? error : new Error("OCR could not finish. Try again."));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setProgress(undefined);
      }
    }
  }

  const output = result?.output;
  const fileName = `${source.file.name.replace(/\.pdf$/i, "")}-searchable.pdf`;
  return (
    <>
      <div className="panel-title"><h2>Make scanned pages searchable</h2></div>
      <p className="panel-note" id="ocr-help">
        OCR recognizes printed English on your device. Leave the range blank for all pages. Pages with selectable text are skipped.
      </p>
      <div className="document-toolbar">
        <label className="inline-field">Page ranges
          <Input className="w-40" placeholder="All pages" value={ranges} disabled={Boolean(progress) || editor.job !== null}
            aria-invalid={Boolean(invalid)} aria-describedby={invalid ? "ocr-help ocr-range-error" : "ocr-help"}
            onChange={(event) => {
              setRanges(event.target.value);
              setResult(undefined);
              setFailure(undefined);
              setCanceled(false);
            }} />
        </label>
        <Button type="button" variant={output ? "outline" : "default"} disabled={Boolean(progress) || editor.job !== null || !indices.length}
          onClick={() => void recognize()}>Run OCR</Button>
        {progress && <Button type="button" variant="outline" onClick={() => task.current?.abort()}>Cancel OCR</Button>}
      </div>
      {invalid && <p className="field-error" id="ocr-range-error">{invalid}</p>}
      <p className="job-status" role="status" data-complete={Boolean(result)}>
        {progress ? progressLabel(progress) : canceled ? "OCR canceled. Your original is unchanged."
          : result && `${result.added} made searchable · ${result.skipped} already had text · ${result.noText} with no text found`}
      </p>
      {progress?.stage === "recognizing" && progress.fraction !== undefined && (
        <progress className="tool-progress" aria-label="Recognition progress" value={progress.fraction} max={1} />
      )}
      {failure && <div className="error-panel" role="alert">
        <p>{failure.message}</p>
        {failure instanceof OcrEncryptedError && (
          <Button type="button" variant="outline" onClick={() => editor.unlock(source.file)}>Unlock PDF</Button>
        )}
      </div>}
      {result && !output && <p className="panel-note">No new searchable text was added. Keep your original.</p>}
      {output && <DownloadButton label="Download searchable PDF" handoff="pdf" disabled={editor.job !== null}
        onClick={(next) => void editor.downloadGenerated(fileName, async () => output, next)} />}
    </>
  );
}
