import { ArrowDown, ArrowUp, FileText, Plus, X } from "lucide-react";
import { allowItemDrop, DragHandle, readDraggedItem } from "./DragHandle";
import type { PdfWorkspace } from "./usePdfWorkspace";

interface SourceListProps {
  editor: PdfWorkspace;
  reorder: boolean;
  single: boolean;
  onChoose: () => void;
}

export function SourceList({ editor, reorder, single, onChoose }: SourceListProps) {
  const { sources, engine, job, moveSource, removeSource } = editor;
  const disabled = job !== null;
  const canDrag = reorder && sources.length > 1 && !disabled;

  return (
    <aside className="workspace-panel sources-panel" aria-labelledby="sources-heading">
      <div className="panel-title">
        <h2 id="sources-heading">Source files</h2>
        <span className="count">{sources.length}</span>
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
            {canDrag ? <DragHandle id={source.id} /> : <FileText size={19} aria-hidden="true" />}
            <div>
              <span title={source.file.name}>{source.file.name}</span>
              <small>{source.pageCount} {source.pageCount === 1 ? "page" : "pages"}</small>
            </div>
            <button
              className="icon-button"
              type="button"
              aria-label={`Remove ${source.file.name}`}
              disabled={disabled}
              onClick={() => removeSource(source)}
            >
              <X size={16} aria-hidden="true" />
            </button>
            {reorder && sources.length > 1 && (
              <div className="source-order">
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Move ${source.file.name} up`}
                  disabled={disabled || index === 0}
                  onClick={() => moveSource(source.id, index - 1)}
                >
                  <ArrowUp size={15} aria-hidden="true" />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Move ${source.file.name} down`}
                  disabled={disabled || index === sources.length - 1}
                  onClick={() => moveSource(source.id, index + 1)}
                >
                  <ArrowDown size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <button className="button button-secondary add-button" type="button" disabled={disabled || engine !== "ready"} onClick={onChoose}>
        <Plus size={17} aria-hidden="true" />
        {single ? "Add a PDF" : "Add PDFs"}
      </button>
      {reorder && sources.length === 1 && <p className="panel-note">Add one more PDF to merge.</p>}
    </aside>
  );
}
