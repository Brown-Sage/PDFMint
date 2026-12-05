import { GripVertical } from "lucide-react";
import type { DragEvent } from "react";

const dragType = "application/x-pdf-workbench-order";

export function DragHandle({ id }: { id: string }) {
  return (
    <span
      className="drag-handle"
      aria-hidden="true"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(dragType, id);
        event.dataTransfer.effectAllowed = "move";
      }}
    >
      <GripVertical size={17} />
    </span>
  );
}

export function allowItemDrop(event: DragEvent) {
  if (event.dataTransfer.types.includes(dragType)) event.preventDefault();
}

export function readDraggedItem(event: DragEvent): string {
  const id = event.dataTransfer.getData(dragType);
  if (id) event.preventDefault();
  return id;
}
