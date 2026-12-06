import { Checkbox } from "@/components/ui/checkbox";
import type { PlannedPage } from "../../pdf/page-plan";
import { allowItemDrop, DragHandle, readDraggedItem } from "./DragHandle";
import { PdfThumbnail } from "./PdfThumbnail";
import type { PreviewSource } from "./usePdfWorkspace";

interface PageGridProps {
  pages: PlannedPage[];
  sources: PreviewSource[];
  selected?: ReadonlySet<string>;
  disabled?: boolean;
  onToggle?: (id: string) => void;
  onMove?: (id: string, position: number) => void;
}

export function PageGrid({ pages, sources, selected, disabled, onToggle, onMove }: PageGridProps) {
  const sourcesById = new Map(sources.map((source) => [source.id, source]));

  return (
    <div className="thumbnail-grid">
      {pages.map(({ id, sourceId, pageIndex, rotation }, index) => {
        const source = sourcesById.get(sourceId)!;
        return (
          <div
            key={id}
            className="page-card"
            data-selected={selected?.has(id) ?? false}
            onDragOver={onMove && !disabled ? allowItemDrop : undefined}
            onDrop={onMove && !disabled ? (event) => {
              const dragged = readDraggedItem(event);
              if (pages.some((page) => page.id === dragged)) onMove(dragged, index);
            } : undefined}
          >
            {(onToggle || onMove) && (
              <div className="page-controls">
                {onToggle && (
                  <Checkbox
                    aria-label={`Select page ${pageIndex + 1} of ${source.file.name}`}
                    checked={selected?.has(id) ?? false}
                    disabled={disabled}
                    onCheckedChange={() => onToggle(id)}
                  />
                )}
                {onMove && !disabled && <DragHandle id={id} />}
              </div>
            )}
            <PdfThumbnail
              pdf={source.pdf}
              fileName={source.file.name}
              sourcePage={pageIndex + 1}
              outputPage={index + 1}
              rotation={rotation}
            />
          </div>
        );
      })}
    </div>
  );
}
