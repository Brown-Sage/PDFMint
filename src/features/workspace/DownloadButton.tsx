import { ArrowRight, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { availableTools, currentPage, tools, type Tool } from "../../app/tools";

interface DownloadButtonProps {
  label: string;
  disabled: boolean;
  onClick: (next?: Tool) => void;
  handoff?: "pdf" | "protected";
}

export function DownloadButton({ label, disabled, onClick, handoff }: DownloadButtonProps) {
  const [target, setTarget] = useState<Tool | "">("");
  const current = currentPage();
  const destinations = handoff === "protected" ? (["unlock"] as const)
    : availableTools.filter((tool) => tool !== current && tool !== "images-to-pdf" && tool !== "unlock");
  const selected = destinations.find((tool) => tool === target);

  return (
    <div className="export-actions">
      {handoff && (
        <div className="handoff-actions">
          <NativeSelect aria-label="Continue in another tool" value={selected ?? ""} disabled={disabled}
            onChange={(event) => setTarget(destinations.find((tool) => tool === event.target.value) ?? "")}>
            <option value="">Continue in…</option>
            {destinations.map((tool) => <option key={tool} value={tool}>{tools[tool].title}</option>)}
          </NativeSelect>
          <Button type="button" variant="outline" disabled={disabled || !selected} onClick={() => onClick(selected)}>
            Continue <ArrowRight size={15} aria-hidden="true" />
          </Button>
        </div>
      )}
      <div className="download-action">
        <Button size="lg" type="button" disabled={disabled} onClick={() => onClick()}>
          <Download size={17} aria-hidden="true" />
          {label}
        </Button>
      </div>
    </div>
  );
}

export type PdfHandoff = (tool: Tool, file: File) => void;

export function pageCountLabel(count: number) {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}
