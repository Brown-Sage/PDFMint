import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { inspectForm } from "../../pdf/export-client";
import type { PageRect, Point } from "../../pdf/page-geometry";
import type { SignaturePlacement } from "../../pdf/pdf-edit.service";
import type { FieldValue, FormField } from "../../pdf/pdf-forms";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { DrawingSurface, rectStyle } from "./DrawingSurface";
import { EditOutput, type DocumentToolProps } from "./EditOutput";
import { PagePicker, PagePreview } from "./PagePreview";
import { SignaturePad } from "./SignaturePad";
import { useDocumentDetails } from "./useDocumentDetails";

function signatureArea(center: Point): PageRect {
  const width = 0.35;
  const height = 0.14;
  return {
    x: Math.max(0, Math.min(1 - width, center.x - width / 2)),
    y: Math.max(0, Math.min(1 - height, center.y - height / 2)),
    width, height,
  };
}

function FieldControl({ field, value, disabled, onChange }: {
  field: FormField; value: FieldValue; disabled: boolean; onChange: (value: FieldValue) => void;
}) {
  if (field.kind === "checkbox") {
    return <input type="checkbox" checked={value === true} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />;
  }
  if (field.kind === "text" && field.multiline) {
    return <textarea className="document-textarea" rows={3} value={String(value)} maxLength={field.maxLength}
      disabled={disabled} onChange={(event) => onChange(event.target.value)} />;
  }
  if (field.kind === "text" || field.editable) {
    return <Input value={String(value)} disabled={disabled} maxLength={field.kind === "text" ? field.maxLength : undefined}
      onChange={(event) => onChange(event.target.value)} />;
  }
  if (field.multiple) {
    return <select className="document-textarea" multiple size={Math.min(5, Math.max(2, field.options.length))} disabled={disabled}
      value={Array.isArray(value) ? value : []} onChange={(event) => onChange(Array.from(event.target.selectedOptions, (option) => option.value))}>
      {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>;
  }
  return (
    <NativeSelect value={String(value)} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      <option value="">None selected</option>
      {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
    </NativeSelect>
  );
}

export function FillAndSignTool({ source, editor }: DocumentToolProps) {
  const { details, failed } = useDocumentDetails(source.file, inspectForm);
  const [{ changes, signature }, edit, history] = useEditHistory({
    changes: new Map<string, FieldValue>(), signature: undefined as SignaturePlacement | undefined,
  });
  const setSignature = (signature?: SignaturePlacement) => edit({ changes, signature });
  const [page, setPage] = useState(0);
  const disabled = editor.job !== null;

  return (
    <>
      <EditOutput title="Form and signature" label="Download filled PDF" name="filled.pdf" source={source} editor={editor}
        edit={changes.size || signature ? { kind: "fill-and-sign", changes: [...changes], signature } : null} />
      <HistoryControls history={history} disabled={disabled} />
      <h3 className="preview-title">Form fields</h3>
      {failed ? <p className="panel-note" role="status">Could not read the form fields. You can still add a visible signature.</p>
        : !details ? <p className="job-status" role="status">Reading form fields…</p>
          : <>
            {!details.fields.length && <p className="panel-note">No supported interactive form fields were found.</p>}
            {details.unsupported && <p className="panel-note">Some fields are unsupported, including XFA, digital signature fields, and rich text.</p>}
            <div className="document-form-fields">
              {details.fields.map((field) => (
                <label key={field.name} className={field.kind === "checkbox" ? "document-checkbox" : undefined}>
                  <span>{field.name}{field.readOnly ? " (read-only)" : ""}</span>
                  <FieldControl field={field} value={changes.get(field.name) ?? field.value} disabled={disabled || field.readOnly}
                    onChange={(value) => {
                      const next = new Map(changes);
                      if (JSON.stringify(value) === JSON.stringify(field.value)) next.delete(field.name);
                      else next.set(field.name, value);
                      edit({ changes: next, signature }, field.kind === "text" ? field.name : undefined);
                    }} />
                </label>
              ))}
            </div>
          </>}
      <h3 className="preview-title">Visible signature</h3>
      <p className="panel-note">A typed or drawn signature is added as an image. It is not a certificate-based digital signature.</p>
      <SignaturePad disabled={disabled} onUse={(png) => setSignature({
        png, page, area: signatureArea({ x: 0.75, y: 0.84 }),
      })} />
      {signature && (
        <>
          <div className="document-toolbar">
            <span className="panel-note">Signature on page {signature.page + 1}. Click a page to move it, or press Enter to center it.</span>
            <Button type="button" variant="ghost" disabled={disabled} onClick={() => setSignature(undefined)}>Remove signature</Button>
          </div>
          <PagePicker page={page} count={source.pageCount} onPage={setPage} disabled={disabled} />
          <PagePreview pdf={source.pdf} page={page}>
            <DrawingSurface label={`Place signature on page ${page + 1}`} disabled={disabled} mode="point"
              onDraw={([point]) => setSignature({ ...signature, page, area: signatureArea(point) })}>
              {() => signature.page === page && <img className="signature-overlay" src={signature.png}
                alt="Signature placement" style={rectStyle(signature.area)} />}
            </DrawingSurface>
          </PagePreview>
        </>
      )}
      {!signature && <PagePicker page={page} count={source.pageCount} onPage={setPage} disabled={disabled} />}
    </>
  );
}
