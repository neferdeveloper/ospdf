import { createHash } from "node:crypto";
import { prisma } from "./db.js";

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Eklemeli olay gunlugu. Kayitlar silinmez. */
export async function logEvent(kind: string, fileId: string | null, detail: Record<string, unknown>): Promise<void> {
  await prisma.event.create({ data: { kind, fileId, detail: JSON.stringify(detail) } });
}
