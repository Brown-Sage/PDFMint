import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { exportImages } from "../../pdf/export-client";
import type { ImagePageSize } from "../../pdf/images-to-pdf.service";
import { moveItems } from "../../pdf/page-plan";
import { DownloadButton, type PdfHandoff } from "../workspace/DownloadButton";
import { PdfDropZone } from "../workspace/PdfDropZone";
import { ToolFrame } from "../workspace/ToolFrame";
import { useLocalDownload } from "../workspace/useLocalDownload";

function ImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);

  return <div className="thumbnail-frame">{url && <img src={url} alt="" loading="lazy" />}</div>;
}

export function ImagesToPdfTool({ onHandoff }: { onHandoff: PdfHandoff }) {
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const [images, setImages] = useState<{ id: string; file: File }[]>([]);
  const [pageSize, setPageSize] = useState<ImagePageSize>("fit");
  const [importError, setImportError] = useState("");
  const { busy, error, notice, run, clear } = useLocalDownload(onHandoff);

  function addImages(files: File[]) {
    if (busy || files.length === 0) return;
    clear();
    const supported = files.filter((file) => ["image/jpeg", "image/png"].includes(file.type)
      || /\.(jpe?g|png)$/i.test(file.name));
    setImportError(supported.length === files.length ? "" : "Only JPG and PNG images can be added.");
    const next = supported.map((file) => ({ id: String(++nextId.current), file }));
    setImages((current) => [...current, ...next]);
  }

  function move(id: string, index: number) {
    setImages((current) => moveItems(current, new Set([id]), index));
  }

  const choose = () => input.current?.click();

  return (
    <ToolFrame tool="images-to-pdf">
      <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,.jpg,.jpeg,.png" aria-label="Select image files"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          addImages(files);
        }} />
      {(importError || error) && <p className="error-panel tool-feedback" role="alert">{error || importError}</p>}
      <p className="job-status" role="status">{busy ? "Building your PDF…" : notice}</p>
      {images.length === 0 ? (
        <PdfDropZone disabled={busy} images onChoose={choose} onDrop={addImages} />
      ) : (
        <section className="workspace-panel" aria-label="Image pages">
          <div className="panel-heading panel-title">
            <h2>Images <Badge variant="secondary">{images.length}</Badge></h2>
            <DownloadButton label="Download PDF" disabled={busy} handoff="pdf" onClick={(next) => {
              void run("images.pdf", async () => {
                const bytes = await exportImages({ images: images.map(({ file }) => file), pageSize });
                return new Blob([bytes], { type: "application/pdf" });
              }, next);
            }} />
          </div>
          <div className="editor-toolbar">
            <label className="inline-field">
              Page size
              <NativeSelect value={pageSize} disabled={busy}
                onChange={(event) => setPageSize(event.target.value as ImagePageSize)}>
                <option value="fit">Fit each image</option>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </NativeSelect>
            </label>
            <Button type="button" variant="outline" disabled={busy} onClick={choose}>
              <Plus size={16} aria-hidden="true" /> Add images
            </Button>
          </div>
          <div className="thumbnail-grid">
            {images.map(({ id, file }, index) => (
              <figure className="thumbnail image-card" key={id}>
                <ImagePreview file={file} />
                <figcaption className="thumbnail-label"><span title={file.name}>{file.name}</span></figcaption>
                <div className="page-controls">
                  <Button type="button" variant="ghost" size="icon" aria-label={`Move ${file.name} earlier`} disabled={busy || index === 0}
                    onClick={() => move(id, index - 1)}><ArrowUp size={16} aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Move ${file.name} later`} disabled={busy || index === images.length - 1}
                    onClick={() => move(id, index + 1)}><ArrowDown size={16} aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${file.name}`} disabled={busy}
                    onClick={() => setImages((current) => current.filter((image) => image.id !== id))}>
                    <X size={16} aria-hidden="true" />
                  </Button>
                </div>
              </figure>
            ))}
          </div>
        </section>
      )}
    </ToolFrame>
  );
}
