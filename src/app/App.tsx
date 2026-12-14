import { LockKeyhole } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card } from "@heroui/react/card";
import { PdfDropZone } from "../features/workspace/PdfDropZone";
import { usePdfWorkspace } from "../features/workspace/usePdfWorkspace";
import { useToolRoute } from "../features/workspace/useToolRoute";
import { applyPageMetadata } from "./seo";
import { ThemeToggle } from "./ThemeToggle";
import { ToolDirectory } from "./ToolDirectory";
import { PageShell } from "./PageShell";
import { currentPage, pagePath, pageForUrl, tools, type SitePage, type Tool } from "./tools";

function pageUrl(tool: Tool | null) {
  return new URL(`./${pagePath(tool)}`, document.baseURI);
}

export function App() {
  // Fragments are invisible at build time. Normalize legacy links after hydration.
  const [page, setPage] = useState(() => pageForUrl(new URL(window.location.href)) ?? null);
  const [mounted, setMounted] = useState(false);
  const info = page && typeof page === "object" ? page : undefined;
  const tool = typeof page === "string" ? page : null;
  const [handoff, setHandoff] = useState<{ tool: Tool; file: File } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const focusDestination = useRef(false);
  const selectPage = useCallback((next: SitePage, url?: URL) => {
    if (url && url.href !== window.location.href) window.history.pushState(null, "", url);
    setPage(next);
    setHandoff((pending) => pending?.tool === next ? pending : null);
  }, []);
  const route = useToolRoute(info ? undefined : tool);
  const preview = route?.kind === "workspace" ? route.preview : undefined;
  const editor = usePdfWorkspace(sendTo, preview);

  function sendTo(tool: Tool, file: File) {
    selectPage(tool, pageUrl(tool));
    setHandoff({ tool, file });
  }

  useEffect(() => {
    function syncLocation() {
      const url = new URL(window.location.href);
      const next = currentPage(url);
      if (typeof next === "string" && url.hash && pageForUrl(url) === null) {
        const cleanUrl = pageUrl(next);
        cleanUrl.search = url.search;
        window.history.replaceState(window.history.state, "", cleanUrl);
      }
      selectPage(next);
    }

    function followLink(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return;
      const target = link.getAttribute("target") ?? document.querySelector("base[target]")?.getAttribute("target");
      if ((target && target.toLowerCase() !== "_self") || link.href.includes("#")) return;

      const url = new URL(link.href);
      const next = pageForUrl(url);
      if (next === undefined) return;

      event.preventDefault();
      focusDestination.current = next !== currentPage();
      selectPage(next, url);
    }

    syncLocation();
    setMounted(true);
    window.addEventListener("popstate", syncLocation);
    window.addEventListener("hashchange", syncLocation);
    document.addEventListener("click", followLink);
    return () => {
      window.removeEventListener("popstate", syncLocation);
      window.removeEventListener("hashchange", syncLocation);
      document.removeEventListener("click", followLink);
    };
  }, [selectPage]);

  useLayoutEffect(() => {
    if (!focusDestination.current) return;
    focusDestination.current = false;
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [page]);

  useEffect(() => { applyPageMetadata(page); }, [page]);

  useEffect(() => {
    if (!handoff || handoff.tool !== tool || !preview || editor.job !== null) return;
    setHandoff(null);
    void editor.addFiles([handoff.file], "replace");
  }, [handoff, tool, editor, preview]);

  function startImport(files: File[]) {
    if (files.length === 0) return;
    if (tool) {
      void editor.addFiles(files);
    } else {
      selectPage("organize", pageUrl("organize"));
      void editor.addFiles(files, "replace");
    }
  }

  function chooseFiles() {
    input.current?.click();
  }

  const importStatus = route?.kind === "failed" ? "PDF tools could not start. Reload the page to try again."
    : !route ? "Starting the local PDF tools…" : undefined;
  const initialFile = handoff?.tool === tool ? handoff.file : undefined;

  if (!mounted) return <PageShell page={page} />;

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="application/pdf,.pdf"
      multiple={!tool || !tools[tool].single}
      hidden
      aria-label="Select PDF files"
      onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        startImport(files);
      }}
    />
  );

  return (
    <PageShell page={page} themeToggle={<ThemeToggle />} fileInput={fileInput} directory={<ToolDirectory />}>
      {!page ? (
        <Card className="intake-panel">
          <PdfDropZone
            disabled={!preview || editor.job !== null}
            loading={!route}
            status={importStatus}
            onChoose={chooseFiles}
            onDrop={startImport}
          />
          <p className="home-panel-note"><LockKeyhole size={13} aria-hidden="true" /> Files open locally in Organize PDF</p>
        </Card>
      ) : !tool || !route ? null : route.kind === "failed" ? (
        <p className="job-status workspace-status" role="alert">{importStatus}</p>
      ) : route.kind === "images" ? (
        <route.Component onHandoff={sendTo} />
      ) : route.kind === "password" ? (
        <route.Component tool={route.tool} onHandoff={sendTo} initialFile={initialFile} />
      ) : route.kind === "compress" ? (
        <route.Component onHandoff={sendTo} initialFile={initialFile} />
      ) : (
        <route.Component editor={editor} tool={tool} panel={route.panel} onChoose={chooseFiles} />
      )}
    </PageShell>
  );
}
