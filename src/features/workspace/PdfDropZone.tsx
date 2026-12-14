import { ImageUp, Upload } from "lucide-react";
import { useState } from "react";
import { UploadIllustration } from "../../app/UploadIllustration";
import { Button } from "@/components/ui/button";

interface PdfDropZoneProps {
  disabled: boolean;
  single?: boolean;
  images?: boolean;
  status?: string;
  loading?: boolean;
  onChoose: () => void;
  onDrop: (files: File[]) => void;
}

export function PdfDropZone({ disabled, single = false, images = false, status, loading, onChoose, onDrop }: PdfDropZoneProps) {
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className="drop-zone"
      data-dragging={dragging && !disabled}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer.types.includes("Files")) {
          setDragging(true);
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) onDrop(Array.from(event.dataTransfer.files));
      }}
    >
      {images ? <span className="drop-icon"><ImageUp size={32} aria-hidden="true" /></span> : <UploadIllustration />}
      <div className="drop-copy">
        <p className="drop-title">{images ? "Drop your images here" : single ? "Drop a PDF here" : "Drop your PDFs here"}</p>
        <p className="drop-description" role="status" data-status={Boolean(status)} data-loading={loading}>
          {status ?? (images ? "JPG and PNG files" : single ? "Open a PDF to select its pages." : "Choose one or more PDF files.")}
        </p>
        <Button size="lg" type="button" onClick={onChoose} disabled={disabled}>
          <Upload aria-hidden="true" />
          {images ? "Choose images" : single ? "Choose a PDF" : "Choose PDFs"}
        </Button>
      </div>
    </div>
  );
}
