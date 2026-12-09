import type { PDFDocumentProxy } from "pdfjs-dist";
import { EditOutput, type DocumentToolProps } from "./EditOutput";
import { useDocumentDetails } from "./useDocumentDetails";

const viewerProperties = new Set([
  "PDFFormatVersion", "Language", "EncryptFilterName", "IsLinearized", "IsAcroFormPresent",
  "IsXFAPresent", "IsCollectionPresent", "IsSignaturesPresent", "Custom",
]);

async function read(pdf: PDFDocumentProxy) {
  const { info, metadata } = await pdf.getMetadata();
  const properties = info as Record<string, unknown>;
  const custom = properties.Custom as Record<string, unknown> | undefined;
  const packet = metadata as Iterable<[string, unknown]> | null;
  return [
    ...Object.entries(properties).filter(([key]) => !viewerProperties.has(key)),
    ...Object.entries(custom ?? {}),
    ...(packet ?? []),
  ].filter(([, value]) => value !== null && value !== undefined && value !== "");
}

export function MetadataTool({ source, editor }: DocumentToolProps) {
  const { details, failed } = useDocumentDetails(source.pdf, read);
  return (
    <>
      <EditOutput title="Document properties" label="Download PDF without metadata" name="metadata-removed.pdf"
        source={source} editor={editor} edit={{ kind: "metadata" }} />
      <p className="panel-note">Removes PDF document properties and XMP metadata. Page content, comments, and attachments remain in the copy.</p>
      {failed ? <p className="panel-note">The metadata preview could not be read. You can still export a cleaned copy.</p>
        : !details ? <p className="job-status" role="status">Reading document properties…</p>
          : !details.length ? <p className="empty-note">No document properties were found.</p>
            : (
              <dl className="metadata-list">
                {details.map(([key, value], index) => <div key={`${key}-${index}`}>
                  <dt>{key}</dt><dd>{typeof value === "string" ? value : JSON.stringify(value)}</dd>
                </div>)}
              </dl>
            )}
    </>
  );
}
