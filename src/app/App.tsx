import { Bookmark, ChevronRight, Combine, Crop, FileImage, FileStack, Files, FileText, Hash, Images, ListFilter, Lock, LockOpen, MessageSquare, Minimize2, PenTool, Scissors, ShieldCheck, Stamp, Text } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { CompressTool } from "../features/compress/CompressTool";
import { PdfDropZone } from "../features/workspace/PdfDropZone";
import { ImagesToPdfTool } from "../features/images/ImagesToPdfTool";
import { PasswordTool } from "../features/password/PasswordTool";
import { ToolWorkspace } from "../features/workspace/ToolWorkspace";
import { usePdfWorkspace } from "../features/workspace/usePdfWorkspace";
import { ThemeToggle } from "./ThemeToggle";
import { UploadIllustration } from "./UploadIllustration";
import { availableTools, currentTool, toolGroups, tools, type Tool } from "./tools";

const icons = {
  organize: FileStack, merge: Combine, split: Scissors, extract: FileText, "images-to-pdf": FileImage, "pdf-to-images": Images,
  watermark: Stamp, "page-numbers": Hash, protect: Lock, unlock: LockOpen,
  "pdf-to-text": Text, crop: Crop, "fill-and-sign": PenTool, annotate: MessageSquare, bookmarks: Bookmark, metadata: ListFilter,
  compress: Minimize2,
};

export function App() {
  const [tool, setTool] = useState(currentTool);
  const [handoff, setHandoff] = useState<{ tool: Tool; file: File } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const editor = usePdfWorkspace(sendTo);

  function sendTo(tool: Tool, file: File) {
    setHandoff({ tool, file });
    window.location.hash = tool;
    setTool(tool);
  }

  useEffect(() => {
    const onHashChange = () => {
      const next = currentTool();
      setTool(next);
      setHandoff((pending) => pending?.tool === next ? pending : null);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!handoff || handoff.tool !== tool || tool === "protect" || tool === "unlock" || tool === "compress"
      || editor.job !== null || editor.engine !== "ready") return;
    setHandoff(null);
    void editor.addFiles([handoff.file], true);
  }, [handoff, tool, editor]);

  function startImport(files: File[]) {
    if (files.length === 0) return;
    if (!tool) {
      window.location.hash = "organize";
      setTool("organize");
    }
    void editor.addFiles(files);
  }

  function chooseFiles() {
    input.current?.click();
  }

  const importStatus = {
    starting: "Starting the local PDF tools…",
    ready: undefined,
    failed: "PDF tools could not start. Reload the page to try again.",
  }[editor.engine];

  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="#">
            <span className="brand-mark"><Files size={19} aria-hidden="true" /></span>
            <span>PDF Workbench</span>
          </a>
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#" aria-current={!tool ? "page" : undefined}>All tools</a>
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
          <div className="page-heading">
            <h1>PDF tools</h1>
            <p>Organize pages, convert files, and protect PDFs right in your browser.</p>
          </div>

          <div className="home-layout">
            <div className="home-sidebar">
              <section aria-labelledby="open-title">
                <Card className="home-panel intake-panel">
                  <div className="home-panel-heading">
                    <h2 id="open-title">Open files</h2>
                    <span>PDF only</span>
                  </div>
                  <div className="home-upload">
                    <PdfDropZone
                      disabled={editor.engine !== "ready" || editor.job !== null}
                      illustration={<UploadIllustration />}
                      status={importStatus}
                      onChoose={chooseFiles}
                      onDrop={startImport}
                    />
                  </div>
                  <p className="home-panel-note">Files open in <strong>Organize PDF</strong>.</p>
                </Card>
              </section>
              <div className="privacy-note">
                <ShieldCheck size={19} aria-hidden="true" />
                <div>
                  <strong>Files stay on your device</strong>
                  <p>PDFs are processed in your browser and never uploaded.</p>
                </div>
              </div>
            </div>

            <nav aria-labelledby="tools-title">
              <div className="directory">
                <div className="directory-heading">
                  <h2 id="tools-title">Tool directory</h2>
                  <span>{availableTools.length} tools</span>
                </div>
                {toolGroups.map(({ title: group, ids }) => (
                  <section className="tool-group" aria-label={group} key={group}>
                    <div className="tool-group-heading">
                      <h3>{group}</h3>
                      <span>{ids.length} tools</span>
                    </div>
                    <ul>
                      {ids.map((id) => {
                        const { title, description } = tools[id];
                        const Icon = icons[id];
                        return (
                          <li key={id}>
                            <a className="tool-link" href={`#${id}`}>
                              <span className="tool-icon"><Icon size={18} aria-hidden="true" /></span>
                              <span className="tool-copy">
                                <strong>{title}</strong>
                                <span>{description}</span>
                              </span>
                              <ChevronRight className="tool-arrow" size={15} aria-hidden="true" />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </nav>
          </div>
          <footer className="home-footer">
            <span>PDF Workbench</span>
            <a href="https://github.com/Brown-Sage/pdf-workbench">Source on GitHub</a>
          </footer>
        </main>
      ) : tool === "images-to-pdf" ? (
        <ImagesToPdfTool onHandoff={sendTo} />
      ) : tool === "protect" || tool === "unlock" ? (
        <PasswordTool key={tool} tool={tool} onHandoff={sendTo} initialFile={handoff?.tool === tool ? handoff.file : undefined} />
      ) : tool === "compress" ? (
        <CompressTool onHandoff={sendTo} initialFile={handoff?.tool === tool ? handoff.file : undefined} />
      ) : (
        <ToolWorkspace key={tool} editor={editor} tool={tool} importStatus={importStatus} onChoose={chooseFiles} />
      )}
    </>
  );
}
