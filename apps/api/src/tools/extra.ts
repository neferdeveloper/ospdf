import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export async function watermarkPdf(path: string, text: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(await readFile(path));
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const label = text.trim().slice(0, 60) || "TASLAK";
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    page.drawText(label, {
      x: width / 2 - font.widthOfTextAtSize(label, 48) / 2,
      y: height / 2,
      size: 48,
      font,
      color: rgb(0.8, 0.2, 0.16),
      opacity: 0.25,
      rotate: degrees(35),
    });
  }
  return doc.save();
}

export interface RedactionBox {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Siyah kutu cizer. Alttaki metin belgede kalir; gercek redaksiyon degildir. */
export async function redactPdf(path: string, boxes: RedactionBox[]): Promise<Uint8Array> {
  if (boxes.length === 0) throw new Error("En az bir karartma alanı seç.");
  const doc = await PDFDocument.load(await readFile(path));
  const total = doc.getPageCount();
  for (const box of boxes) {
    if (box.page < 1 || box.page > total) throw new Error(`Sayfalar 1 ile ${total} arasında olmalı.`);
    const page = doc.getPage(box.page - 1);
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: box.x * width,
      y: box.y * height,
      width: (box.width || 0.3) * width,
      height: (box.height || 0.05) * height,
      color: rgb(0, 0, 0),
    });
  }
  return doc.save();
}

/**
 * Secilebilir metni okur. Taranmis sayfada metin yoktur; gercek OCR yoktur.
 * Bu yuzden ciktinin basina durum notu dusulur.
 */
export async function ocrPdf(path: string, text: string): Promise<Uint8Array> {
  const source = await PDFDocument.load(await readFile(path));
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const note = doc.addPage([595, 842]);
  const body = text.trim();
  const message = body
    ? "Bu belgede seçilebilir metin bulundu. Sayfanın altındaki katman aranabilir metindir."
    : "Bu belgede seçilebilir metin yok. Taranmış sayfalar için gerçek OCR henüz yok.";
  note.drawText(message, { x: 40, y: 780, size: 12, font, maxWidth: 515 });
  if (body) {
    const lines = body.slice(0, 2500).split(/\r?\n/).slice(0, 35);
    lines.forEach((line, index) => note.drawText(line.slice(0, 90), { x: 40, y: 740 - index * 16, size: 11, font }));
  }
  const pages = await doc.copyPages(source, source.getPageIndices());
  pages.forEach((page) => doc.addPage(page));
  return doc.save();
}
