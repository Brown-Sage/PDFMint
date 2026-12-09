import { exportEdit } from "../../pdf/export-client";
import type { PdfEdit } from "../../pdf/pdf-edit.service";
import { DownloadButton } from "../workspace/DownloadButton";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";

export interface DocumentToolProps {
  source: PreviewSource;
  editor: PdfWorkspace;
}

export function EditOutput({ title, label, name, edit, source, editor }: DocumentToolProps & {
  title: string; label: string; name: string; edit: PdfEdit | null;
}) {
  return (
    <div className="panel-title panel-heading">
      <h2>{title}</h2>
      <DownloadButton label={label} handoff="pdf" disabled={!edit || editor.job !== null} onClick={(next) => {
        if (!edit) return;
        void editor.downloadGenerated(name, async () => new Blob(
          [await exportEdit(source.file, edit)], { type: "application/pdf" },
        ), next);
      }} />
    </div>
  );
}
