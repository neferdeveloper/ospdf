import type { ToolId } from "@pdfly/shared";
import type { IconName } from "../components/Icon";

export interface ToolVisual {
  id: ToolId;
  icon: IconName;
  tint: string;
}

export const TOOL_VISUALS: Record<ToolId, ToolVisual> = {
  merge: { id: "merge", icon: "merge", tint: "#F0523A" },
  split: { id: "split", icon: "split", tint: "#E5484D" },
  compress: { id: "compress", icon: "compress", tint: "#3D9A5F" },
  "pdf-to-word": { id: "pdf-to-word", icon: "word", tint: "#3B82F6" },
  "word-to-pdf": { id: "word-to-pdf", icon: "word", tint: "#3B82F6" },
  "jpg-to-pdf": { id: "jpg-to-pdf", icon: "image", tint: "#3B82F6" },
  "pdf-to-jpg": { id: "pdf-to-jpg", icon: "image", tint: "#3B82F6" },
  sign: { id: "sign", icon: "sign", tint: "#7C5CD6" },
  edit: { id: "edit", icon: "edit", tint: "#F08A24" },
  organize: { id: "organize", icon: "organize", tint: "#3D9A5F" },
  watermark: { id: "watermark", icon: "file", tint: "#C47B2B" },
  redact: { id: "redact", icon: "edit", tint: "#1C1B19" },
  ocr: { id: "ocr", icon: "file", tint: "#3B82F6" },
};

export const QUICK_ACTIONS: ToolId[] = ["merge", "compress", "pdf-to-word", "sign", "organize"];

export const RECENT_TOOLS: { id: ToolId; when: string }[] = [
  { id: "merge", when: "2 hours ago" },
  { id: "compress", when: "Yesterday" },
  { id: "pdf-to-word", when: "2 days ago" },
  { id: "edit", when: "3 days ago" },
  { id: "sign", when: "4 days ago" },
];
