import { Layers, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { ToolFrame } from "../features/workspace/ToolFrame.tsx";
import { SiteFooter, SiteInfo } from "./SiteInfo.tsx";
import { DirectoryResults } from "./DirectoryResults.tsx";
import type { SitePage } from "./tools.ts";

interface PageShellProps {
  page: SitePage;
  themeToggle?: ReactNode;
  fileInput?: ReactNode;
  directory?: ReactNode;
  children?: ReactNode;
}

function Startup() {
  return <>
    <div className="drop-zone startup" role="status">Starting the local PDF tools…</div>
    <noscript>Enable JavaScript to work on PDFs in your browser.</noscript>
  </>;
}

// The build and the browser share this first render. Interactive controls mount
// into the shell without replacing the page heading, guide or navigation.
export function PageShell({ page, themeToggle, fileInput, directory, children }: PageShellProps) {
  const info = page && typeof page === "object" ? page : undefined;
  return <>
    <header className="site-header">
      <div className="shell header-inner">
        <a className="brand" href="./">
          <span className="brand-mark"><Layers size={19} aria-hidden="true" /></span>
          <span>PDF <strong>Workbench</strong></span>
        </a>
        <nav className="site-nav" aria-label="Main navigation">
          <a href="./" aria-current={!page ? "page" : undefined}>All tools</a>
        </nav>
        {themeToggle}
      </div>
    </header>
    {fileInput}
    {typeof page === "string" ? (
      <ToolFrame key={page} tool={page}>{children ?? <Startup />}</ToolFrame>
    ) : info ? <SiteInfo page={info} /> : (
      <main className="shell home">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="hero-copy">
            <span className="hero-kicker"><ShieldCheck size={15} aria-hidden="true" /> Private by design</span>
            <h1 id="home-title" tabIndex={-1}>A better way to <span>work with PDFs.</span></h1>
            <p>Edit, organize, and convert your PDFs right in your browser. No accounts. No uploads.</p>
          </div>
          {children ?? <div className="intake-panel"><Startup /></div>}
        </section>
        <div className="directory">
          <div className="directory-header"><h2 id="tools-title">Tool directory</h2></div>
          {directory ?? <DirectoryResults />}
        </div>
      </main>
    )}
    <SiteFooter current={info} />
  </>;
}
