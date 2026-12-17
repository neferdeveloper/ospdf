import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PLANS, type PlanId, type ToolId } from "@pdfly/shared";
import type { FastifyInstance } from "fastify";
import { requireUser } from "./auth.js";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { toFileDto } from "./files.js";
import { compressPdfFile, mergePdfs, organizePdf, splitPdf, type CompressLevel, type PageChange } from "./tools/pdf.js";
import { imagesToPdf, pdfToImages, pdfToWord, wordToPdf } from "./tools/convert.js";
import { annotatePdf, type Mark } from "./tools/annotate.js";
import { ocrPdf, redactPdf, watermarkPdf } from "./tools/extra.js";
import { logEvent, sha256 } from "./log.js";

const ENABLED: ToolId[] = [
  "merge", "split", "organize", "compress", "jpg-to-pdf", "pdf-to-jpg", "pdf-to-word", "word-to-pdf", "sign", "edit",
  "watermark", "redact", "ocr",
];
const WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const WORD_TYPES = [WORD_MIME, "application/msword"];

interface JobOptions {
  ranges?: [number, number][];
  pages?: PageChange[];
  level?: CompressLevel;
  marks?: Mark[];
  text?: string;
  boxes?: { page: number; x: number; y: number; width: number; height: number }[];
}

async function saveOutput(ownerId: string, name: string, bytes: Uint8Array, mime = "application/pdf", sourceId?: string) {
  const plan = PLANS[(await prisma.user.findUniqueOrThrow({ where: { id: ownerId } })).plan as PlanId] ?? PLANS.free;
  const previous = sourceId ? await prisma.file.findUnique({ where: { id: sourceId } }) : null;
  const file = await prisma.file.create({
    data: {
      ownerId,
      name,
      bytes: bytes.byteLength,
      mime,
      sha256: sha256(bytes),
      sourceId: sourceId ?? null,
      version: (previous?.version ?? 0) + 1,
      expiresAt: new Date(Date.now() + plan.retentionHours * 60 * 60 * 1000),
    },
  });
  await writeFile(join(env.storageDir, file.id), bytes);
  await logEvent("output", file.id, { name, sha256: file.sha256, sourceId: sourceId ?? null, version: file.version });
  return file;
}

