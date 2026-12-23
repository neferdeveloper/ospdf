const { _electron: electron, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

(async () => {
  if (process.env.OSPDF_TEST_EXE?.includes("Portable")) {
    require("./test-portable.cjs");
    return;
  }
  const root = path.resolve(__dirname, "..");
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "ospdf-ui-"));
  const fixtures = path.join(temp, "fixtures");
  execFileSync("python", [path.join(__dirname, "fixtures.py"), fixtures], {
    windowsHide: true,
  });
  const artifacts = path.join(__dirname, "test-artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.OSPDF_TEST_EXE;
  const environment = { ...process.env };
  delete environment.ELECTRON_RUN_AS_NODE;
  const launchOptions = {
    args: [
      ...(executable ? [] : [root]),
      "--smoke-test",
      `--data-dir=${path.join(temp, "profile")}`,
    ],
    env: environment,
    timeout: 60000,
  };
  if (executable) launchOptions.executablePath = executable;
  let app;
  const results = [];
  try {
    app = await electron.launch(launchOptions);
    const page = await app.firstWindow();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByRole("heading", { name: "Belgelerine yer aç." }),
    ).toBeVisible();
    assert.equal(await page.evaluate(() => typeof window.require), "undefined");
    await page.screenshot({
      path: path.join(artifacts, executable ? "packaged-home.png" : "home.png"),
      fullPage: true,
    });
    await page.screenshot({ path: path.join(artifacts, "home-viewport.png") });
    await page
      .getByRole("textbox", { name: "Araç veya dosya ara" })
      .fill("AES-256");
    await expect(page.locator(".tool-card")).toHaveCount(1);
    await expect(page.locator(".tool-card h3")).toHaveText("PDF şifrele");
    await page.getByRole("textbox", { name: "Araç veya dosya ara" }).fill("");
    await page.getByRole("button", { name: "Dönüştür", exact: true }).click();
    assert.equal(await page.locator(".tool-card").count(), 12);
    await page.getByRole("button", { name: "Tümü", exact: true }).click();
    await page
      .getByRole("button", { name: "PDF birleştir", exact: false })
      .filter({ has: page.locator("h3") })
      .click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles([
        path.join(fixtures, "birinci.pdf"),
        path.join(fixtures, "ikinci.pdf"),
      ]);
    await expect(page.locator(".input-file")).toHaveCount(2);
    await expect(page.locator(".document-thumbnail img").first()).toBeVisible({
      timeout: 30000,
    });
    await page
      .getByRole("button", { name: "PDF birleştir", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Belgen hazır." }),
    ).toBeVisible({ timeout: 45000 });
    const mergedId = await page.evaluate(async () => {
      const d = await (await fetch("/api/files")).json();
      return d.files.find((f) => f.name === "birinci-birlestirildi.pdf").id;
    });
    const mergeInfo = await page.evaluate(
      async (id) =>
        await (
          await fetch(`/api/files/${id}/info`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          })
        ).json(),
      mergedId,
    );
    assert.equal(mergeInfo.pages, 5);
    results.push("Native merge: 5 pages and preview");
    const savePath = path.join(temp, "kaydedilen.pdf");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, savePath);
    await page.getByRole("button", { name: "Kaydet", exact: true }).click();
    await expect
      .poll(async () =>
        fs
          .stat(savePath)
          .then((s) => s.size)
          .catch(() => 0),
      )
      .toBeGreaterThan(0);
    results.push("Native save dialog and written PDF");

    async function apiJob(tool, fileNames, options = {}) {
      const inputs = [];
      for (const name of fileNames) {
        const bytes = await fs.readFile(path.join(fixtures, name));
        const imported = await page.evaluate(
          async ({ name, data }) => {
            const r = await fetch("/api/import", {
              method: "POST",
              headers: { "x-file-name": encodeURIComponent(name) },
              body: Uint8Array.from(data),
            });
            return r.json();
          },
          { name, data: [...bytes] },
        );
        inputs.push(imported.id);
      }
      const created = await page.evaluate(
        async (body) => {
          const r = await fetch("/api/jobs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          return r.json();
        },
        { tool, fileIds: inputs, options },
      );
      assert.ok(created.id, JSON.stringify(created));
      let final;
      await expect
        .poll(
          async () => {
            final = await page.evaluate(
              async (id) => await (await fetch(`/api/jobs/${id}`)).json(),
              created.id,
            );
            return final.status;
          },
          { timeout: 120000, intervals: [400, 800, 1200] },
        )
        .toMatch(/^(done|failed)$/);
      assert.equal(final.status, "done", final.error);
      assert.ok(final.outputs.length);
      results.push(`${tool}: ${final.outputs.length} output(s)`);
      console.log("Passed:", tool);
      return final;
    }
    await apiJob("split", ["birinci.pdf"], { ranges: "1,2-3" });
    const split = await page.evaluate(async () => {
      const jobs = await (await fetch("/api/jobs")).json();
      return jobs.jobs.find((j) => j.tool === "split");
    });
    assert.equal(split.outputs.length, 3);
    assert.ok(split.outputs.some((f) => f.name.endsWith(".zip")));
    await apiJob("redact", ["birinci.pdf"], {
      marks: [
        { kind: "rect", page: 1, x: 0.07, y: 0.14, width: 0.7, height: 0.05 },
      ],
    });
    await apiJob("ocr", ["tarama.pdf"], { language: "eng" });
    await apiJob("pdf-to-excel", ["tablo.pdf"]);
    await apiJob("word-to-pdf", ["ornek.docx"]);
    await apiJob("html-to-pdf", [], {
      html: '<h1>OSPDF HTML</h1><p>Yerel belge</p><img src="https://example.com/tracker.png">',
    });
    await apiJob("protect", ["birinci.pdf"], { newPassword: "test1234" });
    const rawResponse = await fetch(new URL("/api/files", page.url()));
    assert.equal(rawResponse.status, 403);
    results.push("Untrusted localhost request denied");
    await page.evaluate(() => {
      location.hash = "/history";
    });
    await page.getByRole("button", { name: "Yenile", exact: true }).click();
    await expect(page.locator(".history-item")).toHaveCount(8);
    await page.evaluate(() => {
      location.hash = "/settings";
    });
    await expect(
      page.getByRole("heading", { name: "Sana ait bir çalışma alanı." }),
    ).toBeVisible();
    await expect(
      page.locator(".available").filter({ hasText: "Hazır" }).first(),
    ).toBeVisible();
    await page.getByRole("combobox").first().selectOption("dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.screenshot({
      path: path.join(artifacts, "dark-settings.png"),
      fullPage: true,
    });
    await page.getByRole("combobox").first().selectOption("light");
    await page.evaluate(() => {
      location.hash = "/tools/redact";
    });
    await page
      .getByRole("button", { name: "Kütüphaneden seç", exact: true })
      .click();
    await page
      .locator(".library-picker>button")
      .filter({ hasText: "birinci.pdf" })
      .first()
      .click();
    await expect(page.locator(".preview-page>img")).toBeVisible({
      timeout: 30000,
    });
    const box = await page.locator(".preview-page").boundingBox();
    await page.mouse.move(box.x + box.width * 0.07, box.y + box.height * 0.14);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.19);
    await page.mouse.up();
    await expect(page.locator(".marks-list>div")).toHaveCount(1);
    await page.screenshot({
      path: path.join(artifacts, "redaction-workspace.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "İçeriği karart", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Belgen hazır." }),
    ).toBeVisible({ timeout: 45000 });
    results.push("Interactive redaction selection and output");
    await page.evaluate(() => {
      location.hash = "/";
    });
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".file-row")).toHaveCount(4);
    results.push("Persistent library after reload");
    assert.deepEqual(errors, []);
    results.push("No renderer JavaScript errors");
    await fs.writeFile(
      path.join(
        artifacts,
        executable ? "packaged-results.json" : "results.json",
      ),
      JSON.stringify({ passed: true, results }, null, 2),
    );
    console.log(JSON.stringify({ passed: true, results }, null, 2));
  } finally {
    await app?.close();
    await fs.rm(temp, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 300,
    });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
