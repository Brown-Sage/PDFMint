import { ArrowDown, ArrowUp, FileText, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { allowItemDrop, DragHandle, readDraggedItem } from "./DragHandle";
import type { PdfWorkspace } from "./usePdfWorkspace";

interface SourceListProps {
  editor: PdfWorkspace;
  reorder: boolean;
  single: boolean;
  onChoose: () => void;
}

export function SourceList({ editor, reorder, single, onChoose }: SourceListProps) {
  const { sources, engine, job, moveSource, removeSource, startOver } = editor;
  const disabled = job !== null;
  const canDrag = reorder && sources.length > 1 && !disabled;

  return (
    <aside className="workspace-panel sources-panel" aria-labelledby="sources-heading">
      <div className="panel-title">
        <h2 id="sources-heading">Source files</h2>
        <Badge variant="secondary">{sources.length}</Badge>
      </div>
      <ol className="source-list">
        {sources.map((source, index) => (
          <li
            className="source-item"
            key={source.id}
            onDragOver={canDrag ? allowItemDrop : undefined}
            onDrop={canDrag ? (event) => {
              const id = readDraggedItem(event);
              if (sources.some((item) => item.id === id)) moveSource(id, index);
            } : undefined}
          >
            {canDrag ? <DragHandle id={source.id} /> : <span className="source-icon"><FileText size={17} aria-hidden="true" /></span>}
            <div>
              <span title={source.file.name}>{source.file.name}</span>
              <small>{source.pageCount} {source.pageCount === 1 ? "page" : "pages"}</small>
            </div>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label={`Remove ${source.file.name}`}
              disabled={disabled}
              onClick={() => removeSource(source)}
            >
              <X size={16} aria-hidden="true" />
            </Button>
            {reorder && sources.length > 1 && (
              <div className="source-order">
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label={`Move ${source.file.name} up`}
                  disabled={disabled || index === 0}
                  onClick={() => moveSource(source.id, index - 1)}
                >
                  <ArrowUp size={15} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label={`Move ${source.file.name} down`}
                  disabled={disabled || index === sources.length - 1}
                  onClick={() => moveSource(source.id, index + 1)}
                >
                  <ArrowDown size={15} aria-hidden="true" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="source-actions">
        <Button variant="outline" className="w-full" type="button" disabled={disabled || engine !== "ready"} onClick={onChoose}>
          <Plus size={17} aria-hidden="true" />
          {single ? "Add a PDF" : "Add PDFs"}
        </Button>
        <Button variant="ghost" type="button" disabled={disabled} onClick={startOver}>
          Start over
        </Button>
      </div>
      {reorder && sources.length === 1 && <p className="panel-note">Add one more PDF to merge.</p>}
    </aside>
  );
}
