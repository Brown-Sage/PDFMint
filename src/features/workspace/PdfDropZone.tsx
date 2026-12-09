import { Upload } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface PdfDropZoneProps {
  disabled: boolean;
  single?: boolean;
  images?: boolean;
  illustration?: ReactNode;
  status?: string;
  onChoose: () => void;
  onDrop: (files: File[]) => void;
}

export function PdfDropZone({ disabled, single = false, images = false, illustration, status, onChoose, onDrop }: PdfDropZoneProps) {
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
      {illustration ?? <span className="drop-icon"><Upload size={23} aria-hidden="true" /></span>}
      <p className="drop-title">{images ? "Drop your images here" : single ? "Drop a PDF here" : "Drop your PDFs here"}</p>
      <p className="drop-description" role="status">
        {status ?? (images ? "JPG and PNG files" : single ? "Open a PDF to select its pages." : "Choose one or more PDF files.")}
      </p>
      <Button size="lg" type="button" onClick={onChoose} disabled={disabled}>
        {images ? "Choose images" : single ? "Choose a PDF" : "Choose PDFs"}
      </Button>
    </div>
  );
}
