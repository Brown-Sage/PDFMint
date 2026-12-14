import { useState, type ComponentType } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { tools, type Tool } from "../../app/tools";
import { ExtractTool } from "../extract/ExtractTool";
import type { DocumentToolProps } from "../document/EditOutput";
import { PdfToTextTool } from "../document/PdfToTextTool";
import { MergeTool } from "../merge/MergeTool";
import { OrganizeTool } from "../organize/OrganizeTool";
import { SplitTool } from "../split/SplitTool";
import { PageNumbersTool } from "../stamp/PageNumbersTool";
import { PdfDropZone } from "./PdfDropZone";
import { SourceList } from "./SourceList";
import type { PdfWorkspace } from "./usePdfWorkspace";

interface ToolWorkspaceProps {
  tool: Tool;
  editor: PdfWorkspace;
  panel?: ComponentType<DocumentToolProps>;
  onChoose: () => void;
}

export function ToolWorkspace({ tool, editor, panel: Panel, onChoose }: ToolWorkspaceProps) {
  const [sourceId, setSourceId] = useState("");
  const { title, single } = tools[tool];
  const { sources, job, errors, notice, addFiles, lockedFile } = editor;
  const source = sources.find(({ id }) => id === sourceId) ?? sources.at(-1);

  return (
    <>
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
          disabled={job !== null}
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
              {tool === "page-numbers" && <PageNumbersTool key={source.id} source={source} editor={editor} />}
              {tool === "pdf-to-text" && <PdfToTextTool key={source.id} source={source} editor={editor} />}
              {Panel && <Panel key={source.id} source={source} editor={editor} />}
            </section>
          )}
        </div>
      )}
    </>
  );
}
