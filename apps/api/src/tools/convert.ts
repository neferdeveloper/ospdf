import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { PDFDocument } from "pdf-lib";
import { env } from "../env.js";

const run = promisify(execFile);
const TIMEOUT = 90_000;

async function libreOffice(args: string[], dir: string): Promise<void> {
  const profile = join(dir, "profil");
  await run(env.soffice, ["-env:UserInstallation=file:///" + profile.replace(/\\/g, "/"), ...args], { timeout: TIMEOUT });
}

async function withTemp<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "pdfly-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function binary(name: string): string {
  return env.popplerBin ? join(env.popplerBin, `${name}.exe`) : name;
}

/** Her gorsel bir sayfa olur, sirasi korunur. */
export async function imagesToPdf(paths: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const path of paths) {
    const bytes = await readFile(path);
    const image = await doc.embedPng(bytes).catch(() => doc.embedJpg(bytes));
    const page = doc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  return doc.save();
}

/** Her sayfa bir JPG olur. Poppler (pdftoppm) gerekir. */
export async function pdfToImages(path: string): Promise<Uint8Array[]> {
  return withTemp(async (dir) => {
    await run(binary("pdftoppm"), ["-jpeg", "-r", "110", path, join(dir, "sayfa")], { timeout: TIMEOUT });
    const names = (await readdir(dir)).filter((name) => name.endsWith(".jpg")).sort();
    if (names.length === 0) throw new Error("No pages could be read from this PDF.");
    return Promise.all(names.map((name) => readFile(join(dir, name))));
  });
}

/** DOC ve DOCX dosyalarini LibreOffice ile PDF yapar. */
export async function wordToPdf(path: string): Promise<Uint8Array> {
  return withTemp(async (dir) => {
    await libreOffice(["--headless", "--convert-to", "pdf", "--outdir", dir, path], dir);
    const [name] = (await readdir(dir)).filter((item) => item.endsWith(".pdf"));
    if (!name) throw new Error("The document could not be converted.");
    return readFile(join(dir, name));
  });
}

/**
 * PDF icindeki metni Word belgesine tasir. Yerlesim korunmaz ve taranmis
 * belgeler bos doner; bu sinir kullaniciya acikca soylenir.
 */
export async function pdfToWord(path: string): Promise<Uint8Array> {
  return withTemp(async (dir) => {
    await run(binary("pdftotext"), ["-layout", path, join(dir, "metin.txt")], { timeout: TIMEOUT });
    const text = await readFile(join(dir, "metin.txt"), "utf8");
    if (text.trim().length === 0) {
      throw new Error("This PDF has no selectable text. Scanned documents need OCR, which is not available yet.");
    }
    await libreOffice(
      ["--headless", "--convert-to", "docx:MS Word 2007 XML", "--outdir", dir, join(dir, "metin.txt")],
      dir,
    );
    const [name] = (await readdir(dir)).filter((item) => item.endsWith(".docx"));
    if (!name) throw new Error("The document could not be converted.");
    return readFile(join(dir, name));
  });
}
