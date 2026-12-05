import { FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

interface PdfThumbnailProps {
  pdf: PDFDocumentProxy;
  fileName: string;
  sourcePage: number;
  outputPage: number;
  rotation: number;
}

export function PdfThumbnail({ pdf, fileName, sourcePage, outputPage, rotation }: PdfThumbnailProps) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const element = frame.current;
    if (!element || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "320px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!visible || !element) return;

    let active = true;
    let task: RenderTask | undefined;
    setStatus("loading");

    async function renderPage(target: HTMLCanvasElement) {
      try {
        const page = await pdf.getPage(sourcePage);
        if (!active) return;
        const angle = (page.rotate + rotation) % 360;
        const original = page.getViewport({ scale: 1, rotation: angle });
        const scale = Math.min(320 / original.width, 380 / original.height);
        const viewport = page.getViewport({ scale, rotation: angle });
        target.width = Math.max(1, Math.ceil(viewport.width));
        target.height = Math.max(1, Math.ceil(viewport.height));
        task = page.render({ canvas: target, viewport });
        await task.promise;
        if (active) setStatus("ready");
      } catch {
        if (active) setStatus("unavailable");
      }
    }

    void renderPage(element);
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdf, sourcePage, rotation, visible]);

  return (
    <figure className="thumbnail">
      <div className="thumbnail-frame" ref={frame}>
        <canvas ref={canvas} data-ready={status === "ready"} aria-hidden="true" />
        {status !== "ready" && (
          <div className="thumbnail-placeholder">
            <FileText size={23} aria-hidden="true" />
            <span>{status === "loading" ? "Waiting for preview" : "Preview unavailable"}</span>
          </div>
        )}
      </div>
      <figcaption>
        <span className="page-number" aria-label={`Output page ${outputPage}`}>{outputPage}</span>
        <div className="thumbnail-label">
          <span title={fileName}>{fileName}</span>
          <small>Page {sourcePage}</small>
        </div>
      </figcaption>
    </figure>
  );
}
