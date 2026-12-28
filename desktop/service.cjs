const { createServer } = require("node:http");
const { randomUUID, createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const { createReadStream } = require("node:fs");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { MAX_IMPORT_BYTES, validateInput } = require("./input-validation.cjs");

const execFileAsync = promisify(execFile);

const CACHE_FOLDERS = [
  "Cache",
  "Code Cache",
  "GPUCache",
  "DawnCache",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GraphiteDawnCache",
  "ShaderCache",
  "GrShaderCache",
  "Crashpad",
  "blob_storage",
];
const PYPI_URL = "https://pypi.org/pypi/pymupdf/json";
const TESSDATA_API =
  "https://api.github.com/repos/tesseract-ocr/tessdata_fast/commits?per_page=1&path=";
const TESSDATA_CONTENTS =
  "https://api.github.com/repos/tesseract-ocr/tessdata_fast/contents/";
const TESSDATA_RAW =
  "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/";
const OCR_LANGUAGES = ["tur", "eng"];

const folderSize = async (target) => {
  let total = 0;
  const walk = async (current) => {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else {
        try {
          total += (await fs.stat(full)).size;
        } catch {
          /* kilitli dosyayı atla */
        }
      }
    }
  };
  await walk(target);
  return total;
};

const versionParts = (value) =>
  String(value || "")
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(Number);

const isNewer = (candidate, current) => {
  const a = versionParts(candidate);
  const b = versionParts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i] || 0;
    const right = b[i] || 0;
    if (left !== right) return left > right;
  }
  return false;
};

const MIME = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".ppt": "application/vnd.ms-powerpoint",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".zip": "application/zip",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
const INPUT_EXT = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".docx",
  ".doc",
  ".xlsx",
  ".xls",
  ".pptx",
  ".ppt",
]);
const TOOLS = new Set([
  "merge",
  "split",
  "organize",
  "rotate",
  "remove-pages",
  "extract-pages",
  "compress",
  "jpg-to-pdf",
  "pdf-to-jpg",
  "word-to-pdf",
  "excel-to-pdf",
  "ppt-to-pdf",
  "pdf-to-word",
  "pdf-to-excel",
  "pdf-to-ppt",
  "pdf-to-text",
  "pdf-to-markdown",
  "sign",
  "edit",
  "watermark",
  "redact",
  "ocr",
  "page-numbers",
  "crop",
  "protect",
  "unlock",
  "repair",
  "extract-images",
  "compare",
  "metadata",
  "flatten",
  "fill-forms",
]);
const FOLDERS = ["Documents", "Projects", "Personal", "Archive"];
const LABEL = {
  size: (bytes) =>
    bytes < 1024 * 1024
      ? `${Math.round(bytes / 1024)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`,
};

