import { ArrowUpRight, Layers, LockKeyhole, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card } from "@heroui/react/card";
import { Chip } from "@heroui/react/chip";
import { PdfDropZone } from "../features/workspace/PdfDropZone";
import { ToolFrame } from "../features/workspace/ToolFrame";
import { usePdfWorkspace } from "../features/workspace/usePdfWorkspace";
import { useToolRoute } from "../features/workspace/useToolRoute";
import { applyPageMetadata } from "./seo";
import { ThemeToggle } from "./ThemeToggle";
import { ToolDirectory } from "./ToolDirectory";
import { currentTool, pagePath, toolForUrl, tools, type Tool } from "./tools";

function pageUrl(tool: Tool | null) {
  return new URL(`./${pagePath(tool)}`, document.baseURI);
}

export function App() {
  const [tool, setTool] = useState(currentTool);
  const [handoff, setHandoff] = useState<{ tool: Tool; file: File } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const focusDestination = useRef(false);
  const selectPage = useCallback((next: Tool | null, url?: URL) => {
    if (url && url.href !== window.location.href) window.history.pushState(null, "", url);
    setTool(next);
    setHandoff((pending) => pending?.tool === next ? pending : null);
  }, []);
  const route = useToolRoute(tool);
  const preview = route?.kind === "workspace" ? route.preview : undefined;
  const editor = usePdfWorkspace(sendTo, preview);

  function sendTo(tool: Tool, file: File) {
    selectPage(tool, pageUrl(tool));
    setHandoff({ tool, file });
  }

  useEffect(() => {
    function syncLocation() {
      const url = new URL(window.location.href);
      const next = currentTool(url);
      if (next && url.hash && toolForUrl(url) === null) {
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
      const next = toolForUrl(url);
      if (next === undefined) return;

      event.preventDefault();
      focusDestination.current = next !== currentTool();
      selectPage(next, url);
    }

    syncLocation();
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
  }, [tool]);

  useEffect(() => { applyPageMetadata(tool); }, [tool]);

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

  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="./">
            <span className="brand-mark"><Layers size={19} aria-hidden="true" /></span>
            <span>PDF <strong>Workbench</strong></span>
          </a>
          <nav className="site-nav" aria-label="Main navigation">
            <a href="./" aria-current={!tool ? "page" : undefined}>All tools</a>
          </nav>
          <ThemeToggle />
        </div>
      </header>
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
      {!tool ? (
        <main className="shell home">
          <section className="home-hero" aria-labelledby="home-title">
            <div className="hero-copy">
              <Chip className="hero-kicker" variant="soft" color="accent" size="sm">
                <ShieldCheck size={15} aria-hidden="true" /> Private by design
              </Chip>
              <h1 id="home-title" tabIndex={-1}>A better way to <span>work with PDFs.</span></h1>
              <p>Edit, organize, and convert your PDFs right in your browser. No accounts. No uploads.</p>
            </div>
            <Card className="intake-panel">
              <PdfDropZone
                disabled={!preview || editor.job !== null}
                status={importStatus}
                onChoose={chooseFiles}
                onDrop={startImport}
              />
              <p className="home-panel-note"><LockKeyhole size={13} aria-hidden="true" /> Files open locally in Organize PDF</p>
            </Card>
          </section>
          <ToolDirectory />
          <footer className="home-footer">
            <span>PDF Workbench <span aria-hidden="true">·</span> Built for local work</span>
            <a href="https://github.com/Brown-Sage/pdf-workbench">Source on GitHub <ArrowUpRight size={15} aria-hidden="true" /></a>
          </footer>
        </main>
      ) : (
        <ToolFrame key={tool} tool={tool}>
          {!route || route.kind === "failed" ? (
            <p className="job-status workspace-status" role={route ? "alert" : "status"}>{importStatus}</p>
          ) : route.kind === "images" ? (
            <route.Component onHandoff={sendTo} />
          ) : route.kind === "password" ? (
            <route.Component tool={route.tool} onHandoff={sendTo} initialFile={initialFile} />
          ) : route.kind === "compress" ? (
            <route.Component onHandoff={sendTo} initialFile={initialFile} />
          ) : (
            <route.Component editor={editor} tool={tool} panel={route.panel} onChoose={chooseFiles} />
          )}
        </ToolFrame>
      )}
    </>
  );
}
