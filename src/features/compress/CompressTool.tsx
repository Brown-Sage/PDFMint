import { FileText, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CompressionProgress } from "../../pdf/compress.service";
import type { CompressionLevel } from "../../pdf/image-compression.worker";
import type { PdfHandoff } from "../workspace/DownloadButton";
import { PdfDropZone } from "../workspace/PdfDropZone";
import { ToolFrame } from "../workspace/ToolFrame";
import { CompressionResults, fileSize } from "./CompressionResults";
import { usePdfCompression } from "./usePdfCompression";

const levels = [
  { id: "extreme", title: "Extreme compression", description: "Smallest file size. Images may look softer." },
  { id: "recommended", title: "Recommended compression", description: "Balances smaller files with good image quality." },
  { id: "less", title: "Less compression", description: "Keeps more image detail, with smaller savings." },
] as const;

function progressLabel(progress: CompressionProgress | null) {
  switch (progress?.kind) {
    case "lossless": return `Optimizing PDF structure… ${progress.percent}%`;
    case "images": return `Optimizing image ${progress.image} of ${progress.total}…`;
    default: return "Reading PDF…";
  }
}

export function CompressTool({ onHandoff, initialFile }: { onHandoff: PdfHandoff; initialFile?: File }) {
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nextId = useRef(1);
  const [files, setFiles] = useState(() => initialFile ? [{ id: 0, file: initialFile }] : []);
  const [level, setLevel] = useState<CompressionLevel>("recommended");
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const { state, run, reset, cancel } = usePdfCompression();
  const hasFiles = files.length > 0;
  const showingResults = state.status === "complete";
  const running = state.status === "running";
  const choose = () => input.current?.click();

  useEffect(() => {
    if (hasFiles) heading.current?.focus();
  }, [hasFiles, showingResults]);

  function selectFiles(picked: File[]) {
    if (running || !picked.length) return;
    const accepted: typeof files = [];
    const errors: string[] = [];
    for (const file of picked) {
      if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
        errors.push(`${file.name}: Choose a PDF file.`);
      } else if (!file.size) {
        errors.push(`${file.name}: This file is empty.`);
      } else {
        accepted.push({ id: nextId.current++, file });
      }
    }
    setFileErrors(errors);
    if (accepted.length) {
      reset();
      setFiles((current) => [...current, ...accepted]);
    }
  }

  return (
    <ToolFrame tool="compress">
      <input ref={input} type="file" hidden multiple accept="application/pdf,.pdf" aria-label="Select PDFs to compress"
        onChange={(event) => {
          const selected = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          selectFiles(selected);
        }} />
      {fileErrors.length > 0 && <div className="error-panel" role="alert">
        <ul>{fileErrors.map((error, index) => <li key={index}>{error}</li>)}</ul>
      </div>}
      {!hasFiles ? (
        <PdfDropZone disabled={false} onChoose={choose} onDrop={selectFiles} />
      ) : showingResults ? (
        <CompressionResults outcomes={state.outcomes} onHandoff={onHandoff} onRetry={reset} onAdd={choose} heading={heading} />
      ) : (
        <div className="compression-layout compression-settings">
          <section className="workspace-panel" aria-labelledby="compress-files">
            <div className="panel-title panel-heading">
              <h2 id="compress-files" ref={heading} tabIndex={-1}>Selected PDFs ({files.length})</h2>
              <Button type="button" variant="outline" onClick={choose} disabled={running}>
                <Plus size={16} aria-hidden="true" /> Add PDFs
              </Button>
            </div>
            <ul className="compression-files">
              {files.map(({ id, file }) => (
                <li key={id}>
                  <FileText size={20} aria-hidden="true" className="compression-file-icon" />
                  <div><strong>{file.name}</strong><p>{fileSize(file.size)}</p></div>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${file.name}`} disabled={running}
                    onClick={() => {
                      reset();
                      setFiles((current) => current.filter((entry) => entry.id !== id));
                    }}>
                    <X size={16} aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </section>

          <section className="workspace-panel" aria-label="Compression settings">
            <fieldset className="compression-options" disabled={running}>
              <legend>Compression level</legend>
              {levels.map(({ id, title, description }) => (
                <label className="compression-option" key={id} data-selected={level === id}>
                  <input type="radio" name="compression-level" value={id} checked={level === id}
                    aria-labelledby={`compression-${id}`} aria-describedby={`compression-${id}-description`}
                    onChange={() => setLevel(id)} />
                  <span><strong id={`compression-${id}`}>{title}</strong>
                    <span id={`compression-${id}-description`}>{description}</span></span>
                </label>
              ))}
            </fieldset>
            <div className="compression-actions">
              {running ? (
                <>
                  <p className="panel-note" role="status">
                    {files.length > 1 && `File ${state.index + 1} of ${files.length}: `}{progressLabel(state.progress)}
                  </p>
                  <progress className="tool-progress" max={100}
                    value={state.progress?.kind === "lossless" ? state.progress.percent : undefined}
                    aria-label="Compression progress" />
                  <Button type="button" variant="outline" onClick={cancel}>Cancel compression</Button>
                </>
              ) : (
                <>
                  {state.status === "cancelled" && <p className="panel-note" role="status">Compression canceled. Your originals are unchanged.</p>}
                  <Button type="button" size="lg" className="compression-run" onClick={() => {
                    setFileErrors([]);
                    void run(files.map(({ file }) => file), level);
                  }}>{files.length === 1 ? "Compress PDF" : "Compress PDFs"}</Button>
                </>
              )}
              <p className="panel-note">Files stay on your device. Rewriting a signed PDF can invalidate its signature.</p>
            </div>
          </section>
        </div>
      )}
    </ToolFrame>
  );
}
