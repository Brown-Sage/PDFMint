import { ArrowRight, Combine, FileImage, FileStack, Files, FileText, Hash, Images, Lock, LockOpen, Scissors, ShieldCheck, Stamp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DotPattern } from "@/components/ui/dot-pattern";
import { ShineBorder } from "@/components/ui/shine-border";
// import { CompressTool } from "../features/compress/CompressTool";
import { PdfDropZone } from "../features/workspace/PdfDropZone";
import { ImagesToPdfTool } from "../features/images/ImagesToPdfTool";
import { PasswordTool } from "../features/password/PasswordTool";
import { ToolWorkspace } from "../features/workspace/ToolWorkspace";
import { usePdfWorkspace } from "../features/workspace/usePdfWorkspace";
import { ThemeToggle } from "./ThemeToggle";
import { availableTools, currentTool, tools } from "./tools";

const icons = {
  organize: FileStack, merge: Combine, split: Scissors, extract: FileText, "images-to-pdf": FileImage, "pdf-to-images": Images,
  watermark: Stamp, "page-numbers": Hash, protect: Lock, unlock: LockOpen,
  // compress: Minimize2,
};

export function App() {
  const [tool, setTool] = useState(currentTool);
  const input = useRef<HTMLInputElement>(null);
  const editor = usePdfWorkspace();

  useEffect(() => {
    const onHashChange = () => setTool(currentTool());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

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
          <div className="header-actions">
            <Badge variant="outline" className="privacy-label">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Files stay on your device</span>
            </Badge>
            <ThemeToggle />
          </div>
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
          <section className="hero" aria-labelledby="hero-title">
            <div className="hero-copy">
              <Badge variant="secondary" className="eyebrow">Your browser-based PDF toolkit</Badge>
              <h1 id="hero-title">Work with PDFs.<br /><span>Keep them local.</span></h1>
              <p>Organize, convert, and protect PDFs in one workspace. Your files stay on this device.</p>
            </div>
            <div className="hero-visual">
              <DotPattern className="hero-dots" width={19} height={19} cr={1.3} />
              <Card className="hero-start">
                <ShineBorder aria-hidden="true" borderWidth={1} shineColor={["var(--ring)", "#8dc7f1"]} />
                <div className="hero-start-label">
                  <span>Quick start</span>
                  <Badge variant="secondary">PDF organizer</Badge>
                </div>
                <PdfDropZone
                  disabled={editor.engine !== "ready" || editor.job !== null}
                  status={importStatus}
                  onChoose={chooseFiles}
                  onDrop={startImport}
                />
              </Card>
            </div>
          </section>

          <section aria-labelledby="tools-title" className="tool-section">
            <div className="tool-heading">
              <h2 id="tools-title">Pick a PDF tool</h2>
              <Badge variant="outline" className="tool-count">{availableTools.length} tools available</Badge>
            </div>
            <div className="tool-grid">
              {availableTools.map((id) => {
                const { title, description } = tools[id];
                const Icon = icons[id];
                return (
                  <a className="tool-link" href={`#${id}`} key={id}>
                    <Card className="tool-card">
                      <span className="tool-card-top">
                        <span className="tool-icon"><Icon size={21} aria-hidden="true" /></span>
                        <ArrowRight className="tool-arrow" size={17} aria-hidden="true" />
                      </span>
                      <strong>{title}</strong>
                      <span>{description}</span>
                    </Card>
                  </a>
                );
              })}
            </div>
          </section>
          <footer className="home-footer">
            <strong>PDF Workbench</strong>
            <span>Made for files you want to keep private.</span>
          </footer>
        </main>
      ) : tool === "images-to-pdf" ? (
        <ImagesToPdfTool />
      ) : tool === "protect" || tool === "unlock" ? (
        <PasswordTool key={tool} tool={tool} />
      // ) : tool === "compress" ? (
      //   <CompressTool />
      ) : (
        <ToolWorkspace key={tool} editor={editor} tool={tool} importStatus={importStatus} onChoose={chooseFiles} />
      )}
    </>
  );
}
