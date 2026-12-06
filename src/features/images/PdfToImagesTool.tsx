import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { createPagePlan } from "../../pdf/page-plan";
import { parseSelection } from "../../pdf/page-ranges";
import { exportPageImages, pageImageName, type ImageFormat } from "../../pdf/pdf-to-images.service";
import { DownloadButton } from "../workspace/DownloadButton";
import { PageGrid } from "../workspace/PageGrid";
import type { PdfWorkspace, PreviewSource } from "../workspace/usePdfWorkspace";

export function PdfToImagesTool({ editor, source }: { editor: PdfWorkspace; source: PreviewSource }) {
  const [ranges, setRanges] = useState("");
  const [format, setFormat] = useState<ImageFormat>("png");
  const [scale, setScale] = useState(2);
  const pages = createPagePlan([source]);
  const locked = editor.job !== null;
  let error = "";
  let indices: number[] = [];
  try {
    indices = ranges.trim() ? parseSelection(ranges, source.pageCount) : pages.map(({ pageIndex }) => pageIndex);
  } catch (failure) {
    error = (failure as Error).message;
  }
  const multiple = indices.length > 1;

  return (
    <>
      <div className="panel-title panel-heading">
        <h2>Image settings</h2>
        <DownloadButton
          label={multiple ? `Download ${indices.length} images as ZIP` : `Download ${format.toUpperCase()}`}
          disabled={locked || indices.length === 0}
          onClick={() => {
            const name = multiple ? "pdf-pages.zip" : pageImageName(indices[0] + 1, format);
            void editor.downloadGenerated(name, () => exportPageImages(source.pdf, indices, format, scale));
          }}
        />
      </div>
      <div className="editor-toolbar">
        <label className="inline-field">
          Format
          <NativeSelect value={format} disabled={locked}
            onChange={(event) => setFormat(event.target.value as ImageFormat)}>
            <option value="png">PNG</option>
            <option value="jpg">JPG</option>
          </NativeSelect>
        </label>
        <label className="inline-field">
          Resolution
          <NativeSelect value={scale} disabled={locked}
            onChange={(event) => setScale(Number(event.target.value))}>
            <option value={1}>72 pixels per inch</option>
            <option value={2}>144 pixels per inch</option>
            <option value={3}>216 pixels per inch</option>
          </NativeSelect>
        </label>
      </div>
      <div className="extract-field">
        <label htmlFor="image-page-ranges">Page ranges</label>
        <Input id="image-page-ranges" value={ranges} disabled={locked}
          placeholder="All pages" aria-invalid={Boolean(error)} aria-describedby="image-range-info"
          onChange={(event) => setRanges(event.target.value)} />
        <p id="image-range-info" className={error ? "field-error" : "panel-note"}>
          {error || "Leave blank for every page, or enter ranges such as 1, 3-5."}
        </p>
      </div>
      <PageGrid pages={pages} sources={[source]} selected={new Set(indices.map((index) => pages[index].id))} />
    </>
  );
}
