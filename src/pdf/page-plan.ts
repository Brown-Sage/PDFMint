export interface PlannedPage {
  id: string;
  sourceId: string;
  pageIndex: number;
  rotation: number;
}

interface SourcePageCount {
  id: string;
  pageCount: number;
}

export function createPagePlan(sources: SourcePageCount[]): PlannedPage[] {
  return sources.flatMap(({ id, pageCount }) =>
    Array.from({ length: pageCount }, (_, pageIndex) => planPage(id, pageIndex)),
  );
}

export function planPage(sourceId: string, pageIndex: number): PlannedPage {
  return { id: `${sourceId}:${pageIndex}`, sourceId, pageIndex, rotation: 0 };
}

export function rotatePages(pages: PlannedPage[], selected: ReadonlySet<string>): PlannedPage[] {
  return pages.map((page) => selected.has(page.id)
    ? { ...page, rotation: (page.rotation + 90) % 360 }
    : page);
}

/** Move selected items as a block, preserving their current order. */
export function moveItems<Item extends { id: string }>(
  items: Item[],
  selected: ReadonlySet<string>,
  targetIndex: number,
): Item[] {
  const moved = items.filter(({ id }) => selected.has(id));
  const rest = items.filter(({ id }) => !selected.has(id));
  const index = Math.min(Math.max(0, targetIndex), rest.length);
  return [...rest.slice(0, index), ...moved, ...rest.slice(index)];
}
