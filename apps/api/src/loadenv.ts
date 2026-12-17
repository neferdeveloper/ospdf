import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Kok dizindeki .env dosyasini okur. Var olan ortam degiskenlerini ezmez. */
export function loadEnv(): void {
  const path = resolve(process.cwd(), "../../.env");
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || !match[1] || match[1] in process.env) continue;
    process.env[match[1]] = (match[2] ?? "").replace(/^"|"$/g, "");
  }
}
