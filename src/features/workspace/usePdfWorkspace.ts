import { useEffect, useRef, useState } from "react";
import { PasswordException, type PDFDocumentProxy } from "pdfjs-dist";
import { downloadFile } from "../../app/download";
import { exportPages, prepareExport } from "../../pdf/export-client";
import type { PdfOutput } from "../../pdf/export.service";
import { createPagePlan, moveItems, type PlannedPage } from "../../pdf/page-plan";
import { openPdf, preparePreview } from "../../pdf/preview.service";
import type { Tool } from "../../app/tools";
import type { PdfHandoff } from "./DownloadButton";

export interface PreviewSource {
  id: string;
  file: File;
  pageCount: number;
  pdf: PDFDocumentProxy;
}

interface WorkspaceData {
  sources: PreviewSource[];
  pages: PlannedPage[];
  history: PlannedPage[][];
}

function samePlan(left: PlannedPage[], right: PlannedPage[]) {
  return left.length === right.length && left.every((page, index) => page === right[index]);
}

const emptyWorkspace: WorkspaceData = { sources: [], pages: [], history: [] };

export function usePdfWorkspace(onHandoff: PdfHandoff) {
  const [{ sources, pages, history }, setData] = useState(emptyWorkspace);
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
          sources: [...current.sources, ...imported],
          pages: [...current.pages, ...addedPages],
          history: current.history.map((previous) => [...previous, ...addedPages]),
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

    const remainingPages = (plan: PlannedPage[]) => plan.filter(({ sourceId }) => sourceId !== source.id);
    setData((current) => {
      const pages = remainingPages(current.pages);
      return {
        sources: current.sources.filter(({ id }) => id !== source.id),
        pages,
        history: current.history.map(remainingPages)
          .filter((plan, index, history) => !samePlan(plan, history[index + 1] ?? pages)),
      };
    });
    setNotice(`${source.file.name} removed.`);
    void source.pdf.loadingTask.destroy().catch(() => undefined);
  }

  function moveSource(id: string, position: number) {
    if (busy.current) return;
    setData((current) => {
      const reordered = moveItems(current.sources, new Set([id]), position);
      return {
        ...current,
        sources: reordered,
        pages: current.history.length === 0 ? createPagePlan(reordered) : current.pages,
      };
    });
  }

  function editPages(edit: (current: PlannedPage[]) => PlannedPage[]) {
    if (busy.current) return;
    setData((current) => {
      const updated = edit(current.pages);
      if (samePlan(updated, current.pages)) return current;
      return { ...current, pages: updated, history: [...current.history, current.pages] };
    });
  }

  function undo() {
    if (busy.current) return;
    setData((current) => {
      const previous = current.history.at(-1);
      if (!previous) return current;
      return { ...current, pages: previous, history: current.history.slice(0, -1) };
    });
  }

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
    canUndo: history.length > 0,
    addFiles, removeSource, moveSource, editPages, undo, download, downloadGenerated, startOver,
    unlock: (file: File) => onHandoff("unlock", file),
  };
}

export type PdfWorkspace = ReturnType<typeof usePdfWorkspace>;
