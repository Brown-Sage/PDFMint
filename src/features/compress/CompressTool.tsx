import { useRef, useState } from "react";
import { downloadFile } from "../../app/download";
import { DownloadButton } from "../workspace/DownloadButton";
import { PdfDropZone } from "../workspace/PdfDropZone";
import { ToolFrame } from "../workspace/ToolFrame";
import { CompressionPreview } from "./CompressionPreview";
import { usePdfCompression } from "./usePdfCompression";

function fileSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1000, "KB"] : [bytes / 1_000_000, "MB"];
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit}`;
}

function savingsLabel(original: number, result: number) {
  const percent = (1 - result / original) * 100;
  if (percent < 0.1) return "Less than 0.1% smaller";
  if (percent > 99.9) return "Over 99.9% smaller";
  return `${percent.toLocaleString(undefined, { maximumFractionDigits: 1 })}% smaller`;
}

export function CompressTool() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const { state, run, reset, cancel } = usePdfCompression();
  const result = state.status === "complete" ? state.result : null;
  const optimized = result?.optimized;
  const choose = () => input.current?.click();

  function selectFiles(files: File[]) {
    if (files.length === 0) return;
    const picked = files[0];
    if (files.length !== 1 || (picked.type !== "application/pdf" && !/\.pdf$/i.test(picked.name))) {
      setFileError("Choose one PDF file.");
      return;
    }
    if (picked.size === 0) {
      setFileError("This PDF is empty. Choose another file.");
      return;
    }
    reset();
    setFileError("");
    setShowPreview(false);
    setFile(picked);
  }

  return (
    <ToolFrame tool="compress">
      <input ref={input} type="file" hidden accept="application/pdf,.pdf" aria-label="Select PDF to compress"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          selectFiles(files);
        }} />
      {(fileError || state.status === "failed") && (
        <p className="error-panel tool-feedback" role="alert">
          {fileError || (state.status === "failed" && state.message)}
        </p>
      )}
      {file ? (
        <section className="workspace-panel compression-panel" aria-label="Lossless compression">
          <div className="panel-title panel-heading">
            <h2>Lossless optimization</h2>
            {optimized && (
              <DownloadButton label="Download optimized PDF" disabled={false}
                onClick={() => downloadFile(optimized, `${file.name.replace(/\.pdf$/i, "") || "document"}-optimized.pdf`)} />
            )}
          </div>
          <div className="tool-file">
            <span>{file.name}</span>
            <button type="button" className="button button-secondary" onClick={choose}>Change PDF</button>
          </div>
          <dl className="compression-sizes">
            <div><dt>Original</dt><dd title={`${file.size.toLocaleString()} bytes`}>{fileSize(file.size)}</dd></div>
            {result && (
              <div><dt>{optimized ? "Optimized" : "Result"}</dt>
                <dd title={`${result.size.toLocaleString()} bytes`}>{fileSize(result.size)}</dd></div>
            )}
          </dl>
          {state.status === "running" ? (
            <>
              <p className="panel-note" role="status">
                {state.progress === null ? "Preparing PDF…" : `Writing optimized PDF… ${state.progress}%`}
              </p>
              <progress className="compression-progress" max={100} value={state.progress ?? undefined}
                aria-label="Compression progress" />
              <button type="button" className="button button-secondary" onClick={cancel}>Cancel compression</button>
            </>
          ) : result ? (
            <p className="panel-note" role="status">
              {optimized ? savingsLabel(file.size, result.size) : "This method did not make the PDF smaller. Keep your original."}
            </p>
          ) : (
            <>
              {state.status === "cancelled" && <p className="panel-note" role="status">Compression canceled. The original is unchanged.</p>}
              <button type="button" className="button button-primary" onClick={() => {
                setFileError("");
                void run(file);
              }}>Optimize PDF</button>
            </>
          )}
          <p className="panel-note">Keeps images at their original quality. Rewriting a signed PDF can invalidate its signature.</p>
          {optimized && (
            <div className="compression-compare">
              <button type="button" className="button button-secondary" aria-expanded={showPreview}
                onClick={() => setShowPreview(!showPreview)}>
                {showPreview ? "Hide comparison" : "Compare pages"}
              </button>
              {showPreview && <CompressionPreview original={file} optimized={optimized} />}
            </div>
          )}
        </section>
      ) : (
        <PdfDropZone disabled={false} single status="Choose a PDF to optimize without reducing image quality."
          onChoose={choose} onDrop={selectFiles} />
      )}
    </ToolFrame>
  );
}
