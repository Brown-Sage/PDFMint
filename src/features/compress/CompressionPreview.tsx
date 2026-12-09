import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { openPdf } from "../../pdf/preview.service";
import { PdfThumbnail } from "../workspace/PdfThumbnail";

export function CompressionPreview({ original, optimized }: { original: File; optimized: Blob }) {
  const [documents, setDocuments] = useState<PDFDocumentProxy[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const opened: PDFDocumentProxy[] = [];
    const close = () => {
      for (const document of opened.splice(0)) {
        void document.loadingTask.destroy().catch(() => undefined);
      }
    };

    async function load() {
      try {
        opened.push(await openPdf(original, controller.signal));
        opened.push(await openPdf(optimized, controller.signal));
        if (controller.signal.aborted) {
          close();
        } else {
          setDocuments([...opened]);
        }
      } catch {
        close();
        if (!controller.signal.aborted) setError("Could not load the comparison. The optimized download is still available.");
      }
    }

    void load();
    return () => {
      controller.abort();
      close();
    };
  }, [original, optimized]);

  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (documents.length === 0) return <p className="panel-note" role="status">Loading comparison…</p>;

  const pageCount = Math.min(...documents.map((document) => document.numPages));

  return (
    <section className="compression-preview" aria-label="Comparison preview">
      <div className="editor-toolbar">
        <Button type="button" variant="outline" disabled={page === 1}
          onClick={() => setPage((current) => current - 1)}>Previous page</Button>
        <span role="status">Page {page} of {pageCount}</span>
        <Button type="button" variant="outline" disabled={page === pageCount}
          onClick={() => setPage((current) => current + 1)}>Next page</Button>
      </div>
      <div className="compression-preview-grid">
        {documents.map((pdf, index) => (
          <PdfThumbnail key={`${index}:${page}`} pdf={pdf} fileName={index === 0 ? "Original" : "Optimized"}
            sourcePage={page} outputPage={page} rotation={0} />
        ))}
      </div>
    </section>
  );
}
