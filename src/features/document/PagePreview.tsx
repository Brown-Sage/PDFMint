import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PagePicker({ page, count, disabled, onPage }: {
  page: number; count: number; disabled?: boolean; onPage: (page: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  function commit() {
    const number = Number(draft);
    if (Number.isInteger(number) && number >= 1 && number <= count) onPage(number - 1);
    setDraft(undefined);
  }
  return (
    <div className="document-toolbar">
      <Button variant="outline" type="button" disabled={disabled || page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
      <label className="inline-field">
        Page
        <Input className="w-20" type="number" min={1} max={count} step={1} disabled={disabled}
          value={draft ?? page + 1} onChange={(event) => setDraft(event.target.value)} onBlur={commit}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        <span>of {count}</span>
      </label>
      <Button variant="outline" type="button" disabled={disabled || page === count - 1} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  );
}

export function PagePreview({ pdf, page, children }: { pdf: PDFDocumentProxy; page: number; children?: ReactNode }) {
  return <PreviewFrame key={page} pdf={pdf} page={page}>{children}</PreviewFrame>;
}

function PreviewFrame({ pdf, page, children }: { pdf: PDFDocumentProxy; page: number; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [ratio, setRatio] = useState(0.78);
  useEffect(() => {
    let active = true;
    let task: RenderTask | undefined;
    const target = canvas.current!;
    void pdf.getPage(page + 1).then((source) => {
      if (!active) return;
      const size = source.getViewport({ scale: 1 });
      const viewport = source.getViewport({ scale: Math.min(1200 / Math.max(size.width, size.height), 3) });
      setRatio(viewport.width / viewport.height);
      target.width = Math.max(1, Math.ceil(viewport.width));
      target.height = Math.max(1, Math.ceil(viewport.height));
      task = source.render({ canvas: target, viewport });
      return task.promise;
    }).then(() => {
      if (active) setStatus("ready");
    }).catch(() => {
      if (active) setStatus("error");
    });
    return () => { active = false; task?.cancel(); };
  }, [pdf, page]);

  return (
    <figure className="document-preview">
      <div className="document-paper" style={{ aspectRatio: ratio, "--page-width": `${Math.min(620, 760 * ratio)}px` } as CSSProperties}>
        <canvas ref={canvas} data-ready={status === "ready"} role="img" aria-label={`Preview of page ${page + 1}`} />
        {status === "ready" ? children : <p role="status">
          {status === "error" ? "Could not display this page." : "Loading page preview…"}
        </p>}
      </div>
    </figure>
  );
}
