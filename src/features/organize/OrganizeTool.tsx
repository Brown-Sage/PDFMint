import { RotateCw, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { moveItems, rotatePages } from "../../pdf/page-plan";
import { DownloadButton, pageCountLabel } from "../workspace/DownloadButton";
import { PageGrid } from "../workspace/PageGrid";
import type { PdfWorkspace } from "../workspace/usePdfWorkspace";

export function OrganizeTool({ editor }: { editor: PdfWorkspace }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [position, setPosition] = useState("");
  const { pages, sources, job, canUndo, editPages, undo, download } = editor;
  const activeSelection = new Set(pages.filter(({ id }) => selected.has(id)).map(({ id }) => id));
  const locked = job !== null;
  const canEditSelection = activeSelection.size > 0 && !locked;
  const lastPosition = pages.length - activeSelection.size + 1;
  const positionNumber = Number(position);
  const canMove = canEditSelection && Number.isInteger(positionNumber)
    && positionNumber >= 1 && positionNumber <= lastPosition;

  function togglePage(id: string) {
    const next = new Set(activeSelection);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  return (
    <section className="workspace-panel pages-panel" aria-labelledby="output-heading">
      <div className="panel-title panel-heading">
        <h2 id="output-heading">Output pages <Badge variant="secondary">{pages.length}</Badge></h2>
        <DownloadButton
          label={`Download PDF · ${pageCountLabel(pages.length)}`}
          disabled={locked || pages.length === 0}
          handoff="pdf"
          onClick={(next) => void download([{ name: "organized.pdf", pages }], "organized.pdf", next)}
        />
      </div>
      <div className="editor-toolbar page-actions" aria-label="Page actions" role="group" data-selected={activeSelection.size > 0}>
        <p className="panel-note" role="status">
          {activeSelection.size > 0
            ? `${pageCountLabel(activeSelection.size)} selected. Move to position 1–${lastPosition}.`
            : "Drag pages to reorder, or select pages to move, rotate, or remove them."}
        </p>
        <Button variant="outline" type="button" disabled={!canEditSelection}
          onClick={() => editPages((current) => rotatePages(current, activeSelection))}>
          <RotateCw size={15} aria-hidden="true" /> Rotate 90°
        </Button>
        <Button variant="outline" type="button" disabled={!canEditSelection}
          onClick={() => {
            editPages((current) => current.filter(({ id }) => !activeSelection.has(id)));
            setSelected(new Set());
          }}>
          <Trash2 size={15} aria-hidden="true" /> Remove from output
        </Button>
        <form className="move-form" onSubmit={(event) => {
          event.preventDefault();
          if (!canMove) return;
          editPages((current) => moveItems(current, activeSelection, positionNumber - 1));
          setPosition("");
        }}>
          <Input
            className="w-20"
            aria-label="Move to output position"
            type="number"
            min={1}
            max={lastPosition}
            value={position}
            disabled={!canEditSelection}
            onChange={(event) => setPosition(event.target.value)}
          />
          <Button variant="outline" type="submit" disabled={!canMove}>Move to</Button>
        </form>
        {canUndo && (
          <Button className="undo-action" variant="ghost" type="button" disabled={locked} onClick={undo}>
            <Undo2 size={15} aria-hidden="true" /> Undo
          </Button>
        )}
      </div>
      {pages.length === 0 ? (
        <p className="empty-note">There are no pages in the output. Undo a removal or add another PDF.</p>
      ) : (
        <PageGrid
          pages={pages}
          sources={sources}
          selected={activeSelection}
          disabled={locked}
          onToggle={togglePage}
          onMove={(id, index) => editPages((current) => moveItems(current, new Set([id]), index))}
        />
      )}
    </section>
  );
}
