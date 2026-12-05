export interface PageRange {
  start: number;
  end: number;
}

export function parseRange(input: string, pageCount: number): PageRange {
  const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(input.trim());
  if (!match) throw new Error("Use a page number or a range such as 2–5.");

  const start = Number(match[1]);
  const end = Number(match[2] ?? start);
  if (start < 1 || end < start || end > pageCount) {
    throw new Error(`Enter a range from 1 to ${pageCount}, with the first page before or equal to the last.`);
  }

  return { start, end };
}

export function rangeIndices({ start, end }: PageRange): number[] {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index - 1);
}

export function parseSelection(input: string, pageCount: number): number[] {
  if (!input.trim()) return [];

  const indices = new Set<number>();
  for (const part of input.split(",")) {
    for (const index of rangeIndices(parseRange(part, pageCount))) indices.add(index);
  }
  return [...indices].sort((left, right) => left - right);
}

export function formatSelection(indices: number[]): string {
  const ranges: PageRange[] = [];
  for (const index of indices) {
    const page = index + 1;
    const last = ranges.at(-1);
    if (last && last.end + 1 === page) {
      last.end = page;
    } else {
      ranges.push({ start: page, end: page });
    }
  }
  return ranges.map(({ start, end }) => start === end ? `${start}` : `${start}-${end}`).join(", ");
}
