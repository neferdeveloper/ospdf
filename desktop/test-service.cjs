// Local service checks with a stand-in engine; no Electron, network or Python.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { createService } = require("./service.cjs");

const FAKE_ENGINE = `
const fs = require("node:fs"), path = require("node:path");
let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  const { tool, outputDir, options } = JSON.parse(input);
  if (tool === "repair") { process.stderr.write("Traceback: boom"); process.exit(3); }
  if (tool === "capabilities")
    return process.stdout.write(JSON.stringify({ tessdata: process.env.TESSDATA_PREFIX }));
  fs.mkdirSync(outputDir, { recursive: true });
  const out = path.join(outputDir, tool === "word-to-pdf" ? "belge.pdf" : "donduruldu.pdf");
  fs.writeFileSync(out, "x");
  process.stdout.write(JSON.stringify({ outputs: [out] }));
});
`;

async function start(prepare) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ospdf-service-"));
  const fake = path.join(root, "engine.js");
  const bundled = path.join(root, "bundled");
  const dataDir = path.join(root, "data");
  await fs.writeFile(fake, FAKE_ENGINE);
  await fs.mkdir(bundled);
  for (const language of ["tur", "eng"])
    await fs.writeFile(
      path.join(bundled, `${language}.traineddata`),
      `bundled ${language}`,
    );
  if (prepare) await prepare(dataDir);
  const service = await createService({
    dataDir,
    webDir: root,
    engine: { command: process.execPath, args: [fake] },
    tessdata: bundled,
  });
  const call = async (route, body) => {
    const response = await fetch(service.url + route, {
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
    });
    return response.json();
  };
  const run = async (tool, fileId) => {
    const { id } = await call("/api/jobs", { tool, fileIds: [fileId] });
    for (;;) {
      const job = await call(`/api/jobs/${id}`);
      if (!["queued", "processing"].includes(job.status)) return job;
      await new Promise((r) => setTimeout(r, 25));
    }
  };
  const add = async (name) => {
    const source = path.join(root, name);
    await fs.writeFile(source, "x");
    return (await service.importPaths([source]))[0];
  };
  const close = async () => {
    await service.close();
    await fs.rm(root, { recursive: true, force: true });
  };
  return { root, dataDir, bundled, call, run, add, close };
}

const read = (folder, language) =>
  fs.readFile(path.join(folder, `${language}.traineddata`), "utf8");

test("results are named after their source without collisions", async (t) => {
  const app = await start();
  t.after(app.close);
  const pdf = await app.add("Fatura 2026.pdf");
  const first = await app.run("rotate", pdf.id);
  const second = await app.run("rotate", pdf.id);
  const office = await app.run("word-to-pdf", (await app.add("Rapor.docx")).id);
  assert.equal(first.output.name, "Fatura 2026-donduruldu.pdf");
  assert.equal(second.output.name, "Fatura 2026-donduruldu (2).pdf");
  assert.equal(office.output.name, "Rapor.pdf");
});

test("a crashed engine gives a readable message", async (t) => {
  const app = await start();
  t.after(app.close);
  t.mock.method(console, "error", () => {});
  const job = await app.run("repair", (await app.add("a.pdf")).id);
  assert.equal(job.status, "failed");
  assert.match(job.error, /^PDF motoru beklenmedik şekilde durdu/);
});

test("a half-downloaded language folder is completed at start", async (t) => {
  const app = await start(async (dataDir) => {
    await fs.mkdir(path.join(dataDir, "tessdata"), { recursive: true });
    await fs.writeFile(
      path.join(dataDir, "tessdata", "eng.traineddata"),
      "newer eng",
    );
  });
  t.after(app.close);
  const { tessdata } = await app.call("/api/capabilities");
  assert.equal(tessdata, path.join(app.dataDir, "tessdata"));
  assert.equal(await read(tessdata, "eng"), "newer eng");
  assert.equal(await read(tessdata, "tur"), "bundled tur");
});

test("OCR update installs only verified files and reports the rest", async (t) => {
  const app = await start();
  t.after(app.close);
  const local = globalThis.fetch;
  const fresh = (language) => Buffer.from(`fresh ${language}`);
  const blob = (bytes) =>
    createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  const reply = (value) => new Response(JSON.stringify(value));
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).startsWith("http://127.0.0.1")) return local(url, init);
    const address = String(url);
    const language = /tur/.test(address) ? "tur" : "eng";
    if (address.includes("pypi.org"))
      return new Response("offline", { status: 503 });
    if (address.includes("/commits?")) return reply([{ sha: "c1" }]);
    // Turkish arrives intact; English does not match the published hash.
    if (address.includes("/contents/"))
      return reply({ sha: language === "tur" ? blob(fresh("tur")) : "0".repeat(40) });
    assert.ok(address.includes("/c1/"), "download is pinned to the checked commit");
    return new Response(fresh(language));
  });
  const result = await app.call("/api/updates", { install: true });
  assert.deepEqual(result.installedOcr, ["tur"]);
  assert.ok(result.errors.some((e) => /OCR: eng: .*doğrulanamadı/.test(e)));
  const folder = path.join(app.dataDir, "tessdata");
  assert.equal(await read(folder, "tur"), "fresh tur");
  assert.equal(await read(folder, "eng"), "bundled eng");
  assert.deepEqual((await fs.readdir(folder)).sort(), [
    "eng.traineddata",
    "tur.traineddata",
  ]);
});
