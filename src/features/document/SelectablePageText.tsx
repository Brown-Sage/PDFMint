import { useEffect, useRef, useState } from "react";
import { TextLayer, type PDFDocumentProxy } from "pdfjs-dist";
import type { PageRect } from "../../pdf/page-geometry";

export function SelectablePageText({ pdf, page, onSelect }: {
  pdf: PDFDocumentProxy; page: number; onSelect: (areas: PageRect[]) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    let renderer: TextLayer | undefined;
    let observer: ResizeObserver | undefined;
    const container = layer.current!;
    const bounds = frame.current!;
    void pdf.getPage(page + 1).then((source) => {
      if (!active) return;
      const original = source.getViewport({ scale: 1 });
      const scale = () => Math.max(1, bounds.clientWidth) / original.width;
      const resize = () => container.style.setProperty("--total-scale-factor", String(scale() * source.userUnit));
      resize();
      observer = new ResizeObserver(resize);
      observer.observe(bounds);
      renderer = new TextLayer({ textContentSource: source.streamTextContent(), container, viewport: source.getViewport({ scale: scale() }) });
      return renderer.render().then(() => {
        if (active && !renderer!.textContentItemsStr.some((text) => text.trim())) setStatus("This page has no selectable text. Use Highlight area instead.");
      });
    }).catch(() => {
      if (active) setStatus("The text layer could not be loaded. Use Highlight area instead.");
    });

    function readSelection() {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return;
      const frameRect = bounds.getBoundingClientRect();
      if (!frameRect.width || !frameRect.height) return;
      const areas = Array.from(range.getClientRects()).flatMap((selectionRect) => {
        const left = Math.max(frameRect.left, selectionRect.left);
        const top = Math.max(frameRect.top, selectionRect.top);
        const width = Math.min(frameRect.right, selectionRect.right) - left;
        const height = Math.min(frameRect.bottom, selectionRect.bottom) - top;
        return width < 1 || height < 1 ? [] : [{
          x: (left - frameRect.left) / frameRect.width,
          y: (top - frameRect.top) / frameRect.height,
          width: width / frameRect.width,
          height: height / frameRect.height,
        }];
      });
      onSelect(areas);
    }

    document.addEventListener("selectionchange", readSelection);
    return () => {
      active = false;
      renderer?.cancel();
      observer?.disconnect();
      container.replaceChildren();
      document.removeEventListener("selectionchange", readSelection);
    };
  }, [pdf, page, onSelect]);

  return (
    <div className="selectable-page-text" ref={frame} onPointerDown={() => onSelect([])}>
      <div className="document-text-layer" ref={layer} aria-label="Selectable PDF text" />
      {status && <p className="text-layer-status" role="status">{status}</p>}
    </div>
  );
}
