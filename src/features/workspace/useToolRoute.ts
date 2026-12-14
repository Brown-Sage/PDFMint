import { useEffect, useState, type ComponentType } from "react";
import type { Tool } from "../../app/tools";
import { prepareExport } from "../../pdf/export-client";
import type { PdfPreview } from "../../pdf/preview.service";
import type { CompressTool } from "../compress/CompressTool";
import type { DocumentToolProps } from "../document/EditOutput";
import type { ImagesToPdfTool } from "../images/ImagesToPdfTool";
import type { PasswordTool } from "../password/PasswordTool";
import type { ToolWorkspace } from "./ToolWorkspace";

type Route =
  | { tool: "images-to-pdf"; kind: "images"; Component: typeof ImagesToPdfTool }
  | { tool: "protect" | "unlock"; kind: "password"; Component: typeof PasswordTool }
  | { tool: "compress"; kind: "compress"; Component: typeof CompressTool }
  | { tool: Tool; kind: "workspace"; Component: typeof ToolWorkspace; preview: PdfPreview; panel?: ComponentType<DocumentToolProps> }
  | { tool: Tool; kind: "failed" };

// Keep Vite's split points explicit: the runtime route selects the panel, and a
// static import here would add its dependencies (notably pdf-lib) to the directory.
async function loadPanel(tool: Tool) {
  switch (tool) {
    case "annotate":
    case "bookmarks":
    case "crop":
    case "fill-and-sign":
    case "metadata":
    case "replace":
      return (await import("../document/editors")).editors[tool];
    case "redact": return (await import("../document/RedactTool")).RedactTool;
    case "ocr": return (await import("../document/OcrTool")).OcrTool;
    case "pdf-to-images": return (await import("../images/PdfToImagesTool")).PdfToImagesTool;
    case "watermark": return (await import("../stamp/WatermarkTool")).WatermarkTool;
  }
}

async function loadRoute(tool: Tool): Promise<Route> {
  if (tool === "protect" || tool === "unlock") {
    return { tool, kind: "password", Component: (await import("../password/PasswordTool")).PasswordTool };
  }
  if (tool === "compress") {
    return { tool, kind: "compress", Component: (await import("../compress/CompressTool")).CompressTool };
  }
  if (tool === "images-to-pdf") {
    const [{ ImagesToPdfTool }] = await Promise.all([import("../images/ImagesToPdfTool"), prepareExport()]);
    return { tool, kind: "images", Component: ImagesToPdfTool };
  }

  // The chooser promises offline use. Load its editor and workers before accepting files,
  // including the shared merge → page numbers → text handoff in ToolWorkspace.
  const [{ ToolWorkspace }, preview, panel] = await Promise.all([
    import("./ToolWorkspace"),
    import("../../pdf/preview.service").then(({ preparePreview }) => preparePreview()),
    loadPanel(tool),
    prepareExport(),
  ]);
  return { tool, kind: "workspace", Component: ToolWorkspace, preview, panel };
}

export function useToolRoute(page: Tool | null | undefined) {
  const tool = page ?? "organize";
  const [route, setRoute] = useState<Route>();

  useEffect(() => {
    if (page === undefined || route?.tool === tool) return;
    let active = true;
    function start() {
      void loadRoute(tool).then(
        (loaded) => { if (active) setRoute(loaded); },
        () => { if (active) setRoute({ tool, kind: "failed" }); },
      );
    }

    // Give the directory a chance to paint and accept searches before starting PDF.js.
    if (page === null && typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(start, { timeout: 1000 });
      return () => {
        active = false;
        cancelIdleCallback(id);
      };
    }
    start();
    return () => { active = false; };
  }, [page, tool, route?.tool]);

  return page !== undefined && route?.tool === tool ? route : undefined;
}
