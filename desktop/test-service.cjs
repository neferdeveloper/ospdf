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
    return process.stdout.write(JSON.stringify({ tessdata: process.env.TESSDATA_PREFIX, engine: "1.0.0" }));
  if (tool === "selftest")
    return process.stdout.write(JSON.stringify({
      ok: fs.existsSync(path.join(process.env.OSPDF_ENGINE_OVERRIDE, "pymupdf", "__init__.py"))
    }));
  fs.mkdirSync(outputDir, { recursive: true });
  const out = path.join(outputDir, tool === "word-to-pdf" ? "belge.pdf" : "donduruldu.pdf");
  fs.writeFileSync(out, "x");
  process.stdout.write(JSON.stringify({ outputs: [out] }));
});
`;

// A deterministic ZIP with empty, stored entries. A stub engine is used to test
// the bounded import screening, not full Office/image decoding.
function zipBytes(names) {
  const files = [], directory = [];
  let offset = 0;
  for (const item of names) {
    const name = Buffer.from(item);
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(name.length, 26);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    files.push(local, name);
    directory.push(central, name);
    offset += local.length + name.length;
  }
  const dir = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, dir, end]);
}
const pdfHeader = Buffer.from("%PDF-1.7\n");
const pngHeader = (() => {
  const bytes = Buffer.alloc(33);
  Buffer.from("89504e470d0a1a0a", "hex").copy(bytes);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12);
  bytes.writeUInt32BE(1, 16);
  bytes.writeUInt32BE(1, 20);
  return bytes;
})();
const jpegHeader = Buffer.from("ffd8ffc0000b080001000101011100ffd9", "hex");
const oleHeader = (() => {
  const bytes = Buffer.alloc(512);
  Buffer.from("d0cf11e0a1b11ae1", "hex").copy(bytes);
  return bytes;
})();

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
  const add = async (name, bytes = name.endsWith(".docx")
    ? zipBytes(["[Content_Types].xml", "word/document.xml"])
    : pdfHeader) => {
    const source = path.join(root, name);
    await fs.writeFile(source, bytes);
    return (await service.importPaths([source]))[0];
  };
  const close = async () => {
    await service.close();
    await fs.rm(root, { recursive: true, force: true });
  };
  return { root, dataDir, bundled, call, run, add, close, url: service.url };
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

test("both import paths reject mismatched formats and oversized image headers", async (t) => {
  const app = await start();
  t.after(app.close);
  const send = (name, bytes) =>
    fetch(app.url + "/api/import", {
      method: "POST",
      headers: { "x-file-name": encodeURIComponent(name) },
      body: bytes,
    });
  const validInputs = [
    ["ok.PDF", pdfHeader],
    ["a.png", pngHeader],
    ["a.jpg", jpegHeader],
    ["a.jpeg", jpegHeader],
    ["a.doc", oleHeader],
    ["a.xls", oleHeader],
    ["a.ppt", oleHeader],
    ["a.docx", zipBytes(["[Content_Types].xml", "word/document.xml"])],
    ["a.xlsx", zipBytes(["[Content_Types].xml", "xl/workbook.xml"])],
    ["a.pptx", zipBytes(["[Content_Types].xml", "ppt/presentation.xml"])],
  ];
  for (const [name, bytes] of validInputs) {
    assert.equal((await send(name, bytes)).status, 201, name);
    assert.equal((await app.add(name, bytes)).name, name);
  }
  const huge = Buffer.from(pngHeader);
  huge.writeUInt32BE(1000000, 16);
  const invalidInputs = [
    ["fake.pdf", Buffer.from("not a document")],
    ["fake.png", jpegHeader],
    ["fake.doc", pdfHeader],
    ["fake.docx", zipBytes(["[Content_Types].xml", "xl/workbook.xml"])],
    ["fake.pptx", zipBytes(["[Content_Types].xml", "ppt/presentation.xml", "../x"])],
    ["huge.png", huge],
  ];
  for (const [name, bytes] of invalidInputs) {
    assert.equal((await send(name, bytes)).status, 415, name);
    await assert.rejects(app.add(name, bytes), /içerik biçimi/);
  }
  const library = await app.call("/api/files");
  assert.equal(library.files.length, 2 * validInputs.length);
});

function mockEngineUpdate(t, wheel, bytes, version = "1.2.3") {
  const local = globalThis.fetch;
  let downloads = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).startsWith("http://127.0.0.1")) return local(url, init);
    if (String(url).startsWith("https://pypi.org/"))
      return new Response(JSON.stringify({
        info: { version },
        urls: [{
          filename: "pymupdf-1.2.3-cp39-abi3-win_amd64.whl",
          url: "https://files.pythonhosted.org/packages/pymupdf.whl",
          ...wheel,
        }],
      }));
    if (String(url) === "https://files.pythonhosted.org/packages/pymupdf.whl") {
      assert.equal(init.redirect, "error");
      downloads++;
      return new Response(bytes);
    }
    return new Response("offline", { status: 503 });
  });
  return () => downloads;
}

const dummyWheel = zipBytes(["pymupdf/__init__.py"]);
for (const [label, wheel, version, expectedDownloads] of [
  ["absent hash", {}, "1.2.3", 0],
  ["invalid hash", { digests: { sha256: "abc" } }, "1.2.3", 0],
  ["wrong hash", { digests: { sha256: "0".repeat(64) } }, "1.2.3", 1],
  ["invalid version", { digests: { sha256: "0".repeat(64) } }, "invalid", 0],
  ["non-official URL", {
    digests: { sha256: "0".repeat(64) }, url: "https://example.invalid/wheel.whl",
  }, "1.2.3", 0],
]) {
  test("engine rejects " + label + " before installation", async (t) => {
    const app = await start();
    t.after(app.close);
    const downloads = mockEngineUpdate(t, wheel, dummyWheel, version);
    const result = await app.call("/api/updates", { install: true });
    assert.equal(result.installedEngine, null);
    assert.ok(result.errors.some((e) => e.startsWith("PDF motoru:")));
    assert.equal(downloads(), expectedDownloads);
    await assert.rejects(fs.stat(path.join(app.dataDir, "engine-override", "current.json")));
    const entries = await fs.readdir(path.join(app.dataDir, "engine-override")).catch(() => []);
    assert.deepEqual(entries, []);
  });
}

test("engine accepts verified archive and probes it before activation", async (t) => {
  const app = await start();
  t.after(app.close);
  const downloads = mockEngineUpdate(t, {
    digests: { sha256: createHash("sha256").update(dummyWheel).digest("hex") },
  }, dummyWheel);
  const result = await app.call("/api/updates", { install: true });
  assert.equal(result.installedEngine, "1.2.3");
  assert.equal(downloads(), 1);
  const pointer = JSON.parse(await fs.readFile(path.join(app.dataDir, "engine-override", "current.json"), "utf8"));
  assert.ok((await fs.stat(path.join(pointer.dir, "pymupdf", "__init__.py"))).isFile());
});
