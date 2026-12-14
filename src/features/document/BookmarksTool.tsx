import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inspectBookmarks } from "../../pdf/export-client";
import type { Bookmark } from "../../pdf/pdf-bookmarks";
import { useEditHistory } from "../workspace/editHistory";
import { HistoryControls } from "../workspace/HistoryControls";
import { EditOutput, type DocumentToolProps } from "./EditOutput";
import { PagePicker, PagePreview } from "./PagePreview";
import { useDocumentDetails } from "./useDocumentDetails";

type BookmarkDraft = Bookmark & { target?: string };

function subtreeEnd(items: BookmarkDraft[], index: number) {
  let end = index + 1;
  while (end < items.length && items[end].depth > items[index].depth) end += 1;
  return end;
}

export function BookmarksTool({ source, editor }: DocumentToolProps) {
  const { details, failed } = useDocumentDetails(source.file, inspectBookmarks);
  const [draft, setDraft, history] = useEditHistory<BookmarkDraft[] | undefined>(undefined);
  const [page, setPage] = useState(0);
  const lastId = useRef(0);
  const items: BookmarkDraft[] = draft ?? details ?? [];
  const disabled = editor.job !== null || !details;

  function validPage(target: string) {
    const number = Number(target);
    return Number.isInteger(number) && number >= 1 && number <= source.pageCount;
  }

  function add(after?: number) {
    const item: BookmarkDraft = {
      id: `new-${++lastId.current}`, title: `Page ${page + 1}`, depth: after === undefined ? 0 : items[after].depth + 1,
      target: String(page + 1),
    };
    const next = [...items];
    next.splice(after === undefined ? items.length : subtreeEnd(items, after), 0, item);
    setDraft(next);
  }

  function update(index: number, changes: Partial<BookmarkDraft>) {
    setDraft(items.map((item, position) => position === index ? { ...item, ...changes } : item),
      `${items[index].id}:${changes.title === undefined ? "target" : "title"}`);
  }

  const valid = items.every(({ title, target, id }) => title.trim()
    && (target ? validPage(target) : !id.startsWith("new-")));
  const bookmarks = items.map(({ target, ...item }) => ({
    ...item, title: item.title.trim(), page: target ? Number(target) - 1 : undefined,
  }));

  return (
    <>
      <EditOutput title="Document outline" label="Download PDF with bookmarks" name="bookmarked.pdf" source={source} editor={editor}
        edit={draft && valid ? { kind: "bookmarks", bookmarks } : null} />
      {failed ? <p className="error-panel" role="alert">Could not read this PDF’s bookmarks.</p> : !details ? (
        <p className="job-status" role="status">Reading bookmarks…</p>
      ) : (
        <>
          <p className="panel-note">Rename bookmarks, point them to a different page, or add nested entries. Leave an existing destination blank to keep its original link.</p>
          <div className="document-toolbar">
            <Button type="button" variant="outline" disabled={disabled} onClick={() => add()}>Add bookmark for page {page + 1}</Button>
            {draft && <Button type="button" variant="outline" disabled={disabled} onClick={() => setDraft(undefined)}>Reset edits</Button>}
            <HistoryControls history={history} disabled={disabled} />
          </div>
          {!items.length && <p className="panel-note">There are no bookmarks in this outline.</p>}
          <ol className="bookmark-list">
            {items.map((item, index) => {
              const destination = item.target && validPage(item.target) ? Number(item.target) - 1 : item.originalPage;
              return (
                <li className="bookmark-row" key={item.id} style={{ marginInlineStart: Math.min(item.depth, 5) * 12 }}>
                  <Input aria-label={`Bookmark ${index + 1} title`} placeholder="Bookmark title" value={item.title}
                    disabled={disabled} aria-invalid={!item.title.trim()} onChange={(event) => update(index, { title: event.target.value })} />
                  <Input aria-label={`Bookmark ${index + 1} destination page`} className="w-24" type="number" min={1} max={source.pageCount}
                    placeholder={item.originalPage === undefined ? "Original" : String(item.originalPage + 1)}
                    value={item.target ?? ""} disabled={disabled}
                    aria-invalid={item.target ? !validPage(item.target) : item.id.startsWith("new-")}
                    onChange={(event) => update(index, { target: event.target.value })} />
                  <div className="bookmark-actions">
                    <Button size="sm" type="button" variant="outline" disabled={disabled || destination === undefined}
                      aria-label={`Preview bookmark ${index + 1}`} onClick={() => setPage(destination!)}>Preview</Button>
                    <Button size="sm" type="button" variant="outline" disabled={disabled}
                      aria-label={`Add child to bookmark ${index + 1}`} onClick={() => add(index)}>Add child</Button>
                    <Button size="sm" type="button" variant="ghost" disabled={disabled}
                      aria-label={`Remove bookmark ${index + 1} and its children`}
                      onClick={() => setDraft([...items.slice(0, index), ...items.slice(subtreeEnd(items, index))])}>Remove</Button>
                  </div>
                </li>
              );
            })}
          </ol>
          {!valid && <p className="field-error">Give each bookmark a title and enter a valid page for new or changed destinations.</p>}
          <PagePicker page={page} count={source.pageCount} onPage={setPage} disabled={disabled} />
          <PagePreview pdf={source.pdf} page={page} />
        </>
      )}
    </>
  );
}
