import { Redo2, Undo2 } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import type { historyActions, Direction } from "./editHistory";

interface HistoryProps {
  history: ReturnType<typeof historyActions>;
  disabled: boolean;
  onStep?: () => void;
}

export function HistoryControls({ history, disabled, onStep }: HistoryProps) {
  const { canUndo, canRedo, step } = history;
  function apply(direction: Direction) {
    step(direction);
    onStep?.();
  }

  useEffect(() => {
    if (disabled || (!canUndo && !canRedo)) return;
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches("input, textarea, select"))) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const redo = event.shiftKey || key === "y";
      if (redo ? !canRedo : !canUndo) return;
      event.preventDefault();
      apply(redo ? "redo" : "undo");
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  if (!canUndo && !canRedo) return null;
  return (
    <div className="history-controls" role="group" aria-label="Edit history">
      <Button variant="ghost" size="sm" type="button" disabled={disabled || !canUndo} onClick={() => apply("undo")}
        aria-keyshortcuts="Control+z Meta+z"><Undo2 aria-hidden="true" /> Undo</Button>
      <Button variant="ghost" size="sm" type="button" disabled={disabled || !canRedo} onClick={() => apply("redo")}
        aria-keyshortcuts="Control+Shift+z Meta+Shift+z Control+y"><Redo2 aria-hidden="true" /> Redo</Button>
    </div>
  );
}
