import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { mergePdfs, organizePdf, splitPdf } from "./pdf.js";
import { redactPdf, watermarkPdf } from "./extra.js";

async function sample(dir: string, name: string, pages: number): Promise<string> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let index = 1; index <= pages; index += 1) {
    doc.addPage([300, 400]).drawText(`${name} ${index}`, { x: 30, y: 350, size: 18, font });
  }
  const path = join(dir, name);
  await writeFile(path, await doc.save());
  return path;
}

describe("pdf donusumleri", () => {
  it("birlestirir, boler, siralar, filigran ve karartma basar", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pdfly-test-"));
    try {
      const first = await sample(dir, "a.pdf", 2);
      const second = await sample(dir, "b.pdf", 1);

      const merged = await PDFDocument.load(await mergePdfs([first, second]));
      expect(merged.getPageCount()).toBe(3);

      const parts = await splitPdf(first, [[1, 1], [2, 2]]);
      expect(parts).toHaveLength(2);
      expect((await PDFDocument.load(parts[0]!)).getPageCount()).toBe(1);

      const organized = await PDFDocument.load(await organizePdf(first, [{ page: 2 }, { page: 1, rotate: 90 }]));
      expect(organized.getPageCount()).toBe(2);

      const marked = await PDFDocument.load(await watermarkPdf(first, "TASLAK"));
      expect(marked.getPageCount()).toBe(2);

      const redacted = await PDFDocument.load(await redactPdf(first, [{ page: 1, x: 0.1, y: 0.4, width: 0.4, height: 0.05 }]));
      expect(redacted.getPageCount()).toBe(2);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("bos karartmayi reddeder", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pdfly-test-"));
    try {
      const file = await sample(dir, "c.pdf", 1);
      await expect(redactPdf(file, [])).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
