import { createReadStream } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PLANS, formatBytes, type PlanId } from "@pdfly/shared";
import type { FastifyInstance } from "fastify";
import { requireUser } from "./auth.js";
import { prisma } from "./db.js";
import { env } from "./env.js";

const ALLOWED = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
]);

function planOf(id: string) {
  return PLANS[id as PlanId] ?? PLANS.free;
}

export function toFileDto(file: { id: string; name: string; bytes: number; mime: string; folder: string; createdAt: Date; sha256?: string; version?: number }) {
  return {
    id: file.id,
    name: file.name,
    bytes: file.bytes,
    size: formatBytes(file.bytes),
    mime: file.mime,
    folder: file.folder,
    sha256: file.sha256 ?? "",
    version: file.version ?? 1,
    createdAt: file.createdAt.toISOString(),
  };
}

export async function fileRoutes(app: FastifyInstance): Promise<void> {
  await mkdir(env.storageDir, { recursive: true });

  app.get("/files", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const files = await prisma.file.findMany({
      where: { ownerId: user.id },
      orderBy: { createdAt: "desc" },
    });
    const used = files.reduce((sum, file) => sum + file.bytes, 0);
    const plan = planOf(user.plan);
    return {
      files: files.map(toFileDto),
      storage: { used, total: plan.storageBytes, usedLabel: formatBytes(used), totalLabel: formatBytes(plan.storageBytes) },
    };
  });

  app.post("/files", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const plan = planOf(user.plan);

    const incoming = await request.file();
    if (!incoming) return reply.code(400).send({ error: "Choose a file to upload." });

    const buffer = await incoming.toBuffer();
    if (buffer.byteLength > plan.maxFileBytes) {
      return reply.code(413).send({
        error: `This file is over the ${formatBytes(plan.maxFileBytes)} limit. Pro allows up to 200 MB.`,
      });
    }
    if (!ALLOWED.has(incoming.mimetype)) {
      return reply.code(415).send({ error: "Use a PDF, Word, JPG or PNG file." });
    }

    const existing = await prisma.file.aggregate({ where: { ownerId: user.id }, _sum: { bytes: true } });
    const used = existing._sum.bytes ?? 0;
    if (used + buffer.byteLength > plan.storageBytes) {
      return reply.code(413).send({ error: "Your storage is full. Remove a file or upgrade your plan." });
    }

    const record = await prisma.file.create({
      data: {
        ownerId: user.id,
        name: incoming.filename,
        bytes: buffer.byteLength,
        mime: incoming.mimetype,
        expiresAt: new Date(Date.now() + plan.retentionHours * 60 * 60 * 1000),
      },
    });
    await writeFile(join(env.storageDir, record.id), buffer);
    reply.code(201);
    return toFileDto(record);
  });

  app.get("/files/:id", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const file = await prisma.file.findFirst({ where: { id, ownerId: user.id } });
    if (!file) return reply.code(404).send({ error: "We could not find that file." });
    reply.header("Content-Type", file.mime);
    reply.header("Content-Disposition", `attachment; filename="${encodeURIComponent(file.name)}"`);
    return reply.send(createReadStream(join(env.storageDir, file.id)));
  });

  app.delete("/files/:id", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const file = await prisma.file.findFirst({ where: { id, ownerId: user.id } });
    if (!file) return reply.code(404).send({ error: "We could not find that file." });
    await prisma.file.delete({ where: { id } });
    await rm(join(env.storageDir, id), { force: true });
    return { ok: true };
  });
}
