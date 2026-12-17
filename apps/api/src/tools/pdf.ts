import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { PDFDocument, degrees } from "pdf-lib";
import { env } from "../env.js";

export interface PageChange {
  /** Kaynak sayfa, 1'den baslar. */
  page: number;
  /** Saat yonunde 90'in kati. */
  rotate?: number;
}

async function load(path: string): Promise<PDFDocument> {
  return PDFDocument.load(await readFile(path), { ignoreEncryption: false });
}

export async function mergePdfs(paths: string[]): Promise<Uint8Array> {
  const output = await PDFDocument.create();
  for (const path of paths) {
    const source = await load(path);
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }
  return output.save();
}

/** Araliklar 1'den baslar ve kapalidir: [[1, 3], [4, 4]]. */
export async function splitPdf(path: string, ranges: [number, number][]): Promise<Uint8Array[]> {
  const source = await load(path);
  const total = source.getPageCount();
  const parts: Uint8Array[] = [];
  for (const [start, end] of ranges) {
    if (start < 1 || end > total || start > end) {
      throw new Error(`Pages must be between 1 and ${total}.`);
    }
    const part = await PDFDocument.create();
    const indexes = Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index);
    const pages = await part.copyPages(source, indexes);
    pages.forEach((page) => part.addPage(page));
    parts.push(await part.save());
  }
  return parts;
}

export async function organizePdf(path: string, changes: PageChange[]): Promise<Uint8Array> {
  const source = await load(path);
  const total = source.getPageCount();
  const output = await PDFDocument.create();
  for (const change of changes) {
    if (change.page < 1 || change.page > total) {
      throw new Error(`Pages must be between 1 and ${total}.`);
    }
    const [page] = await output.copyPages(source, [change.page - 1]);
    if (!page) throw new Error("Could not read that page.");
    if (change.rotate) page.setRotation(degrees(((page.getRotation().angle + change.rotate) % 360 + 360) % 360));
    output.addPage(page);
  }
  return output.save();
}

const run = promisify(execFile);

/** Ghostscript PDFSETTINGS degerleri. */
const GS_LEVELS = { less: "/printer", recommended: "/ebook", extreme: "/screen" } as const;
export type CompressLevel = keyof typeof GS_LEVELS;

/**
 * Ghostscript varsa gorselleri yeniden ornekleyerek kucultur. Yoksa pdf-lib ile
 * yalnizca yapisal temizlik yapar; sonuc dogru ama kazanc kucuk olur.
 */
export async function compressPdfFile(path: string, level: CompressLevel): Promise<Uint8Array> {
  const dir = await mkdtemp(join(tmpdir(), "pdfly-gs-"));
  const output = join(dir, "out.pdf");
  try {
    await run(env.gsBin, [
      "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.5", `-dPDFSETTINGS=${GS_LEVELS[level]}`,
      "-dNOPAUSE", "-dQUIET", "-dBATCH", `-sOutputFile=${output}`, path,
    ], { timeout: 60_000 });
    return await readFile(output);
  } catch {
    const source = await load(path);
    return source.save({ useObjectStreams: level !== "less" });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
