import { rm } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "./db.js";
import { env } from "./env.js";

/** Saklama suresi dolan dosyalari hem kayittan hem diskten siler. */
export async function removeExpired(): Promise<number> {
  const expired = await prisma.file.findMany({ where: { expiresAt: { lt: new Date() } } });
  for (const file of expired) {
    await rm(join(env.storageDir, file.id), { force: true });
  }
  if (expired.length > 0) {
    await prisma.file.deleteMany({ where: { id: { in: expired.map((file) => file.id) } } });
  }
  return expired.length;
}
