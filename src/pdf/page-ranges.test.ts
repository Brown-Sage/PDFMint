import { describe, expect, it } from "vitest";
import { formatSelection, parseRange, parseSelection, rangeIndices } from "./page-ranges";

describe("PDF page ranges", () => {
  it("turns a one-based range into zero-based page indices", () => {
    expect(rangeIndices(parseRange("2 – 4", 5))).toEqual([1, 2, 3]);
    expect(rangeIndices(parseRange("5", 5))).toEqual([4]);
  });

  it.each(["0", "4-2", "1-6", "2.5", "3-", "1,2"])("rejects an invalid single range: %s", (text) => {
    expect(() => parseRange(text, 5)).toThrow();
  });

  it("deduplicates and sorts extract selections in source order", () => {
    expect(parseSelection("5, 1-3, 3, 2", 5)).toEqual([0, 1, 2, 4]);
    expect(parseSelection(" ", 5)).toEqual([]);
    expect(() => parseSelection("1,", 5)).toThrow();
  });

  it("formats selection changes from the thumbnail controls", () => {
    expect(formatSelection([0, 1, 3, 4, 5, 7])).toBe("1-2, 4-6, 8");
  });
});
