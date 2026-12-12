import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { describe, expect, it } from "vitest";
import type { RedactionSuggestion } from "./redaction-detection";
import { scanSuggestions, textSuggestions } from "./redaction-layout";

const view = { width: 1000, height: 240, transform: [1, 0, 0, -1, 0, 240] };
const styles = { fixed: { fontFamily: "monospace", ascent: 0.8, descent: -0.2, vertical: false } };

function run(str: string, x = 20, y = 150): TextItem {
  return {
    str, transform: [10, 0, 0, 10, x, y], width: str.length * 6, height: 10,
    fontName: "fixed", dir: "ltr", hasEOL: false,
  };
}

function detect(items: TextItem[], viewport = view) {
  const results: RedactionSuggestion[] = [];
  textSuggestions(results, 2, viewport, { items, styles, lang: "en" });
  return results;
}

describe("sensitive information suggestions", () => {
  it("returns only labeled review areas, in reading order", () => {
    const text = "a+b@dept.example.org, +91 98765 43210; ABCDE1234F; 4111-1111-1111-1111; 2345 6789 0124.";
    const results = detect([run(text)]);
    expect(results).toEqual(["Email", "Phone", "PAN", "Card", "Aadhaar"].map((label) => ({
      label, page: 2, areas: [{ x: expect.any(Number), y: expect.any(Number), width: expect.any(Number), height: expect.any(Number) }],
    })));
  });

  it.each(["9876543210", "98765 43210", "(212) 555-0123", "202.555.0198", "+1 (415) 555-0199", "+44 20 7946 0958"])(
    "recognizes common phone format %s", (text) => {
      expect(detect([run(text)]).map(({ label }) => label)).toEqual(["Phone"]);
    });

  it("recognizes odd-length Luhn numbers and ungrouped Verhoeff IDs", () => {
    const results = detect([run("378282246310005, 234567890124")]);
    expect(results.map(({ label }) => label)).toEqual(["Card", "Aadhaar"]);
  });

  it.each([
    "4111 1111 1111 1112", "378282246310006", "0000 0000 0000 0000", "2345-6789-0125", "123456789010",
    "xABCDE1234F", "ABCDE1234FF", "x9876543210", "no@domain", "a..b@test.net", "192.168.100.1",
    "4111 1111 1111 1111 2222", "234567890124 212-555-0199", "98765 43210 99",
  ])("does not suggest invalid or embedded values in %s", (text) => {
    expect(detect([run(text)])).toEqual([]);
  });

  it("does not extract a valid suffix from a very long numeric field", () => {
    expect(detect([run("99-".repeat(20_000) + "4111111111111111")])).toEqual([]);
  });

  it("keeps a PAN-shaped email local part inside one suggestion", () => {
    expect(detect([run("ABCDE1234F@example.test")]).map(({ label }) => label)).toEqual(["Email"]);
  });
});

describe("suggestion layout", () => {
  it("groups adjacent fragments without covering surrounding words in the first and last runs", () => {
    const results = detect([run("Owner: a@"), run("example.", 74), run("org public", 123)]);
    expect(results.map(({ label }) => label)).toEqual(["Email"]);
    const { areas } = results[0];
    expect(areas).toHaveLength(3);
    expect(areas[0].x * view.width).toBeGreaterThan(55);
    expect(areas[0].x * view.width).toBeLessThanOrEqual(62);
    const right = (areas[2].x + areas[2].width) * view.width;
    expect(right).toBeGreaterThanOrEqual(141);
    expect(right).toBeLessThan(147);
  });

  it("checks numeric fields across whitespace items before accepting any fragment", () => {
    const fragments = [run("4111"), run(" ", 44), run("1111", 50), run("1111", 80), run("1111", 110)];
    expect(detect(fragments).map(({ label }) => label)).toEqual(["Card"]);
    expect(detect([...fragments, run("1111", 140)])).toEqual([]);
  });

  it("does not splice lines, columns or explicit breaks", () => {
    expect(detect([run("a@"), run("example.org", 32, 130)])).toEqual([]);
    expect(detect([run("a@"), run("example.org", 400)])).toEqual([]);
    expect(detect([{ ...run("a@"), hasEOL: true }, run("example.org", 32)])).toEqual([]);
  });

  it("projects a cropped, rotated and scaled baseline onto the rounded preview canvas", () => {
    const rotated = { width: 200.5, height: 320.5, transform: [0, 2, 2, 0, -60, -40] };
    const [{ areas: [area] }] = detect([run("ABCDE1234F", 40, 70)], rotated);
    // At 90 degrees this baseline goes from (80, 40) to (80, 160).
    expect(area.x * 201).toBeCloseTo(74);
    expect((area.x + area.width) * 201).toBeCloseTo(98);
    expect(area.y * 321).toBeCloseTo(36);
    expect((area.y + area.height) * 321).toBeCloseTo(164);
  });

  it("clips to the visible page and drops wholly off-page matches", () => {
    const results = detect([run("ABCDE1234F", -4), run("a@example.org", 1100)]);
    expect(results).toHaveLength(1);
    expect(results[0].areas[0].x).toBe(0);
  });

  it("maps OCR word boxes from their own raster scale and excludes adjacent words", () => {
    const results: RedactionSuggestion[] = [];
    scanSuggestions(results, 4, { width: 400.5, height: 220.5 }, { width: 801, height: 441 }, [{
      baseline: { x0: 10, y0: 117, x1: 320, y1: 117 },
      words: [
        { text: "Email:", bbox: { x0: 10, y0: 100, x1: 70, y1: 120 } },
        { text: "me@", bbox: { x0: 80, y0: 100, x1: 120, y1: 120 } },
        { text: "example.org", bbox: { x0: 126, y0: 100, x1: 240, y1: 120 } },
        { text: "public", bbox: { x0: 250, y0: 100, x1: 320, y1: 120 } },
      ],
    }]);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ page: 4, label: "Email" });
    const [first, last] = results[0].areas;
    expect(first.x * 401).toBeCloseTo(39);
    expect(first.y * 221).toBeCloseTo(49);
    expect((last.x + last.width) * 401).toBeCloseTo(121);
  });
});
