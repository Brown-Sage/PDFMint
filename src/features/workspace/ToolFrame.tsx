import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { tools, type Tool } from "../../app/tools";

export function ToolFrame({ tool, children }: { tool: Tool; children: ReactNode }) {
  const { title, description } = tools[tool];
  return (
    <main className="shell workspace">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <a href="#">PDF tools</a>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="workspace-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      {children}
    </main>
  );
}
