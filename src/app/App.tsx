import { ArrowRight, Combine, FileImage, FileStack, Files, FileText, Hash, Images, Lock, LockOpen, Minimize2, Scissors, ShieldCheck, Stamp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CompressTool } from "../features/compress/CompressTool";
import { PdfDropZone } from "../features/workspace/PdfDropZone";
import { ImagesToPdfTool } from "../features/images/ImagesToPdfTool";
import { PasswordTool } from "../features/password/PasswordTool";
import { ToolWorkspace } from "../features/workspace/ToolWorkspace";
import { usePdfWorkspace } from "../features/workspace/usePdfWorkspace";
import { currentTool, tools, type Tool } from "./tools";

const icons = {
  organize: FileStack, merge: Combine, split: Scissors, extract: FileText, "images-to-pdf": FileImage, "pdf-to-images": Images,
  watermark: Stamp, "page-numbers": Hash, protect: Lock, unlock: LockOpen, compress: Minimize2,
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
            PDF Workbench
          </a>
          <span className="privacy-label">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Files stay on your device</span>
          </span>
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
            <span className="eyebrow">YOUR PDF WORKSPACE</span>
            <h1 id="hero-title">Work with PDFs privately.</h1>
            <p>Organize, convert, and protect documents right in your browser. No account or uploads needed.</p>
            <PdfDropZone
              disabled={editor.engine !== "ready" || editor.job !== null}
              status={importStatus}
              onChoose={chooseFiles}
              onDrop={startImport}
            />
          </section>

          <section aria-labelledby="tools-title" className="tool-section">
            <h2 id="tools-title">PDF tools</h2>
            <div className="tool-grid">
              {(Object.keys(tools) as Tool[]).map((id) => {
                const { title, description } = tools[id];
                const Icon = icons[id];
                return (
                  <a className="tool-card" href={`#${id}`} key={id}>
                    <span className="tool-icon"><Icon size={21} aria-hidden="true" /></span>
                    <strong>{title}</strong>
                    <span>{description}</span>
                    <ArrowRight className="tool-arrow" size={18} aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </section>
        </main>
      ) : tool === "images-to-pdf" ? (
        <ImagesToPdfTool />
      ) : tool === "protect" || tool === "unlock" ? (
        <PasswordTool key={tool} tool={tool} />
      ) : tool === "compress" ? (
        <CompressTool />
      ) : (
        <ToolWorkspace key={tool} editor={editor} tool={tool} importStatus={importStatus} onChoose={chooseFiles} />
      )}
    </>
  );
}
