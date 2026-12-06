import { useRef, useState } from "react";
import { downloadFile } from "../../app/download";
import type { CompressionProgress } from "../../pdf/compress.service";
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

function progressLabel(progress: CompressionProgress | null) {
  switch (progress?.kind) {
    case "lossless": return `Writing optimized PDF… ${progress.percent}%`;
    case "images": return `Testing image compression… pass ${progress.attempt} of ${progress.total}`;
    case "raster": return `Aggressive compression… pass ${progress.attempt} of ${progress.total}, page ${progress.page} of ${progress.pageCount}`;
    default: return "Preparing PDF…";
  }
}

export function CompressTool() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState("");
  const [aggressive, setAggressive] = useState(false);
  const [fileError, setFileError] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const { state, run, reset, cancel } = usePdfCompression();
  const result = state.status === "complete" ? state.result : null;
  const optimized = result?.optimized;
  const targetBytes = target === "" ? undefined : Math.floor(Number(target) * 1_000_000);
  const validTarget = targetBytes === undefined || (Number.isSafeInteger(targetBytes) && targetBytes > 0);
  const missedTarget = result && targetBytes !== undefined && (optimized?.size ?? file?.size ?? 0) > targetBytes;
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
    setAggressive(false);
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
        <section className="workspace-panel compression-panel" aria-label="Compression settings">
          <div className="panel-title panel-heading">
            <h2>{targetBytes === undefined ? "Lossless optimization" : "Compress to target size"}</h2>
            {optimized && (
              <DownloadButton label="Download optimized PDF" disabled={false}
                onClick={() => downloadFile(optimized, `${file.name.replace(/\.pdf$/i, "") || "document"}-optimized.pdf`)} />
            )}
          </div>
          <div className="tool-file">
            <span>{file.name}</span>
            <button type="button" className="button button-secondary" onClick={choose}>Change PDF</button>
          </div>
          <div className="extract-field">
            <label htmlFor="compression-target">Target size (MB)</label>
            <input id="compression-target" className="field" type="number" min="0.000001" step="any"
              inputMode="decimal" placeholder="Optional, e.g. 1" value={target} disabled={state.status === "running"}
              aria-invalid={!validTarget} aria-describedby="compression-target-hint"
              onChange={(event) => {
                setTarget(event.target.value);
                reset();
                setShowPreview(false);
              }} />
            <p id="compression-target-hint" className={validTarget ? "panel-note" : "field-error"}>
              {validTarget
                ? "1 MB is 1,000,000 bytes. With a target, image quality may be reduced if lossless optimization isn’t enough."
                : "Enter a positive target size in MB, or leave it blank for lossless optimization."}
            </p>
          </div>
          {targetBytes !== undefined && (
            <div className="compression-fallback">
              <label className="inline-field">
                <input type="checkbox" checked={aggressive} disabled={!validTarget || state.status === "running"}
                  aria-describedby="compression-fallback-hint" onChange={(event) => {
                    setAggressive(event.target.checked);
                    setShowPreview(false);
                    reset();
                  }} />
                Allow aggressive compression if needed
              </label>
              <p id="compression-fallback-hint" className="panel-note">
                If the normal methods miss the target, the tool can turn pages into images. Small text may blur,
                and text, links, and forms will no longer be interactive in that copy.
              </p>
            </div>
          )}
          <dl className="compression-sizes">
            <div><dt>Original</dt><dd title={`${file.size.toLocaleString()} bytes`}>{fileSize(file.size)}</dd></div>
            {result && (optimized || targetBytes === undefined) && (
              <div><dt>{optimized ? "Optimized" : "Result"}</dt>
                <dd title={`${result.size.toLocaleString()} bytes`}>{fileSize(result.size)}</dd></div>
            )}
          </dl>
          {state.status === "running" ? (
            <>
              <p className="panel-note" role="status">{progressLabel(state.progress)}</p>
              <progress className="compression-progress" max={100}
                value={state.progress?.kind === "lossless" ? state.progress.percent : undefined}
                aria-label="Compression progress" />
              <button type="button" className="button button-secondary" onClick={cancel}>Cancel compression</button>
            </>
          ) : result ? (
            <div className="compression-result" role="status">
              {targetBytes !== undefined && (
                <p className="panel-note">
                  {optimized && result.size <= targetBytes ? "Target met."
                    : !optimized && file.size <= targetBytes ? "The original already meets the target."
                    : `Target not met. The smallest result is ${(optimized?.size ?? file.size).toLocaleString()} bytes.`}
                </p>
              )}
              {optimized ? (
                <p className="panel-note">
                  {savingsLabel(file.size, result.size)}{result.reducedImageQuality ? " · Image quality reduced" : ""}
                </p>
              ) : targetBytes === undefined && (
                <p className="panel-note">This method did not make the PDF smaller. Keep your original.</p>
              )}
              {result.imageCompressionFailed && <p className="panel-note">The image compression pass could not finish.</p>}
              {missedTarget && !aggressive && <p className="panel-note">Enable aggressive compression to try a smaller copy.</p>}
              {result.rasterized && (
                <p className="panel-note">Pages were converted to images. Text is no longer selectable, and links and forms are static.</p>
              )}
              {result.rasterCompressionFailed && <p className="panel-note">The aggressive compression pass could not finish.</p>}
            </div>
          ) : (
            <>
              {state.status === "cancelled" && <p className="panel-note" role="status">Compression canceled. The original is unchanged.</p>}
              <button type="button" className="button button-primary" disabled={!validTarget} onClick={() => {
                setFileError("");
                void run(file, { targetBytes, aggressive });
              }}>{targetBytes === undefined ? "Optimize PDF" : "Compress to target"}</button>
            </>
          )}
          <p className="panel-note">
            {targetBytes === undefined ? "Keeps images at their original quality. " : ""}
            Rewriting a signed PDF can invalidate its signature.
          </p>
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
