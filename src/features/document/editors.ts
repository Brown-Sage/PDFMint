import { AnnotateTool } from "./AnnotateTool";
import { BookmarksTool } from "./BookmarksTool";
import { CropTool } from "./CropTool";
import { FillAndSignTool } from "./FillAndSignTool";
import { MetadataTool } from "./MetadataTool";
import { ReplaceTool } from "./ReplaceTool";

export const editors = {
  annotate: AnnotateTool,
  bookmarks: BookmarksTool,
  crop: CropTool,
  "fill-and-sign": FillAndSignTool,
  metadata: MetadataTool,
  replace: ReplaceTool,
};
