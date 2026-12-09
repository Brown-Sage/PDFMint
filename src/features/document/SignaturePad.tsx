import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Point } from "../../pdf/page-geometry";
import { DrawingSurface, InkPreview } from "./DrawingSurface";

function renderSignature(text: string, strokes: Point[][]) {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 240;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not render the signature.");
  context.fillStyle = "#192335";
  context.strokeStyle = context.fillStyle;
  if (text) {
    context.font = "italic 112px cursive";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 360, 120, 680);
  } else {
    context.lineWidth = 5;
    context.lineCap = "round";
    context.lineJoin = "round";
    const [left, top, right, bottom] = strokes.flat().reduce(([left, top, right, bottom], { x, y }) => [
      Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y),
    ], [Infinity, Infinity, -Infinity, -Infinity]);
    const width = (right - left) * 720;
    const height = (bottom - top) * 240;
    const scale = Math.min(680 / Math.max(1, width), 200 / Math.max(1, height));
    for (const points of strokes) {
      context.beginPath();
      points.forEach(({ x, y }, index) => {
        const px = (720 - width * scale) / 2 + (x - left) * 720 * scale;
        const py = (240 - height * scale) / 2 + (y - top) * 240 * scale;
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.stroke();
    }
  }
  return canvas.toDataURL("image/png");
}

export function SignaturePad({ disabled, onUse }: { disabled: boolean; onUse: (png: string) => void }) {
  const [mode, setMode] = useState("type");
  const [text, setText] = useState("");
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [error, setError] = useState("");
  const ready = mode === "type" ? Boolean(text.trim()) : strokes.length > 0;
  return (
    <>
      <div className="document-toolbar">
        <label className="inline-field">Signature style
          <NativeSelect value={mode} disabled={disabled} onChange={(event) => setMode(event.target.value)}>
            <option value="type">Type</option>
            <option value="draw">Draw</option>
          </NativeSelect>
        </label>
        {mode === "type" && <Input className="w-56" aria-label="Signature text" value={text}
          placeholder="Type your name" maxLength={80} disabled={disabled} onChange={(event) => setText(event.target.value)} />}
        <Button variant="outline" type="button" disabled={disabled || !ready} onClick={() => {
          try {
            onUse(renderSignature(mode === "type" ? text.trim() : "", strokes));
            setError("");
          } catch {
            setError("Could not render the signature. Try again.");
          }
        }}>Use signature</Button>
        {mode === "draw" && <Button variant="ghost" type="button" disabled={disabled || !strokes.length}
          onClick={() => setStrokes([])}>Clear drawing</Button>}
      </div>
      {mode === "draw" && <DrawingSurface className="signature-pad" label="Draw your signature" disabled={disabled} mode="ink"
        onDraw={(points) => {
          if (points.some((point) => point.x !== points[0].x || point.y !== points[0].y)) {
            setStrokes((current) => [...current, points]);
          }
        }}>
        {(draft) => <>
          {!strokes.length && !draft.length && <span>Draw your signature here</span>}
          <InkPreview strokes={draft.length ? [...strokes, draft] : strokes} />
        </>}
      </DrawingSurface>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </>
  );
}
