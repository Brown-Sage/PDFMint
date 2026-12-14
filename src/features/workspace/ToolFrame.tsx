import { ArrowLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { guides } from "../../app/guides/index.ts";
import { ToolGuide } from "../../app/ToolGuide.tsx";
import { ToolIcon } from "../../app/ToolIcon.tsx";
import { tools, type Tool } from "../../app/tools.ts";

export function ToolFrame({ tool, children }: { tool: Tool; children: ReactNode }) {
  const { title } = tools[tool];
  return (
    <main className="shell workspace" data-tool={tool}>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <a href="./"><ArrowLeft size={15} aria-hidden="true" /> PDF tools</a>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="workspace-heading">
        <ToolIcon tool={tool} />
        <div>
          <h1 tabIndex={-1}>{title}</h1>
          <p>{guides[tool].intro}</p>
        </div>
      </div>
      {children}
      <ToolGuide key={tool} tool={tool} />
    </main>
  );
}
