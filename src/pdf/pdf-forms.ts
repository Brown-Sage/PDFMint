import { PDFCheckBox, PDFDict, PDFDocument, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFTextField } from "pdf-lib";

export type FieldValue = string | boolean | string[];
export type FormField = {
  name: string;
  value: FieldValue;
  readOnly: boolean;
} & (
  | { kind: "text"; multiline: boolean; maxLength?: number }
  | { kind: "checkbox" }
  | { kind: "choice"; options: string[]; multiple: boolean; editable: boolean }
);

export interface FormDetails {
  fields: FormField[];
  unsupported: boolean;
}

function hasXfa(document: PDFDocument) {
  return Boolean(document.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict)?.has(PDFName.of("XFA")));
}

export async function readForm(file: File): Promise<FormDetails> {
  const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  if (hasXfa(document)) return { fields: [], unsupported: true };
  const fields: FormField[] = [];
  let unsupported = false;
  for (const field of document.getForm().getFields()) {
    const info = { name: field.getName(), readOnly: field.isReadOnly() };
    if (field instanceof PDFTextField) {
      if (field.isRichFormatted()) { unsupported = true; continue; }
      fields.push({ ...info, kind: "text", value: field.getText() ?? "", multiline: field.isMultiline(), maxLength: field.getMaxLength() });
    } else if (field instanceof PDFCheckBox) {
      fields.push({ ...info, kind: "checkbox", value: field.isChecked() });
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList || field instanceof PDFRadioGroup) {
      const multiple = !(field instanceof PDFRadioGroup) && field.isMultiselect();
      const selected = field.getSelected();
      fields.push({
        ...info, kind: "choice", options: field.getOptions(), multiple,
        editable: field instanceof PDFDropdown && field.isEditable() && !multiple,
        value: Array.isArray(selected) ? (multiple ? selected : selected[0] ?? "") : selected ?? "",
      });
    } else {
      unsupported = true;
    }
  }
  return { fields, unsupported };
}

export function fillFields(document: PDFDocument, changes: [string, FieldValue][]) {
  if (!changes.length) return;
  if (hasXfa(document)) throw new Error("This PDF uses an unsupported XFA form.");
  const form = document.getForm();
  for (const [name, value] of changes) {
    const field = form.getField(name);
    if (field.isReadOnly()) continue;
    if (field instanceof PDFTextField && typeof value === "string") field.setText(value);
    if (field instanceof PDFCheckBox && typeof value === "boolean") {
      if (value) field.check();
      else field.uncheck();
    }
    if ((field instanceof PDFDropdown || field instanceof PDFOptionList) && typeof value !== "boolean") {
      if (value.length) field.select(value);
      else field.clear();
    }
    if (field instanceof PDFRadioGroup && typeof value === "string") {
      if (value) field.select(value);
      else field.clear();
    }
  }
  try {
    form.updateFieldAppearances();
  } catch (error) {
    if (error instanceof Error && error.message.includes("cannot encode")) {
      throw new Error("One of the field values contains characters the PDF form font cannot display.");
    }
    throw error;
  }
}
