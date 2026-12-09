import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { PageRect, Point } from "../../pdf/page-geometry";

function pointerPoint(event: PointerEvent<HTMLDivElement>): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
    y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
  };
}

export function DrawingSurface({ label, disabled, mode, onDraw, children, className }: {
  label: string;
  disabled: boolean;
  mode: "point" | "rectangle" | "ink";
  onDraw: (points: Point[]) => void;
  children?: (draft: Point[]) => ReactNode;
  className?: string;
}) {
  const pointer = useRef<number | null>(null);
  const points = useRef<Point[]>([]);
  const [draft, setDraft] = useState<Point[]>([]);

  function clear() {
    pointer.current = null;
    points.current = [];
    setDraft([]);
  }

  function track(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== event.pointerId || disabled) return;
    const point = pointerPoint(event);
    points.current = mode === "rectangle" ? [points.current[0], point] : [...points.current, point];
    setDraft(points.current);
  }

  return (
    <div className={className ?? "drawing-overlay"} aria-label={label}
      role={mode === "point" ? "button" : "group"} tabIndex={mode === "point" && !disabled ? 0 : undefined}
      aria-disabled={disabled} data-disabled={disabled}
      onKeyDown={(event) => {
        if (mode !== "point" || disabled || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onDraw([{ x: 0.5, y: 0.5 }]);
      }}
      onPointerDown={(event) => {
        if (disabled || !event.isPrimary || event.button !== 0 || pointer.current !== null) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        points.current = [pointerPoint(event)];
        setDraft(points.current);
      }}
      onPointerMove={(event) => { if (mode !== "point") track(event); }}
      onPointerUp={(event) => {
        if (pointer.current !== event.pointerId) return;
        if (!disabled) {
          if (mode === "point") onDraw([pointerPoint(event)]);
          else {
            track(event);
            onDraw(points.current);
          }
        }
        clear();
      }}
      onLostPointerCapture={clear} onPointerCancel={clear}>
      {children?.(draft)}
    </div>
  );
}

export function rectStyle({ x, y, width, height }: PageRect) {
  return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` };
}

export function InkPreview({ strokes }: { strokes: Point[][] }) {
  return (
    <svg className="ink-preview" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {strokes.map((points, index) => <polyline key={index} points={points.map(({ x, y }) => `${x * 100},${y * 100}`).join(" ")}
        vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}
