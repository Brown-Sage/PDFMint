import { Bookmark, Combine, Crop, Eraser, FileImage, FileStack, FileText, Hash, Images, ListFilter, Lock, LockOpen, MessageSquare, Minimize2, PenTool, ScanText, Scissors, Stamp, Text } from "lucide-react";
import type { Tool } from "./tools";

const icons = {
  organize: FileStack, merge: Combine, split: Scissors, extract: FileText, "images-to-pdf": FileImage, "pdf-to-images": Images,
  watermark: Stamp, "page-numbers": Hash, protect: Lock, unlock: LockOpen,
  "pdf-to-text": Text, crop: Crop, "fill-and-sign": PenTool, annotate: MessageSquare, bookmarks: Bookmark, metadata: ListFilter,
  compress: Minimize2, ocr: ScanText, redact: Eraser,
};

export function ToolIcon({ tool }: { tool: Tool }) {
  const Icon = icons[tool];
  return <span className="tool-icon"><Icon size={19} aria-hidden="true" /></span>;
}
