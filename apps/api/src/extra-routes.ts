import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { FastifyInstance } from "fastify";
import { requireUser } from "./auth.js";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { logEvent } from "./log.js";

const run = promisify(execFile);

export async function extraRoutes(app: FastifyInstance): Promise<void> {
  app.get("/files/:id/preview", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const file = await prisma.file.findFirst({ where: { id, ownerId: user.id } });
    if (!file) return reply.code(404).send({ error: "Dosya bulunamadı." });
    if (file.mime !== "application/pdf") return reply.code(415).send({ error: "Önizleme yalnız PDF için var." });
    if (!env.popplerBin) return reply.code(503).send({ error: "Önizleme için Poppler kurulu değil." });

    const dir = await mkdtemp(join(tmpdir(), "pdfly-onizleme-"));
    try {
      await run(join(env.popplerBin, "pdftoppm.exe"), ["-jpeg", "-r", "60", "-f", "1", "-l", "1", join(env.storageDir, id), join(dir, "sayfa")], { timeout: 30_000 });
      const [name] = (await readdir(dir)).filter((item) => item.endsWith(".jpg"));
      if (!name) return reply.code(500).send({ error: "Önizleme üretilemedi." });
      reply.header("Content-Type", "image/jpeg");
      return reply.send(createReadStream(join(dir, name)));
    } finally {
      setTimeout(() => void rm(dir, { recursive: true, force: true }), 5_000);
    }
  });

  app.get("/events", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const events = await prisma.event.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    return { events: events.map((event) => ({ ...event, detail: JSON.parse(event.detail) as unknown, createdAt: event.createdAt.toISOString() })) };
  });

  app.post("/backup", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const files = await prisma.file.findMany({ where: { ownerId: user.id } });
    const manifest = await Promise.all(files.map(async (file) => ({
      id: file.id, name: file.name, bytes: file.bytes, sha256: file.sha256, version: file.version,
      content: (await readFile(join(env.storageDir, file.id))).toString("base64"),
    })));
    await logEvent("backup", null, { files: files.length });
    reply.header("Content-Disposition", "attachment; filename=\"ospdf-yedek.json\"");
    return { createdAt: new Date().toISOString(), files: manifest };
  });

  app.get("/export", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const files = await prisma.file.findMany({ where: { ownerId: user.id }, orderBy: { createdAt: "desc" } });
    return { files: files.map((file) => ({ id: file.id, name: file.name, bytes: file.bytes, sha256: file.sha256, version: file.version, sourceId: file.sourceId, download: `/api/files/${file.id}` })) };
  });
}
