import { createPagePlan } from "../../pdf/page-plan";
import { DownloadButton, pageCountLabel } from "../workspace/DownloadButton";
import { PageGrid } from "../workspace/PageGrid";
import type { PdfWorkspace } from "../workspace/usePdfWorkspace";

export function MergeTool({ editor }: { editor: PdfWorkspace }) {
  const { sources, job, download } = editor;
  const pages = createPagePlan(sources);

  return (
    <section className="workspace-panel pages-panel" aria-labelledby="output-heading">
      <div className="panel-title panel-heading">
        <h2 id="output-heading">Output pages <Badge variant="secondary">{pages.length}</Badge></h2>
        <DownloadButton
          label={`Merge & download · ${pageCountLabel(pages.length)}`}
          disabled={sources.length < 2 || job !== null}
          handoff="pdf"
          onClick={(next) => void download([{ name: "merged.pdf", pages }], "merged.pdf", next)}
        />
      </div>
      <p className="panel-note">
        Move source files to change their order, or <a href="#organize">open the organizer</a> to edit individual pages.
      </p>
      <PageGrid pages={pages} sources={sources} />
    </section>
  );
}
import { Badge } from "@/components/ui/badge";