async function createService({
  dataDir,
  webDir,
  engine,
  tessdata,
  token,
  printHtml,
  cacheDirs = [],
}) {
  await fs.mkdir(path.join(dataDir, "files"), { recursive: true });
  await fs.mkdir(path.join(dataDir, "temp"), { recursive: true });
  const updatesPath = path.join(dataDir, "updates.json");
  const overrideRoot = path.join(dataDir, "engine-override");
  const userTessdata = path.join(dataDir, "tessdata");
  let engineOverride = null;
  try {
    const pointer = JSON.parse(
      await fs.readFile(path.join(overrideRoot, "current.json"), "utf8"),
    );
    if (
      pointer?.dir &&
      (await fs.stat(path.join(pointer.dir, "pymupdf"))).isDirectory()
    )
      engineOverride = pointer.dir;
  } catch {
    engineOverride = null;
  }
  let updateState = {};
  try {
    updateState = JSON.parse(await fs.readFile(updatesPath, "utf8"));
  } catch {
    updateState = { ocr: {} };
  }
  const saveUpdateState = async () => {
    await fs.writeFile(updatesPath, JSON.stringify(updateState));
  };
  const languageFile = (folder, language) =>
    path.join(folder, `${language}.traineddata`);
  const exists = (target) =>
    fs.stat(target).then(
      () => true,
      () => false,
    );
  // Tesseract reads one folder, so the user folder needs every language:
  // fill the ones that were never downloaded with the bundled copies.
  const completeUserTessdata = async () => {
    for (const language of OCR_LANGUAGES) {
      const target = languageFile(userTessdata, language);
      if (await exists(target)) continue;
      await fs.copyFile(languageFile(tessdata, language), target + ".tmp");
      await fs.rename(target + ".tmp", target);
      if (updateState.ocr) delete updateState.ocr[language];
    }
  };
  let activeTessdata = tessdata;
  const downloaded = await Promise.all(
    OCR_LANGUAGES.map((l) => exists(languageFile(userTessdata, l))),
  );
  if (downloaded.some(Boolean)) {
    try {
      await completeUserTessdata();
      activeTessdata = userTessdata;
    } catch {
      activeTessdata = tessdata;
    }
  }
  const indexPath = path.join(dataDir, "library.json");
  let store;
  try {
    store = JSON.parse(await fs.readFile(indexPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT")
      throw new Error(
        "Yerel kütüphane okunamadı. library.json dosyasının yedeğini kontrol edin.",
      );
    store = { files: [], jobs: [], recent: [] };
  }
  store.jobs = store.jobs.map((j) =>
    ["queued", "processing"].includes(j.status)
      ? {
          ...j,
          status: "failed",
          error:
            "Uygulama kapandığı için işlem kesildi. Yeniden başlatabilirsiniz.",
        }
      : j,
  );
  const running = new Set();
  let persistChain = Promise.resolve();
  const persist = () => {
    const snapshot = JSON.stringify(store);
    persistChain = persistChain
      .catch(() => {})
      .then(async () => {
        await fs.writeFile(indexPath + ".tmp", snapshot);
        await fs.rename(indexPath + ".tmp", indexPath);
      });
    return persistChain;
  };
  await persist();
  const filePath = (id) => path.join(dataDir, "files", id);
  const getFile = (id) => {
    const f = store.files.find((f) => f.id === id);
    if (!f)
      throw Object.assign(new Error("Dosya bulunamadı."), { status: 404 });
    return f;
  };
  const readBody = async (req, max = 12 * 1024 * 1024) => {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > max)
        throw Object.assign(
          new Error("Dosya tek işlemde 500 MB sınırını aşıyor."),
          { status: 413 },
        );
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  const jsonBody = async (req) =>
    JSON.parse((await readBody(req)).toString("utf8") || "{}");
  const worker = (tool, paths, options = {}, extraEnv = {}) =>
    new Promise((resolve, reject) => {
      const out = path.join(dataDir, "temp", randomUUID());
      const child = spawn(engine.command, [...engine.args], {
        windowsHide: true,
        env: {
          ...process.env,
          PYTHONIOENCODING: "utf-8",
          TESSDATA_PREFIX: activeTessdata,
          ...(engineOverride ? { OSPDF_ENGINE_OVERRIDE: engineOverride } : {}),
          ...extraEnv,
        },
        stdio: ["pipe", "pipe", "pipe"],
      });
      running.add(child);
      const timer = setTimeout(
        () => {
          child.kill();
          reject(
            new Error(
              "İşlem süre sınırını aştı. Daha az sayfayla tekrar deneyin.",
            ),
          );
        },
        15 * 60 * 1000,
      );
      let stdout = "",
        stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr = (stderr + chunk).slice(-4000);
      });
      child.on("error", (error) => {
        clearTimeout(timer);
        running.delete(child);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        running.delete(child);
        let response = null;
        try {
          response = JSON.parse(stdout);
        } catch {
          console.error(`PDF motoru durdu (${code}):`, stderr);
        }
        if (response && !response.error)
          return resolve({ ...response, tempDir: out });
        void fs.rm(out, { recursive: true, force: true });
        reject(
          new Error(
            response?.error ||
              "PDF motoru beklenmedik şekilde durdu. Dosyayı kontrol edip tekrar deneyin.",
          ),
        );
      });
      child.stdin.on("error", () => {});
      child.stdin.end(JSON.stringify({ tool, paths, options, outputDir: out }));
    });
  const importBytes = async (name, bytes, extra = {}) => {
    const id = randomUUID();
    const file = {
      id,
      name: path.basename(name),
      bytes: bytes.length,
      size: LABEL.size(bytes.length),
      mime:
        MIME[path.extname(name).toLowerCase()] || "application/octet-stream",
      folder: "Documents",
      createdAt: new Date().toISOString(),
      sha256: createHash("sha256").update(bytes).digest("hex"),
      version: 1,
      ...extra,
    };
    await fs.writeFile(filePath(id), bytes);
    store.files.unshift(file);
    await persist();
    return file;
  };
  const importPaths = async (paths) => {
    const imported = [];
    for (const source of paths) {
      if (!INPUT_EXT.has(path.extname(source).toLowerCase()))
        throw new Error("PDF, Office, JPG veya PNG dosyası seçin.");
      const info = await fs.stat(source);
      if (!info.isFile()) throw new Error("Normal bir dosya seçin.");
      if (info.size > MAX_IMPORT_BYTES)
        throw new Error("Dosya 500 MB sınırını aşıyor.");
      const bytes = await fs.readFile(source);
      validateInput(path.basename(source), bytes);
      imported.push(await importBytes(path.basename(source), bytes));
    }
    return imported;
  };
  // Name results after their source so they stay recognisable in the library.
  const outputName = (tool, produced, input) => {
    let name = produced;
    if (input) {
      const stem = Array.from(path.parse(input).name).slice(0, 100).join("");
      name = ["word-to-pdf", "excel-to-pdf", "ppt-to-pdf"].includes(tool)
        ? stem + path.extname(produced)
        : `${stem}-${produced}`;
    }
    const { name: base, ext } = path.parse(name);
    for (let n = 2; store.files.some((f) => f.name === name); n += 1)
      name = `${base} (${n})${ext}`;
    return name;
  };
  let queue = Promise.resolve();
  const executeJob = async (job, options) => {
    let output;
    try {
      job.status = "processing";
      await persist();
      const files = job.inputIds.map(getFile);
      output =
        job.tool === "html-to-pdf"
          ? await printHtml(options.html)
          : await worker(
              job.tool,
              files.map((f) => filePath(f.id)),
              { ...options, inputNames: files.map((f) => f.name) },
            );
      job.outputIds = [];
      for (const source of output.outputs) {
        const bytes = await fs.readFile(source);
        const name = outputName(job.tool, path.basename(source), files[0]?.name);
        const saved = await importBytes(name, bytes, {
          sourceId: files[0]?.id,
          version: (files[0]?.version || 0) + 1,
          jobId: job.id,
        });
        job.outputIds.push(saved.id);
      }
      job.status = "done";
      job.finishedAt = new Date().toISOString();
    } catch (error) {
      job.status = "failed";
      job.error = error.message;
    } finally {
      if (output?.tempDir)
        await fs.rm(output.tempDir, { recursive: true, force: true });
      await persist();
    }
  };
  const maintenanceReport = async () => {
    const sizes = await Promise.all([
      folderSize(path.join(dataDir, "temp")),
      ...cacheDirs.map((dir) => folderSize(dir)),
    ]);
    return {
      tempBytes: sizes[0],
      cacheBytes: sizes.slice(1).reduce((total, value) => total + value, 0),
      libraryBytes: store.files.reduce((total, file) => total + file.bytes, 0),
      filesCount: store.files.length,
      historyCount: store.jobs.length,
      recentCount: (store.recent || []).length,
      dataDir,
    };
  };
  const cleanStorage = async (options = {}) => {
    if (
      options.files &&
      (running.size ||
        store.jobs.some((job) =>
          ["queued", "processing"].includes(job.status),
        ))
    )
      throw new Error(
        "İşlem sürerken kütüphane temizlenemez. İşlem bitince tekrar deneyin.",
      );
    const before = await maintenanceReport();
    if (options.temp) {
      const target = path.join(dataDir, "temp");
      let entries = [];
      try {
        entries = await fs.readdir(target);
      } catch {
        entries = [];
      }
      for (const name of entries)
        await fs
          .rm(path.join(target, name), { recursive: true, force: true })
          .catch(() => {});
    }
    if (options.cache)
      for (const dir of cacheDirs)
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    if (options.history) store.jobs = [];
    if (options.recent) store.recent = [];
    if (options.history || options.recent) await persist();
    if (options.files) {
      for (const file of store.files)
        await fs.rm(filePath(file.id), { force: true }).catch(() => {});
      store.files = [];
      store.jobs = [];
      store.recent = [];
      await persist();
    }
    const after = await maintenanceReport();
    const freedBytes = Math.max(
      0,
      before.tempBytes +
        before.cacheBytes +
        before.libraryBytes -
        (after.tempBytes + after.cacheBytes + after.libraryBytes),
    );
    return { freedBytes, report: after };
  };
  const engineInfo = async () => {
    const info = await worker("capabilities", [], {});
    await fs.rm(info.tempDir, { recursive: true, force: true }).catch(() => {});
    return info.engine || "";
  };
  const latestEngine = async () => {
    const response = await fetch(PYPI_URL, {
      headers: { "User-Agent": "OSPDF/1.0" },
    });
    if (!response.ok)
      throw new Error(`PyPI sunucusu yanıt vermedi (${response.status}).`);
    const data = await response.json();
    const wheels = Array.isArray(data.urls) ? data.urls : [];
    const wheel =
      wheels.find((item) => /cp\d+[-.]abi3-win_amd64\.whl$/i.test(item.filename)) ||
      wheels.find((item) => /win_amd64\.whl$/i.test(item.filename));
    if (!wheel)
      throw new Error("Windows için uygun PDF motoru paketi bulunamadı.");
    const sha256 = wheel.digests?.sha256;
    if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(sha256))
      throw new Error("PDF motoru için geçerli SHA-256 bilgisi bulunamadı.");
    const version = data.info?.version;
    // The version becomes a directory name. Reject any path or non-release text.
    if (typeof version !== "string" ||
        !/^\d+(?:\.\d+){1,3}(?:(?:a|b|rc|\.post|\.dev)\d+)?$/i.test(version))
      throw new Error("PDF motoru sürüm bilgisi geçersiz.");
    const url = new URL(wheel.url);
    if (url.origin !== "https://files.pythonhosted.org" ||
        url.username || url.password)
      throw new Error("PDF motoru indirme adresi doğrulanamadı.");
    return { version, url: url.href, sha256: sha256.toLowerCase() };
  };
  const downloadFile = async (url, target) => {
    const limit = 256 * 1024 * 1024;
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(120_000),
      headers: { "User-Agent": "OSPDF/1.0" },
    });
    if (!response.ok)
      throw new Error(`İndirme başarısız oldu (${response.status}).`);
    if (!response.body || Number(response.headers.get("content-length")) > limit) {
      await response.body?.cancel();
      throw new Error("Motor paketi boyut sınırını aşıyor.");
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > limit) throw new Error("Motor paketi boyut sınırını aşıyor.");
      chunks.push(Buffer.from(chunk));
    }
    const buffer = Buffer.concat(chunks);
    await fs.writeFile(target, buffer);
    return buffer;
  };
  const extractZip = async (zipPath, destination) => {
    await fs.mkdir(destination, { recursive: true });
    try {
      await execFileAsync("tar", ["-xf", zipPath, "-C", destination], {
        windowsHide: true,
      });
      return;
    } catch {
      /* tar yoksa PowerShell ile dene */
    }
    const copy = zipPath.replace(/\.whl$/i, ".zip");
    await fs.copyFile(zipPath, copy);
    const quote = (value) => `'${value.replace(/'/g, "''")}'`;
    try {
      await execFileAsync(
        "powershell",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `Expand-Archive -LiteralPath ${quote(copy)} -DestinationPath ${quote(destination)} -Force`,
        ],
        { windowsHide: true },
      );
    } catch {
      throw new Error("Güncelleme paketi açılamadı.");
    }
  };
  const installEngineUpdate = async () => {
    const current = await engineInfo();
    const latest = await latestEngine();
    if (!isNewer(latest.version, current))
      return { installed: false, current, latest: latest.version };
    const staging = path.join(overrideRoot, `staging-${randomUUID()}`);
    const expanded = `${staging}-x`;
    await fs.mkdir(staging, { recursive: true });
    try {
      const wheelPath = path.join(staging, "engine.whl");
      const bytes = await downloadFile(latest.url, wheelPath);
      const digest = createHash("sha256").update(bytes).digest("hex");
      if (digest !== latest.sha256)
        throw new Error("İndirilen motor paketi doğrulanamadı.");
      await extractZip(wheelPath, expanded);
      const packageDir = path.join(expanded, "pymupdf");
      const packageStat = await fs.stat(packageDir).catch(() => null);
      if (!packageStat?.isDirectory())
        throw new Error("Güncelleme paketinde motor bulunamadı.");
      const target = path.join(overrideRoot, "versions", latest.version);
      await fs.rm(target, { recursive: true, force: true });
      await fs.mkdir(target, { recursive: true });
      await fs.rename(packageDir, path.join(target, "pymupdf"));
      try {
        const probe = await worker(
          "selftest",
          [],
          {},
          { OSPDF_ENGINE_OVERRIDE: target },
        );
        await fs
          .rm(probe.tempDir, { recursive: true, force: true })
          .catch(() => {});
        if (!probe?.ok)
          throw new Error("Yeni motor doğrulanamadı; önceki sürüm korunuyor.");
      } catch (error) {
        await fs.rm(target, { recursive: true, force: true }).catch(() => {});
        throw error;
      }
      await fs.writeFile(
        path.join(overrideRoot, "current.json"),
        JSON.stringify({
          version: latest.version,
          dir: target,
          installedAt: new Date().toISOString(),
        }),
      );
      engineOverride = target;
      updateState.engine = {
        version: latest.version,
        installedAt: new Date().toISOString(),
      };
      await saveUpdateState();
      return { installed: true, current, latest: latest.version };
    } finally {
      await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
      await fs.rm(expanded, { recursive: true, force: true }).catch(() => {});
    }
  };
  const remoteOcrVersion = async (language) => {
    const response = await fetch(
      TESSDATA_API + encodeURIComponent(`${language}.traineddata`),
      {
        headers: {
          "User-Agent": "OSPDF/1.0",
          Accept: "application/vnd.github+json",
        },
      },
    );
    if (!response.ok)
      throw new Error(`OCR sunucusu yanıt vermedi (${response.status}).`);
    const commits = await response.json();
    return Array.isArray(commits) && commits[0]?.sha ? commits[0].sha : null;
  };
  // GitHub publishes each file's git blob hash; compare it with what arrived.
  const downloadLanguage = async (language, commit) => {
    const name = `${language}.traineddata`;
    const listing = await fetch(`${TESSDATA_CONTENTS}${name}?ref=${commit}`, {
      headers: {
        "User-Agent": "OSPDF/1.0",
        Accept: "application/vnd.github+json",
      },
    });
    if (!listing.ok)
      throw new Error(`OCR sunucusu yanıt vermedi (${listing.status}).`);
    const expected = (await listing.json()).sha;
    const response = await fetch(`${TESSDATA_RAW}${commit}/${name}`, {
      headers: { "User-Agent": "OSPDF/1.0" },
    });
    if (!response.ok)
      throw new Error(`İndirme başarısız oldu (${response.status}).`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const digest = createHash("sha1")
      .update(`blob ${buffer.length}\0`)
      .update(buffer)
      .digest("hex");
    if (!expected || digest !== expected)
      throw new Error("İndirilen dil dosyası doğrulanamadı.");
    return buffer;
  };
  const installOcrUpdate = async () => {
    const installed = [];
    const failed = [];
    await fs.mkdir(userTessdata, { recursive: true });
    for (const language of OCR_LANGUAGES) {
      const target = languageFile(userTessdata, language);
      const partial = `${target}.tmp`;
      try {
        const remote = await remoteOcrVersion(language);
        if (!remote) throw new Error("Sürüm bilgisi alınamadı.");
        if (updateState.ocr?.[language] === remote && (await exists(target)))
          continue;
        await fs.writeFile(partial, await downloadLanguage(language, remote));
        await fs.rename(partial, target);
        updateState.ocr = { ...(updateState.ocr || {}), [language]: remote };
        installed.push(language);
      } catch (error) {
        failed.push(`${language}: ${error.message}`);
      } finally {
        await fs.rm(partial, { force: true }).catch(() => {});
      }
    }
    if (installed.length) {
      await completeUserTessdata();
      activeTessdata = userTessdata;
      await saveUpdateState();
    }
    return { installed, failed };
  };
  const updateStatus = async () => {
    let current = "";
    try {
      current = await engineInfo();
    } catch {
      /* motor bilgisi alınamadı */
    }
    let latest = null;
    let engineError = null;
    try {
      latest = (await latestEngine()).version;
    } catch (error) {
      engineError = error.message;
    }
    const ocr = {};
    let ocrError = null;
    for (const language of OCR_LANGUAGES) {
      let remote = null;
      try {
        remote = await remoteOcrVersion(language);
      } catch (error) {
        ocrError = error.message;
      }
      const local = updateState.ocr?.[language] || null;
      ocr[language] = {
        local,
        remote,
        available: Boolean(remote && remote !== local),
      };
    }
    return {
      engine: {
        current,
        latest,
        available: Boolean(latest && isNewer(latest, current)),
        error: engineError,
      },
      ocr,
      ocrError,
      activeEngine: engineOverride,
    };
  };
  const json = (res, value, code = 200) => {
    res.writeHead(code, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  const sendFile = (res, p, mime, attachment) => {
    res.writeHead(200, {
      "Content-Type": mime,
      "Cache-Control": "no-store",
      ...(attachment
        ? {
            "Content-Disposition": `attachment; filename="${encodeURIComponent(attachment)}"; filename*=UTF-8''${encodeURIComponent(attachment)}`,
          }
        : {}),
    });
    const stream = createReadStream(p);
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  };
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const route = decodeURIComponent(url.pathname);
      if (token && req.headers["x-ospdf-token"] !== token)
        return json(res, { error: "Bu istek uygulamaya ait değil." }, 403);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      );
      if (route === "/api/health")
        return json(res, { ok: true, desktop: true });
      if (route === "/api/me")
        return json(res, {
          user: {
            id: "local",
            name: "Bu bilgisayar",
            email: "",
            plan: "local",
          },
        });
      if (route === "/api/capabilities") {
        const info = await worker("capabilities", []);
        await fs.rm(info.tempDir, { recursive: true, force: true });
        return json(res, { ...info, dataDir });
      }
      if (route === "/api/maintenance" && req.method === "GET")
        return json(res, await maintenanceReport());
      if (route === "/api/maintenance/clean" && req.method === "POST")
        return json(res, await cleanStorage(await jsonBody(req)));
      if (route === "/api/updates" && req.method === "POST") {
        const { install } = await jsonBody(req);
        const result = {
          installedEngine: null,
          installedOcr: [],
          errors: [],
        };
        if (install) {
          try {
            const outcome = await installEngineUpdate();
            if (outcome.installed) result.installedEngine = outcome.latest;
          } catch (error) {
            result.errors.push(`PDF motoru: ${error.message}`);
          }
          try {
            const { installed, failed } = await installOcrUpdate();
            result.installedOcr = installed;
            if (failed.length) result.errors.push(`OCR: ${failed.join(", ")}`);
          } catch (error) {
            result.errors.push(`OCR: ${error.message}`);
          }
        }
        result.status = await updateStatus();
        return json(res, result);
      }
      if (route === "/api/files" && req.method === "GET") {
        const used = store.files.reduce((n, f) => n + f.bytes, 0);
        return json(res, {
          files: store.files,
          storage: {
            used,
            total: 0,
            usedLabel: LABEL.size(used),
            totalLabel: "Yerel disk",
          },
        });
      }
      if (route === "/api/import" && req.method === "POST") {
        const name = decodeURIComponent(
          String(req.headers["x-file-name"] || "belge.pdf"),
        );
        if (!INPUT_EXT.has(path.extname(name).toLowerCase()))
          return json(res, { error: "PDF, Office, JPG veya PNG seçin." }, 415);
        const bytes = await readBody(req, MAX_IMPORT_BYTES);
        validateInput(name, bytes);
        return json(res, await importBytes(name, bytes), 201);
      }
      const fileMatch = route.match(
        /^\/api\/files\/([\w-]+)(?:\/(info|preview))?$/,
      );
      if (fileMatch) {
        const file = getFile(fileMatch[1]);
        if (fileMatch[2] === "info" || fileMatch[2] === "preview") {
          const tool = fileMatch[2];
          const options =
            req.method === "POST"
              ? await jsonBody(req)
              : Object.fromEntries(url.searchParams);
          const output = await worker(tool, [filePath(file.id)], options);
          if (tool === "info") {
            await fs.rm(output.tempDir, { recursive: true, force: true });
            return json(res, output);
          }
          const bytes = await fs.readFile(output.outputs[0]);
          await fs.rm(output.tempDir, { recursive: true, force: true });
          res.writeHead(200, {
            "Content-Type": "image/png",
            "Cache-Control": "no-store",
          });
          return res.end(bytes);
        }
        if (req.method === "DELETE") {
          if (
            store.jobs.some(
              (j) =>
                ["queued", "processing"].includes(j.status) &&
                j.inputIds.includes(file.id),
            )
          )
            return json(
              res,
              {
                error:
                  "Bu dosya işlemde kullanılıyor. İşlem tamamlandıktan sonra kaldırın.",
              },
              409,
            );
          await fs.rm(filePath(file.id), { force: true });
          store.files = store.files.filter((f) => f.id !== file.id);
          await persist();
          return json(res, { ok: true });
        }
        if (req.method === "PATCH") {
          const body = await jsonBody(req);
          if (!FOLDERS.includes(body.folder))
            throw new Error("Geçerli bir klasör seçin.");
          file.folder = body.folder;
          await persist();
          return json(res, { ok: true });
        }
        return sendFile(res, filePath(file.id), file.mime, file.name);
      }
      if (route === "/api/jobs" && req.method === "GET")
        return json(res, {
          jobs: store.jobs
            .slice()
            .reverse()
            .map((j) => ({
              ...j,
              outputs: (j.outputIds || [])
                .map((id) => store.files.find((f) => f.id === id))
                .filter(Boolean),
            })),
        });
      if (route === "/api/jobs" && req.method === "POST") {
        const body = await jsonBody(req);
        const { tool, options = {} } = body;
        const ids = body.fileIds || [];
        if (!TOOLS.has(tool) && tool !== "html-to-pdf")
          throw new Error("Geçerli bir araç seçin.");
        if (
          !Array.isArray(ids) ||
          ids.length > 200 ||
          (tool !== "html-to-pdf" && !ids.length)
        )
          throw new Error("Önce dosya ekleyin.");
        if (new Set(ids).size !== ids.length)
          throw new Error("Aynı dosyayı yalnızca bir kez seçin.");
        if (
          (tool === "merge" && ids.length < 2) ||
          (tool === "compare" && ids.length !== 2)
        )
          throw new Error("Bu işlem için iki PDF seçin.");
        if (
          !["merge", "jpg-to-pdf", "compare", "html-to-pdf"].includes(tool) &&
          ids.length !== 1
        )
          throw new Error("Bu araç bir dosya kabul ediyor.");
        for (const id of ids) getFile(id);
        if (
          tool === "html-to-pdf" &&
          (typeof options.html !== "string" || !options.html.trim())
        )
          throw new Error("HTML içeriğini yazın.");
        const job = {
          id: randomUUID(),
          tool,
          status: "queued",
          inputIds: ids,
          outputIds: [],
          error: null,
          createdAt: new Date().toISOString(),
        };
        store.jobs.push(job);
        await persist();
        queue = queue.catch(() => {}).then(() => executeJob(job, options));
        return json(res, { id: job.id, status: job.status }, 202);
      }
      const jobMatch = route.match(/^\/api\/jobs\/([\w-]+)$/);
      if (jobMatch) {
        const job = store.jobs.find((j) => j.id === jobMatch[1]);
        if (!job) return json(res, { error: "İşlem bulunamadı." }, 404);
        const outputs = (job.outputIds || [])
          .map((id) => store.files.find((f) => f.id === id))
          .filter(Boolean);
        return json(res, { ...job, output: outputs[0] || null, outputs });
      }
      if (route === "/api/activity") {
        if (req.method === "POST") {
          const { tool } = await jsonBody(req);
          store.recent = [
            { tool, at: new Date().toISOString() },
            ...store.recent.filter((r) => r.tool !== tool),
          ].slice(0, 8);
          await persist();
          return json(res, { ok: true });
        }
        return json(res, {
          recent: store.recent,
          folders: FOLDERS.map((name) => ({
            name,
            bytes: store.files
              .filter((f) => f.folder === name)
              .reduce((n, f) => n + f.bytes, 0),
          })),
        });
      }
      if (route.startsWith("/api/"))
        return json(res, { error: "İşlem bulunamadı." }, 404);
      const staticPath = path.resolve(
        webDir,
        "." + (route === "/" ? "/index.html" : route),
      );
      if (!staticPath.startsWith(path.resolve(webDir) + path.sep))
        return json(res, { error: "Geçersiz yol." }, 400);
      await fs.access(staticPath);
      return sendFile(
        res,
        staticPath,
        MIME[path.extname(staticPath)] || "application/octet-stream",
      );
    } catch (error) {
      if (!res.headersSent)
        json(res, { error: error.message }, error.status || 400);
      else res.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    server,
    url: `http://127.0.0.1:${server.address().port}`,
    filePath,
    getFile,
    importPaths,
    close: async () => {
      for (const child of running) child.kill();
      server.closeAllConnections();
      server.close();
      await persistChain;
    },
  };
}
module.exports = { createService, CACHE_FOLDERS };
