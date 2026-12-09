import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString } from "pdf-lib";

export interface Bookmark {
  id: string;
  title: string;
  depth: number;
  // Undefined keeps the original destination or action, including named destinations.
  page?: number;
  originalPage?: number;
  collapsed?: boolean;
}

function outline(document: PDFDocument) {
  const root = document.catalog.lookupMaybe(PDFName.of("Outlines"), PDFDict);
  const pageIndices = new Map(document.getPages().map((page, index) => [page.ref, index]));
  const entries: { entry: Bookmark; dict: PDFDict; ref: PDFRef }[] = [];
  const seen = new Set<PDFRef>();

  function visit(parent: PDFDict, depth: number) {
    let ref = parent.get(PDFName.of("First"));
    while (ref instanceof PDFRef && !seen.has(ref)) {
      seen.add(ref);
      const dict = document.context.lookupMaybe(ref, PDFDict);
      if (!dict) break;
      const title = dict.lookupMaybe(PDFName.of("Title"), PDFString, PDFHexString);
      const action = dict.lookupMaybe(PDFName.of("A"), PDFDict);
      const destination = dict.lookup(PDFName.of("Dest")) ?? action?.lookup(PDFName.of("D"));
      const target = destination instanceof PDFArray ? destination.get(0) : undefined;
      const originalPage = target instanceof PDFRef ? pageIndices.get(target) : undefined;
      entries.push({
        ref, dict,
        entry: {
          id: ref.tag, title: title?.decodeText() || "Untitled bookmark", depth, originalPage,
          collapsed: (dict.lookupMaybe(PDFName.of("Count"), PDFNumber)?.asNumber() ?? 0) < 0,
        },
      });
      visit(dict, depth + 1);
      ref = dict.get(PDFName.of("Next"));
    }
  }

  if (root) visit(root, 0);
  return entries;
}

export async function readBookmarks(file: File) {
  const document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  return outline(document).map(({ entry }) => entry);
}

export function writeBookmarks(document: PDFDocument, bookmarks: Bookmark[]) {
  const { context, catalog } = document;
  const old = outline(document);
  const existing = new Map(old.map(({ entry, dict }) => [entry.id, dict]));
  const oldRoot = catalog.get(PDFName.of("Outlines"));
  if (oldRoot instanceof PDFRef) context.delete(oldRoot);
  for (const { ref } of old) context.delete(ref);
  catalog.delete(PDFName.of("Outlines"));
  if (!bookmarks.length) return;

  const root = context.obj({ Type: "Outlines" });
  const rootRef = context.register(root);
  let index = 0;

  function writeLevel(parent: PDFDict, parentRef: PDFRef, depth: number): number {
    let previous: { node: PDFDict; ref: PDFRef } | undefined;
    let visibleCount = 0;
    while (bookmarks[index]?.depth === depth) {
      const entry = bookmarks[index++];
      const original = existing.get(entry.id);
      const node = context.obj({ Title: PDFHexString.fromText(entry.title), Parent: parentRef });
      const ref = context.register(node);
      const properties = entry.page === undefined ? ["C", "F", "Dest", "A"] : ["C", "F"];
      for (const property of properties) {
        const value = original?.get(PDFName.of(property));
        if (value) node.set(PDFName.of(property), value);
      }
      if (entry.page !== undefined) node.set(PDFName.of("Dest"), context.obj([document.getPage(entry.page).ref, "Fit"]));
      if (previous) {
        previous.node.set(PDFName.of("Next"), ref);
        node.set(PDFName.of("Prev"), previous.ref);
      } else {
        parent.set(PDFName.of("First"), ref);
      }
      previous = { node, ref };
      const children = writeLevel(node, ref, depth + 1);
      if (children) node.set(PDFName.of("Count"), PDFNumber.of(entry.collapsed ? -children : children));
      visibleCount += 1 + (entry.collapsed ? 0 : children);
    }
    if (previous) parent.set(PDFName.of("Last"), previous.ref);
    return visibleCount;
  }

  root.set(PDFName.of("Count"), PDFNumber.of(writeLevel(root, rootRef, 0)));
  if (index !== bookmarks.length) throw new Error("The bookmark hierarchy is invalid.");
  catalog.set(PDFName.of("Outlines"), rootRef);
}
