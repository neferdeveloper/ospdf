import type { FastifyInstance } from "fastify";
import { PLANS, type PlanId, type ToolId } from "@pdfly/shared";
import { requireUser } from "./auth.js";
import { prisma } from "./db.js";

const FOLDERS = ["Documents", "Projects", "Personal", "Archive"];

export async function activityRoutes(app: FastifyInstance): Promise<void> {
  app.get("/activity", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const recent = JSON.parse(record.recentTools) as { tool: string; at: string }[];
    const files = await prisma.file.findMany({ where: { ownerId: user.id } });
    const folders = FOLDERS.map((name) => ({
      name,
      bytes: files.filter((file) => file.folder === name).reduce((sum, file) => sum + file.bytes, 0),
    }));
    return { recent, folders };
  });

  app.post("/activity", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { tool } = request.body as { tool?: string };
    if (!tool) return reply.code(400).send({ error: "Missing tool." });
    const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const recent = (JSON.parse(record.recentTools) as { tool: string; at: string }[]).filter((item) => item.tool !== tool);
    recent.unshift({ tool, at: new Date().toISOString() });
    await prisma.user.update({ where: { id: user.id }, data: { recentTools: JSON.stringify(recent.slice(0, 5)) } });
    return { ok: true };
  });

  app.patch("/files/:id", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const { folder } = request.body as { folder?: string };
    if (!folder || !FOLDERS.includes(folder)) return reply.code(400).send({ error: "Choose a folder." });
    const file = await prisma.file.findFirst({ where: { id, ownerId: user.id } });
    if (!file) return reply.code(404).send({ error: "We could not find that file." });
    await prisma.file.update({ where: { id }, data: { folder } });
    return { ok: true };
  });

  app.get("/plans", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    return {
      current: user.plan,
      plans: Object.values(PLANS).map((plan) => ({
        id: plan.id,
        label: plan.label,
        storage: plan.storageBytes,
        maxFile: plan.maxFileBytes,
        retentionHours: plan.retentionHours,
      })),
    };
  });

  app.post("/plan", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return;
    const { plan } = request.body as { plan?: string };
    if (!plan || !(plan in PLANS)) return reply.code(400).send({ error: "Choose a plan." });
    await prisma.user.update({ where: { id: user.id }, data: { plan: plan as PlanId } });
    return { plan };
  });
}

export type { ToolId };
