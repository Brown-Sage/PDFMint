import { useEffect, useRef, useState } from "react";
import { PasswordException, type PDFDocumentProxy } from "pdfjs-dist";
import { downloadFile } from "../../app/download";
import { exportPages, prepareExport } from "../../pdf/export-client";
import type { PdfOutput } from "../../pdf/export.service";
import { createPagePlan, moveItems, type PlannedPage } from "../../pdf/page-plan";
import { openPdf, preparePreview } from "../../pdf/preview.service";
import type { Tool } from "../../app/tools";
import type { PdfHandoff } from "./DownloadButton";
import { historyActions, initialHistory, recordEdit, stepHistory, type EditHistory } from "./editHistory";

export interface PreviewSource {
  id: string;
  file: File;
  pageCount: number;
  pdf: PDFDocumentProxy;
}

function sameOrder<T>(left: T[], right: T[]) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

// File lifetime is not undoable. Keep new files in every snapshot and drop
// removed files from both stacks before destroying their PDF.js handles.
function updateFiles<T>(history: EditHistory<T[]>, update: (items: T[]) => T[]): EditHistory<T[]> {
  const present = update(history.present);
  const revise = (stack: T[][]) => stack.map(update)
    .filter((items, index, all) => !sameOrder(items, all[index + 1] ?? present));
  return { present, past: revise(history.past), future: revise(history.future) };
}

const emptyWorkspace = { files: initialHistory<PreviewSource[]>([]), plan: initialHistory<PlannedPage[]>([]) };

function reorderFiles(current: typeof emptyWorkspace, files: EditHistory<PreviewSource[]>) {
  if (files === current.files) return current;
  const plan = current.plan.past.length ? current.plan : initialHistory(createPagePlan(files.present));
  return { files, plan };
}

export function usePdfWorkspace(onHandoff: PdfHandoff) {
  const [{ files, plan }, setData] = useState(emptyWorkspace);
  const sources = files.present;
  const pages = plan.present;
  const [engine, setEngine] = useState<"starting" | "ready" | "failed">("starting");
  const [job, setJob] = useState<"importing" | "exporting" | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [lockedFile, setLockedFile] = useState<File>();
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const lastSourceId = useRef(0);

  useEffect(() => {
    let active = true;
    Promise.all([preparePreview(), prepareExport()]).then(
      () => {
        if (active) setEngine("ready");
      },
      () => {
        if (active) setEngine("failed");
      },
    );
    return () => {
      active = false;
    };
  }, []);

  function clearDocuments() {
    setData(emptyWorkspace);
    for (const { pdf } of sources) void pdf.loadingTask.destroy().catch(() => undefined);
  }

  function clearFeedback() {
    setErrors([]);
    setLockedFile(undefined);
    setNotice("");
  }

  function startOver() {
    if (busy.current) return;
    clearDocuments();
    clearFeedback();
  }

  async function addFiles(files: File[], mode: "append" | "replace" = "append") {
    if (busy.current || engine !== "ready" || files.length === 0) return;

    busy.current = true;
    setJob("importing");
    clearFeedback();
    if (mode === "replace") clearDocuments();

    const imported: PreviewSource[] = [];
    const failures: string[] = [];

    try {
      for (const file of files) {
        try {
          const pdf = await openPdf(file);
          imported.push({
            id: String(++lastSourceId.current),
            file,
            pageCount: pdf.numPages,
            pdf,
          });
        } catch (error) {
          const isLocked = error instanceof PasswordException;
          if (isLocked) setLockedFile(file);
          const reason = isLocked
            ? "This PDF requires a password."
            : "Could not read this PDF. Check that it opens in a PDF viewer.";
          failures.push(`${file.name}: ${reason}`);
        }
      }

      if (imported.length > 0) {
        const addedPages = createPagePlan(imported);
        setData((current) => ({
          files: updateFiles(current.files, (items) => [...items, ...imported]),
          plan: updateFiles(current.plan, (items) => [...items, ...addedPages]),
        }));
        setNotice(`${imported.length} PDF${imported.length === 1 ? "" : "s"} added.`);
      }
      setErrors(failures);
    } finally {
      busy.current = false;
      setJob(null);
    }
  }

  function removeSource(source: PreviewSource) {
    if (busy.current) return;

    setData((current) => ({
      files: updateFiles(current.files, (items) => items.filter(({ id }) => id !== source.id)),
      plan: updateFiles(current.plan, (items) => items.filter(({ sourceId }) => sourceId !== source.id)),
    }));
    setNotice(`${source.file.name} removed.`);
    void source.pdf.loadingTask.destroy().catch(() => undefined);
  }

  function moveSource(id: string, position: number) {
    if (busy.current) return;
    setData((current) => {
      const reordered = moveItems(current.files.present, new Set([id]), position);
      if (sameOrder(reordered, current.files.present)) return current;
      return reorderFiles(current, recordEdit(current.files, reordered));
    });
  }

  function editPages(edit: (current: PlannedPage[]) => PlannedPage[]) {
    if (busy.current) return;
    setData((current) => {
      const updated = edit(current.plan.present);
      if (sameOrder(updated, current.plan.present)) return current;
      return { ...current, plan: recordEdit(current.plan, updated) };
    });
  }

  const pageHistory = historyActions(plan, (direction) => {
    if (!busy.current) setData((current) => ({ ...current, plan: stepHistory(current.plan, direction) }));
  });
  const fileHistory = historyActions(files, (direction) => {
    if (!busy.current) setData((current) => reorderFiles(current, stepHistory(current.files, direction)));
  });

  async function download(outputs: PdfOutput[], fileName: string, next?: Tool) {
    if (outputs.length === 0 || outputs.some(({ pages }) => pages.length === 0)) return;
    await downloadGenerated(fileName, async () => {
      const bytes = await exportPages({
        sources: sources.map(({ id, file }) => ({ id, file })),
        outputs,
      });
      return new Blob([bytes], { type: outputs.length === 1 ? "application/pdf" : "application/zip" });
    }, outputs.length === 1 ? next : undefined);
  }

  async function downloadGenerated(fileName: string, generate: () => Promise<Blob>, next?: Tool) {
    if (busy.current) return;
    busy.current = true;
    setJob("exporting");
    clearFeedback();

    try {
      const output = await generate();
      if (next) {
        onHandoff(next, new File([output], fileName, { type: "application/pdf" }));
      } else {
        downloadFile(output, fileName);
        setNotice("Download started.");
      }
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Could not export the PDF. Try again."]);
    } finally {
      busy.current = false;
      setJob(null);
    }
  }

  return {
    sources, pages, engine, job, errors, notice, lockedFile,
    pageHistory, fileHistory,
    addFiles, removeSource, moveSource, editPages, download, downloadGenerated, startOver,
    unlock: (file: File) => onHandoff("unlock", file),
  };
}

export type PdfWorkspace = ReturnType<typeof usePdfWorkspace>;
