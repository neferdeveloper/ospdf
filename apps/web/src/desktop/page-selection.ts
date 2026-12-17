type ErrorResult = { error: string };
type Result = ErrorResult | { status: string };
type Span = { start: number; end: number };

export const rangeTools = new Set(["split", "organize", "extract-pages", "remove-pages", "rotate", "crop", "pdf-to-jpg"]);
const FORMAT = "Sayfaları 1-3, 5 biçiminde yaz. Boş aralık bırakma.";
const ALL = "all";

function span(part: string, count?: number): Span | ErrorResult {
  const match = part.trim().match(/^([0-9]+)(?:\s*-\s*([0-9]+))?$/);
  if (!match) return { error: FORMAT };
  const start = Number(match[1]), end = Number(match[2] ?? match[1]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || (count !== undefined && end > count)) {
    return { error: count === undefined ? "Pozitif sayfa numaraları kullan." : `Sayfalar 1 ile ${count} arasında olmalı.` };
  }
  if (start > end) return { error: "Aralık küçük sayfadan büyük sayfaya yazılmalı." };
  return { start, end };
}

function uniqueCount(parts: Span[]): number {
  const sorted = [...parts].sort((a, b) => a.start - b.start);
  let right = 0;
  let size = 0;
  for (const { start, end } of sorted) {
    size += Math.max(0, end - Math.max(right, start - 1));
    right = Math.max(right, end);
  }
  return size;
}

export function describeSelection(tool: string, value: string, count?: number): Result {
  const text = value.trim().replace(/[–—−]/g, "-");
  const split = tool === "split";
  const all = !text || text.toLowerCase() === ALL;
  if (split && !text) return { error: "Her çıktı için en az bir sayfa veya aralık yaz." };
  if (tool === "remove-pages" && all) return { error: "Silinecek sayfaları yaz. Belgede en az bir sayfa kalmalı." };
  const parsed = !all ? text.split(",").map((t) => span(t, count)) : [];
  for (const range of parsed) if ("error" in range) return range;
  const parts = parsed as Span[];
  if (split) return { status: `${all ? 1 : parts.length} ayrı PDF oluşturulacak.` };
  if (count === undefined) return { status: "" };
  const distinct = all ? count : uniqueCount(parts);
  if (tool === "remove-pages") {
    if (distinct >= count) return { error: "Belgede en az bir sayfa kalmalı." };
    return { status: `${distinct} sayfa çıkarılacak, ${count - distinct} sayfa kalacak.` };
  }
  const copies = all || ["rotate", "crop", "pdf-to-jpg"].includes(tool)
    ? distinct
    : parts.reduce((sum, { start, end }) => sum + end - start + 1, 0);
  return { status: `${count} sayfadan ${copies} sayfalık seçim.` };
}
