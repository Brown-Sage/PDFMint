import { Eye } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { exportStamp } from "../../pdf/export-client";
import { openPdf } from "../../pdf/preview.service";
import type { PdfStamp } from "../../pdf/stamp.service";
import { PdfThumbnail } from "../workspace/PdfThumbnail";

interface StampPreviewProps {
  file: File;
  stamp: PdfStamp | null;
  page: number;
  disabled: boolean;
}

export function StampPreview({ file, stamp, page, disabled }: StampPreviewProps) {
  const active = useRef(false);
  const document = useRef<PDFDocumentProxy | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      void document.current?.loadingTask.destroy().catch(() => undefined);
    };
  }, []);

  async function preview() {
    if (!stamp || working || pdf) return;

    setWorking(true);
    setError("");
    try {
      const bytes = await exportStamp({ file, stamp, previewPage: page });
      if (!active.current) return;
      const result = await openPdf(new File([bytes], "Preview.pdf", { type: "application/pdf" }));
      if (!active.current) {
        await result.loadingTask.destroy();
        return;
      }
      document.current = result;
      setPdf(result);
    } catch (failure) {
      if (active.current) setError(failure instanceof Error ? failure.message : "Could not render the preview.");
    } finally {
      if (active.current) setWorking(false);
    }
  }

  return (
    <div className="stamp-preview">
      {pdf ? (
        <div className="stamp-preview-page">
          <h3 className="preview-title">Preview of page {page + 1}</h3>
          <PdfThumbnail pdf={pdf} fileName="Preview.pdf" sourcePage={1} outputPage={page + 1} rotation={0} />
        </div>
      ) : (
        <Button type="button" variant="outline" disabled={disabled || !stamp || working}
          onClick={() => void preview()}>
          <Eye size={16} aria-hidden="true" /> {working ? "Building preview…" : `Preview page ${page + 1}`}
        </Button>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}
