import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { tools, type Tool } from "../../app/tools";
import { ExtractTool } from "../extract/ExtractTool";
import { AnnotateTool } from "../document/AnnotateTool";
import { BookmarksTool } from "../document/BookmarksTool";
import { CropTool } from "../document/CropTool";
import { FillAndSignTool } from "../document/FillAndSignTool";
import { MetadataTool } from "../document/MetadataTool";
import { OcrTool } from "../document/OcrTool";
import { PdfToTextTool } from "../document/PdfToTextTool";
import { RedactTool } from "../document/RedactTool";
import { ReplaceTool } from "../document/ReplaceTool";
import { PdfToImagesTool } from "../images/PdfToImagesTool";
import { MergeTool } from "../merge/MergeTool";
import { OrganizeTool } from "../organize/OrganizeTool";
import { SplitTool } from "../split/SplitTool";
import { PageNumbersTool } from "../stamp/PageNumbersTool";
import { WatermarkTool } from "../stamp/WatermarkTool";
import { PdfDropZone } from "./PdfDropZone";
import { SourceList } from "./SourceList";
import { ToolFrame } from "./ToolFrame";
import type { PdfWorkspace } from "./usePdfWorkspace";

interface ToolWorkspaceProps {
  tool: Tool;
  editor: PdfWorkspace;
  importStatus?: string;
  onChoose: () => void;
}

export function ToolWorkspace({ tool, editor, importStatus, onChoose }: ToolWorkspaceProps) {
  const [sourceId, setSourceId] = useState("");
  const { title, description, single } = tools[tool];
  const { sources, engine, job, errors, notice, addFiles, lockedFile } = editor;
  const source = sources.find(({ id }) => id === sourceId) ?? sources.at(-1);

  return (
    <ToolFrame tool={tool}>
      {errors.length > 0 && (
        <div className="error-panel" role="alert">
          <ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
          {(tool === "ocr" || tool === "redact" || tool === "replace") && lockedFile && (
            <Button variant="outline" type="button" onClick={() => editor.unlock(lockedFile)}>Unlock PDF</Button>
          )}
        </div>
      )}
      <p className="job-status workspace-status" role="status">
        {job === "importing" ? "Reading PDFs…" : job === "exporting" ? "Preparing your download…" : notice}
      </p>

      {sources.length === 0 ? (
        <PdfDropZone
          single={single}
          disabled={engine !== "ready" || job !== null}
          status={importStatus}
          onChoose={onChoose}
          onDrop={(files) => void addFiles(files)}
        />
      ) : (
        <div className="workspace-layout">
          <SourceList editor={editor} single={single} reorder={tool === "merge"} onChoose={onChoose} />
          {tool === "merge" && <MergeTool editor={editor} />}
          {tool === "organize" && <OrganizeTool editor={editor} />}
          {single && source && (
            <section className="workspace-panel pages-panel" aria-label={title}>
              {sources.length > 1 && (
                <label className="source-picker">
                  Open PDF
                  <NativeSelect value={source.id} disabled={job !== null}
                    onChange={(event) => setSourceId(event.target.value)}>
                    {sources.map(({ id, file }) => <option key={id} value={id}>{file.name}</option>)}
                  </NativeSelect>
                </label>
              )}
              {tool === "split" && <SplitTool key={source.id} source={source} editor={editor} />}
              {tool === "extract" && <ExtractTool key={source.id} source={source} editor={editor} />}
              {tool === "pdf-to-images" && <PdfToImagesTool key={source.id} source={source} editor={editor} />}
              {tool === "watermark" && <WatermarkTool key={source.id} source={source} editor={editor} />}
              {tool === "page-numbers" && <PageNumbersTool key={source.id} source={source} editor={editor} />}
              {tool === "pdf-to-text" && <PdfToTextTool key={source.id} source={source} editor={editor} />}
              {tool === "ocr" && <OcrTool key={source.id} source={source} editor={editor} />}
              {tool === "redact" && <RedactTool key={source.id} source={source} editor={editor} />}
              {tool === "replace" && <ReplaceTool key={source.id} source={source} editor={editor} />}
              {tool === "crop" && <CropTool key={source.id} source={source} editor={editor} />}
              {tool === "annotate" && <AnnotateTool key={source.id} source={source} editor={editor} />}
              {tool === "bookmarks" && <BookmarksTool key={source.id} source={source} editor={editor} />}
              {tool === "metadata" && <MetadataTool key={source.id} source={source} editor={editor} />}
              {tool === "fill-and-sign" && <FillAndSignTool key={source.id} source={source} editor={editor} />}
            </section>
          )}
        </div>
      )}
    </ToolFrame>
  );
}
