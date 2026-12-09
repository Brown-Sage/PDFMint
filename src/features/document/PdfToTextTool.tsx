import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadFile } from "../../app/download";
import { parseSelection } from "../../pdf/page-ranges";
import type { DocumentToolProps } from "./EditOutput";

export function PdfToTextTool({ source, editor }: DocumentToolProps) {
  const [ranges, setRanges] = useState("");
  const [result, setResult] = useState<{ text: string; empty: number }>();
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);

  let indices: number[] = [];
  let error = "";
  try {
    indices = ranges.trim() ? parseSelection(ranges, source.pageCount)
      : Array.from({ length: source.pageCount }, (_, index) => index);
  } catch (failure) {
    error = (failure as Error).message;
  }

  async function extract() {
    if (task.current || !indices.length) return;
    const controller = new AbortController();
    task.current = controller;
    setResult(undefined);
    setMessage("");
    let empty = 0;
    const pages = [];
    try {
      for (const [position, index] of indices.entries()) {
        controller.signal.throwIfAborted();
        setProgress(`Reading page ${position + 1} of ${indices.length}…`);
        const page = await source.pdf.getPage(index + 1);
        const content = await page.getTextContent();
        controller.signal.throwIfAborted();
        const text = content.items.flatMap((item) => "str" in item ? [item.str + (item.hasEOL ? "\n" : "")] : []).join("").trim();
        if (text) pages.push(text);
        else empty += 1;
      }
      setResult({ text: pages.join("\n\n"), empty });
    } catch {
      if (!controller.signal.aborted) setMessage("Could not extract text from this PDF.");
    } finally {
      task.current = null;
      setProgress("");
    }
  }

  return (
    <>
      <div className="panel-title"><h2>Extract selectable text</h2></div>
      <div className="document-toolbar">
        <label className="inline-field">Page ranges
          <Input className="w-40" placeholder="All pages" value={ranges} aria-invalid={Boolean(error)} disabled={Boolean(progress)}
            onChange={(event) => { setRanges(event.target.value); setResult(undefined); setMessage(""); }} />
        </label>
        <Button type="button" disabled={Boolean(progress) || Boolean(editor.job) || !indices.length} onClick={() => void extract()}>Extract text</Button>
        {progress && <Button variant="outline" type="button" onClick={() => task.current?.abort()}>Cancel</Button>}
      </div>
      {error && <p className="field-error">{error}</p>}
      <p className="panel-note">Leave the range blank for all pages. Scanned pages without a text layer won’t produce text.</p>
      {(progress || message || result?.empty) && <p className="job-status" role="status">
        {progress || message || `${result!.empty} selected ${result!.empty === 1 ? "page had" : "pages had"} no selectable text.`}
      </p>}
      {result?.text && (
        <>
          <div className="document-toolbar">
            <Button type="button" variant="outline" onClick={() => {
              void navigator.clipboard?.writeText(result.text).then(() => setMessage("Text copied."), () => setMessage("Select and copy the text from the preview."));
              if (!navigator.clipboard) setMessage("Select and copy the text from the preview.");
            }}>Copy text</Button>
            <Button type="button" onClick={() => downloadFile(new Blob([result.text], { type: "text/plain;charset=utf-8" }),
              `${source.file.name.replace(/\.pdf$/i, "")}.txt`)}>Download text</Button>
          </div>
          <textarea className="document-textarea extracted-text" aria-label="Extracted text" value={result.text} readOnly rows={12} />
        </>
      )}
    </>
  );
}