async function runJob(jobId: string): Promise<void> {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
  await prisma.job.update({ where: { id: jobId }, data: { status: "processing" } });
  try {
    const ids = JSON.parse(job.inputIds) as string[];
    const options = JSON.parse(job.options) as JobOptions;
    const inputs = await prisma.file.findMany({ where: { id: { in: ids }, ownerId: job.ownerId } });
    if (inputs.length !== ids.length) throw new Error("One of the files is no longer available.");
    const paths = new Map(inputs.map((file) => [file.id, join(env.storageDir, file.id)]));
    const ordered = ids.map((id) => paths.get(id)!);

    const outputs: { name: string; bytes: Uint8Array; mime?: string }[] = [];
    if (job.tool === "merge") {
      outputs.push({ name: "merged.pdf", bytes: await mergePdfs(ordered) });
    } else if (job.tool === "split") {
      const ranges = options.ranges ?? [];
      if (ranges.length === 0) throw new Error("Add at least one page range.");
      const parts = await splitPdf(ordered[0]!, ranges);
      for (const [index, bytes] of parts.entries()) outputs.push({ name: `split-${index + 1}.pdf`, bytes });
    } else if (job.tool === "organize") {
      if (!options.pages || options.pages.length === 0) throw new Error("Choose the pages to keep.");
      outputs.push({ name: "organized.pdf", bytes: await organizePdf(ordered[0]!, options.pages) });
    } else if (job.tool === "compress") {
      const level = options.level ?? "recommended";
      outputs.push({ name: "compressed.pdf", bytes: await compressPdfFile(ordered[0]!, level) });
    } else if (job.tool === "jpg-to-pdf") {
      outputs.push({ name: "images.pdf", bytes: await imagesToPdf(ordered) });
    } else if (job.tool === "pdf-to-jpg") {
      const images = await pdfToImages(ordered[0]!);
      images.forEach((bytes, index) => outputs.push({ name: `page-${index + 1}.jpg`, bytes, mime: "image/jpeg" }));
    } else if (job.tool === "word-to-pdf") {
      outputs.push({ name: "converted.pdf", bytes: await wordToPdf(ordered[0]!) });
    } else if (job.tool === "pdf-to-word") {
      outputs.push({ name: "converted.docx", bytes: await pdfToWord(ordered[0]!), mime: WORD_MIME });
    } else if (job.tool === "sign" || job.tool === "edit") {
      outputs.push({ name: job.tool === "sign" ? "signed.pdf" : "edited.pdf", bytes: await annotatePdf(ordered[0]!, options.marks ?? []) });
    } else if (job.tool === "watermark") {
      outputs.push({ name: "watermarked.pdf", bytes: await watermarkPdf(ordered[0]!, options.text ?? "TASLAK") });
    } else if (job.tool === "redact") {
      outputs.push({ name: "redacted.pdf", bytes: await redactPdf(ordered[0]!, options.boxes ?? []) });
    } else if (job.tool === "ocr") {
      outputs.push({ name: "searchable.pdf", bytes: await ocrPdf(ordered[0]!, options.text ?? "") });
    }

    const saved = [];
    for (const output of outputs) saved.push(await saveOutput(job.ownerId, output.name, output.bytes, output.mime, ids[0]));
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "done", outputId: saved[0]?.id ?? null },
    });
    await logEvent("job.done", saved[0]?.id ?? null, { jobId, tool: job.tool, outputs: saved.length });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Dosya işlenemedi.";
    await prisma.job.update({ where: { id: jobId }, data: { status: "failed", error: message } });
    await logEvent("job.failed", null, { jobId, tool: job.tool, error: message });
  }
}

export async function jobRoutes(app: FastifyInstance): Promise<void> {
  app.post("/jobs", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const body = request.body as { tool?: string; fileIds?: string[]; options?: JobOptions };
    const tool = body.tool as ToolId;
    if (!ENABLED.includes(tool)) return reply.code(400).send({ error: "This tool is not available yet." });

    const fileIds = body.fileIds ?? [];
    const limit = (PLANS[user.plan as PlanId] ?? PLANS.free).batch[tool];
    if (fileIds.length < 1 || fileIds.length > limit) {
      return reply.code(400).send({ error: `This tool accepts up to ${limit} file${limit > 1 ? "s" : ""} on your plan.` });
    }
    if (tool === "merge" && fileIds.length < 2) {
      return reply.code(400).send({ error: "Add at least two PDFs to merge." });
    }

    const expected = tool === "jpg-to-pdf" ? ["image/jpeg", "image/png"] : tool === "word-to-pdf" ? WORD_TYPES : ["application/pdf"];
    const owned = await prisma.file.count({ where: { id: { in: fileIds }, ownerId: user.id, mime: { in: expected } } });
    if (owned !== fileIds.length) return reply.code(400).send({ error: "One of these files is not the right type." });

    const job = await prisma.job.create({
      data: { ownerId: user.id, tool, inputIds: JSON.stringify(fileIds), options: JSON.stringify(body.options ?? {}) },
    });
    void runJob(job.id);
    reply.code(202);
    return { id: job.id, status: job.status };
  });

  app.get("/jobs/:id", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const job = await prisma.job.findFirst({ where: { id, ownerId: user.id } });
    if (!job) return reply.code(404).send({ error: "We could not find that job." });
    const output = job.outputId ? await prisma.file.findUnique({ where: { id: job.outputId } }) : null;
    return {
      id: job.id,
      tool: job.tool,
      status: job.status,
      error: job.error,
      output: output ? toFileDto(output) : null,
    };
  });
}

export async function readable(path: string): Promise<Buffer> {
  return readFile(path);
}
