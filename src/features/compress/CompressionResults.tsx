import { useState, type Ref } from "react";
import { zipSync } from "fflate";
import { Button } from "@/components/ui/button";
import { downloadFile } from "../../app/download";
import { DownloadButton, type PdfHandoff } from "../workspace/DownloadButton";
import { useLocalDownload } from "../workspace/useLocalDownload";
import { CompressionPreview } from "./CompressionPreview";
import type { CompressionOutcome } from "./usePdfCompression";

export function fileSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1000, "KB"] : [bytes / 1_000_000, "MB"];
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
}

function savingsLabel(original: number, compressed: number) {
  const percent = (1 - compressed / original) * 100;
  if (percent < 0.1) return "Less than 0.1% smaller";
  if (percent > 99.9) return "Over 99.9% smaller";
  return `${percent.toLocaleString(undefined, { maximumFractionDigits: 1 })}% smaller`;
}

function outputName(file: File) {
  const stem = file.name.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]/g, "-").trim();
  return `${stem || "document"}-compressed.pdf`;
}

async function makeArchive(outputs: { file: File; optimized: Blob }[]) {
  const entries: Record<string, Uint8Array> = Object.create(null);
  const used = new Set<string>();
  for (const { file, optimized } of outputs) {
    const base = outputName(file);
    let name = base;
    for (let suffix = 2; used.has(name.toLowerCase()); suffix += 1) {
      name = `${base.slice(0, -4)}-${suffix}.pdf`;
    }
    used.add(name.toLowerCase());
    entries[name] = new Uint8Array(await optimized.arrayBuffer());
  }
  return new Blob([Uint8Array.from(zipSync(entries, { level: 0 }))], { type: "application/zip" });
}

export function CompressionResults({ outcomes, onHandoff, onRetry, onAdd, heading }: {
  outcomes: CompressionOutcome[];
  onHandoff: PdfHandoff;
  onRetry: () => void;
  onAdd: () => void;
  heading: Ref<HTMLHeadingElement>;
}) {
  const [comparison, setComparison] = useState<number>();
  const { busy, error, notice, run } = useLocalDownload(onHandoff);
  const outputs = outcomes.flatMap((outcome) => "result" in outcome && outcome.result.optimized
    ? [{ file: outcome.file, optimized: outcome.result.optimized }]
    : []);
  const batch = outcomes.length > 1;
  const single = batch ? undefined : outputs[0];

  return (
    <section className="workspace-panel compression-layout compression-results" aria-labelledby="compression-results">
      <div className="panel-title panel-heading">
        <h2 id="compression-results" tabIndex={-1} ref={heading}>Compression results</h2>
        {single && <DownloadButton label="Download compressed PDF" disabled={false} handoff="pdf" onClick={(next) => {
          const name = outputName(single.file);
          if (next) onHandoff(next, new File([single.optimized], name, { type: "application/pdf" }));
          else downloadFile(single.optimized, name);
        }} />}
        {batch && outputs.length > 0 && <DownloadButton label="Download as ZIP" disabled={busy}
          onClick={() => void run("compressed-pdfs.zip", () => makeArchive(outputs))} />}
      </div>
      {batch && <p className="panel-note" role="status">
        {outputs.length} of {outcomes.length} PDFs made smaller.
        {outputs.length > 0 && " Only smaller copies are included in the ZIP."}
      </p>}
      {error && <p className="error-panel" role="alert">{error}</p>}
      {(busy || notice) && <p className="panel-note" role="status">{busy ? "Preparing ZIP…" : notice}</p>}
      <ul className="compression-outcomes">
        {outcomes.map((outcome, index) => (
          <li key={index}>
            <div className="compression-result-row">
              <div>
                <h3>{outcome.file.name}</h3>
                {"error" in outcome ? <p className="field-error" role="alert">{outcome.error}</p> : (
                  <>
                    {outcome.result.optimized ? (
                      <dl className="compression-sizes">
                        <div><dt>Original</dt><dd title={`${outcome.file.size.toLocaleString()} bytes`}>{fileSize(outcome.file.size)}</dd></div>
                        <div><dt>Compressed</dt><dd title={`${outcome.result.optimized.size.toLocaleString()} bytes`}>{fileSize(outcome.result.optimized.size)}</dd></div>
                        <div><dt>Saved</dt><dd>{savingsLabel(outcome.file.size, outcome.result.optimized.size)}</dd></div>
                      </dl>
                    ) : <p className="panel-note">This level did not make the PDF smaller. Keep your original.</p>}
                    {outcome.result.reducedImageQuality && <p className="panel-note">Image quality reduced.</p>}
                    {outcome.result.imageCompressionFailed && <p className="panel-note">The image optimization pass could not finish.</p>}
                  </>
                )}
              </div>
              <div className="compression-result-actions">
                {"error" in outcome ? outcome.protected && (
                  <Button type="button" variant="outline" onClick={() => onHandoff("unlock", outcome.file)}>Unlock PDF</Button>
                ) : outcome.result.optimized && (
                  <>
                    {batch && <Button type="button" variant="outline" onClick={() => {
                      if (outcome.result.optimized) downloadFile(outcome.result.optimized, outputName(outcome.file));
                    }}>Download PDF</Button>}
                    <Button type="button" variant="outline" aria-expanded={comparison === index}
                      onClick={() => setComparison(comparison === index ? undefined : index)}>
                      {comparison === index ? "Hide comparison" : "Compare pages"}
                    </Button>
                  </>
                )}
              </div>
            </div>
            {comparison === index && "result" in outcome && outcome.result.optimized
              && <CompressionPreview original={outcome.file} optimized={outcome.result.optimized} />}
          </li>
        ))}
      </ul>
      <div className="document-toolbar">
        <Button type="button" variant="outline" onClick={onRetry} disabled={busy}>Try another level</Button>
        <Button type="button" variant="outline" onClick={onAdd} disabled={busy}>Add PDFs</Button>
      </div>
    </section>
  );
}
