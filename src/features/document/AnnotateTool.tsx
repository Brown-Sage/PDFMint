import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { rectangle, type PageRect, type Point } from "../../pdf/page-geometry";
import type { Annotation } from "../../pdf/pdf-annotations";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { DrawingSurface, InkPreview, rectStyle } from "./DrawingSurface";
import { EditOutput, type DocumentToolProps } from "./EditOutput";
import { PagePicker, PagePreview } from "./PagePreview";
import { SelectablePageText } from "./SelectablePageText";

const descriptions = {
  highlight: "Drag across an area of the page to highlight it.",
  text: "Select text on the page, then choose Highlight selection.",
  note: "Enter a note, then click where it belongs. Press Enter on the preview to place it in the center.",
  ink: "Draw on the page with your mouse, pen, or finger.",
};

export function AnnotateTool({ source, editor }: DocumentToolProps) {
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState<keyof typeof descriptions>("highlight");
  const [text, setText] = useState("");
  const [annotations, setAnnotations, history] = useEditHistory<Annotation[]>([]);
  const [selection, setSelection] = useState<PageRect[]>([]);
  const disabled = editor.job !== null;
  const onPage = annotations.filter((annotation) => annotation.page === page);

  function add(points: Point[]) {
    if (mode === "note" && text.trim()) {
      setAnnotations((marks) => [...marks, { kind: "note", page, at: points[0], text: text.trim() }]);
      setText("");
    } else if (mode === "ink" && points.some((point) => point.x !== points[0].x || point.y !== points[0].y)) {
      setAnnotations((marks) => [...marks, { kind: "ink", page, points }]);
    } else if (mode === "highlight") {
      const area = rectangle(points[0], points.at(-1)!);
      if (area.width >= 0.003 && area.height >= 0.003) addHighlight([area]);
    }
  }

  function addHighlight(areas: PageRect[]) {
    setAnnotations((marks) => [...marks, { kind: "highlight", page, areas }]);
    setSelection([]);
  }

  const ink = onPage.flatMap((mark) => mark.kind === "ink" ? [mark.points] : []);
  const existingMarks = onPage.map((mark, index) => mark.kind === "highlight"
    ? mark.areas.map((area, position) => <span key={`${index}-${position}`} className="annotation-highlight" style={rectStyle(area)} />)
    : mark.kind === "note" ? <span key={index} className="annotation-note" title={mark.text}
      style={{ left: `${mark.at.x * 100}%`, top: `${mark.at.y * 100}%` }}>●</span> : null);

  return (
    <>
      <EditOutput title="Markup tools" label="Download annotated PDF" name="annotated.pdf" source={source} editor={editor}
        edit={annotations.length ? { kind: "annotate", annotations } : null} />
      <div className="document-toolbar">
        <label className="inline-field">Markup
          <NativeSelect value={mode} disabled={disabled} onChange={(event) => {
            setMode(event.target.value as keyof typeof descriptions);
            setSelection([]);
          }}>
            <option value="highlight">Highlight area</option>
            <option value="text">Highlight text</option>
            <option value="note">Note</option>
            <option value="ink">Draw</option>
          </NativeSelect>
        </label>
        {mode === "text" && <Button type="button" variant="outline" disabled={disabled || !selection.length} onClick={() => {
          addHighlight(selection);
          window.getSelection()?.removeAllRanges();
        }}>Highlight selection</Button>}
        <HistoryControls history={history} disabled={disabled} />
        <span className="panel-note">{annotations.length} {annotations.length === 1 ? "mark" : "marks"}</span>
      </div>
      <p className="panel-note">{descriptions[mode]}</p>
      {mode === "note" && <textarea className="document-textarea" aria-label="Note text" maxLength={1000} rows={2}
        placeholder="Write your note" value={text} disabled={disabled} onChange={(event) => setText(event.target.value)} />}
      <PagePicker page={page} count={source.pageCount} onPage={(next) => { setPage(next); setSelection([]); }} disabled={disabled} />
      <PagePreview pdf={source.pdf} page={page}>
        {mode === "text" ? (
          <>
            {existingMarks}
            <InkPreview strokes={ink} />
            <SelectablePageText pdf={source.pdf} page={page} onSelect={setSelection} />
          </>
        ) : <DrawingSurface key={mode} label={`Place ${mode} on page ${page + 1}`}
          mode={mode === "note" ? "point" : mode === "highlight" ? "rectangle" : "ink"}
          disabled={disabled || (mode === "note" && !text.trim())} onDraw={add}>
          {(draft) => <>
            {existingMarks}
            {mode === "highlight" && draft.length > 1
              && <span className="annotation-highlight" style={rectStyle(rectangle(draft[0], draft.at(-1)!))} />}
            <InkPreview strokes={mode === "ink" && draft.length ? [...ink, draft] : ink} />
          </>}
        </DrawingSurface>}
      </PagePreview>
      {onPage.some((mark) => mark.kind === "note") && (
        <ul className="document-note-list" aria-label={`Notes on page ${page + 1}`}>
          {onPage.flatMap((mark, index) => mark.kind === "note" ? [<li key={index}>{mark.text}</li>] : [])}
        </ul>
      )}
    </>
  );
}
