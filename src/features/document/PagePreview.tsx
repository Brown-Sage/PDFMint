import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { PDFDocumentProxy, PDFPageProxy, PageViewport, RenderTask } from "pdfjs-dist";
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

interface PagePreviewProps {
  pdf: PDFDocumentProxy;
  page: number;
  children?: ReactNode;
  viewportFor?: (page: PDFPageProxy) => PageViewport;
  onReady?: (page: number) => void;
}

function previewViewport(source: PDFPageProxy) {
  const size = source.getViewport({ scale: 1 });
  return source.getViewport({ scale: Math.min(1200 / Math.max(size.width, size.height), 3) });
}

export function PagePreview(props: PagePreviewProps) {
  return <PreviewFrame key={props.page} {...props} />;
}

function PreviewFrame({ pdf, page, children, viewportFor = previewViewport, onReady }: PagePreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [ratio, setRatio] = useState(0.78);
  useEffect(() => {
    let active = true;
    let task: RenderTask | undefined;
    const target = canvas.current!;
    void pdf.getPage(page + 1).then((source) => {
      if (!active) return;
      const viewport = viewportFor(source);
      setRatio(viewport.width / viewport.height);
      target.width = Math.max(1, Math.ceil(viewport.width));
      target.height = Math.max(1, Math.ceil(viewport.height));
      task = source.render({ canvas: target, viewport });
      return task.promise;
    }).then(() => {
      if (active) {
        setStatus("ready");
        onReady?.(page);
      }
    }).catch(() => {
      if (active) setStatus("error");
    });
    return () => { active = false; task?.cancel(); };
  }, [pdf, page, viewportFor, onReady]);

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
