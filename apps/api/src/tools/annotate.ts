import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface Mark {
  kind: "text" | "image" | "rect";
  /** Sayfa, 1'den baslar. */
  page: number;
  /** Sol alt kose, sayfa genisliginin orani. */
  x: number;
  /** Sol alt kose, sayfa yuksekliginin orani. */
  y: number;
  text?: string;
  size?: number;
  color?: string;
  /** Gorsel icin data URL. */
  image?: string;
  width?: number;
  height?: number;
}

function colorOf(hex: string | undefined) {
  const value = /^#[0-9a-fA-F]{6}$/.test(hex ?? "") ? hex! : "#1C1B19";
  const channel = (start: number) => parseInt(value.slice(start, start + 2), 16) / 255;
  return rgb(channel(1), channel(3), channel(5));
}

function decodeImage(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  return Buffer.from(base64, "base64");
}

/** Metin, gorsel ve dikdortgen ekler. Konumlar sayfa boyutuna gore oran olarak gelir. */
export async function annotatePdf(path: string, marks: Mark[]): Promise<Uint8Array> {
  if (marks.length === 0) throw new Error("Add at least one item.");
  const doc = await PDFDocument.load(await readFile(path));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();

  for (const mark of marks) {
    if (mark.page < 1 || mark.page > total) throw new Error(`Pages must be between 1 and ${total}.`);
    const page = doc.getPage(mark.page - 1);
    const { width, height } = page.getSize();
    const x = Math.min(Math.max(mark.x, 0), 1) * width;
    const y = Math.min(Math.max(mark.y, 0), 1) * height;

    if (mark.kind === "text") {
      const text = (mark.text ?? "").slice(0, 500);
      if (!text) continue;
      page.drawText(text, { x, y, size: mark.size ?? 16, font, color: colorOf(mark.color) });
    } else if (mark.kind === "rect") {
      page.drawRectangle({
        x,
        y,
        width: (mark.width ?? 0.2) * width,
        height: (mark.height ?? 0.05) * height,
        color: colorOf(mark.color),
        opacity: 0.85,
      });
    } else if (mark.kind === "image" && mark.image) {
      const bytes = decodeImage(mark.image);
      const image = await doc.embedPng(bytes).catch(() => doc.embedJpg(bytes));
      const target = (mark.width ?? 0.25) * width;
      page.drawImage(image, { x, y, width: target, height: target * (image.height / image.width) });
    }
  }
  return doc.save();
}
