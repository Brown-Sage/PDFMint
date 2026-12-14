import { Bookmark, Combine, Crop, Eraser, FileImage, FileStack, FileText, Hash, Images, ListFilter, Lock, LockOpen, MessageSquare, Minimize2, PenTool, Replace, ScanText, Scissors, Stamp, Text } from "lucide-react";
import { toolGroups, type Tool } from "./tools.ts";

const icons = {
  organize: FileStack, merge: Combine, split: Scissors, extract: FileText, "images-to-pdf": FileImage, "pdf-to-images": Images,
  watermark: Stamp, "page-numbers": Hash, protect: Lock, unlock: LockOpen,
  "pdf-to-text": Text, crop: Crop, "fill-and-sign": PenTool, annotate: MessageSquare, bookmarks: Bookmark, metadata: ListFilter,
  compress: Minimize2, ocr: ScanText, redact: Eraser, replace: Replace,
};

const categories = new Map<Tool, string>();
for (const { title, ids } of toolGroups) {
  for (const id of ids) categories.set(id, title);
}

export function ToolIcon({ tool }: { tool: Tool }) {
  const Icon = icons[tool];
  return <span className="tool-icon" data-category={categories.get(tool)}><Icon size={21} aria-hidden="true" /></span>;
}
