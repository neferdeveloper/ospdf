const { chromium, expect } = require("@playwright/test");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const assert = require("node:assert/strict");

(async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "ospdf-portable-"));
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const environment = { ...process.env };
  delete environment.ELECTRON_RUN_AS_NODE;
  const executable =
    process.env.OSPDF_TEST_EXE ||
    path.resolve(__dirname, "../release/OSPDF-Portable-1.0.0.exe");
  const processHandle = spawn(
    executable,
    [
      "--smoke-test",
      `--remote-debugging-port=${port}`,
      `--data-dir=${path.join(temp, "profile")}`,
    ],
    { env: environment, windowsHide: true, stdio: "ignore" },
  );
  let browser, page;
  try {
    await expect
      .poll(
        async () => {
          try {
            return (await fetch(`http://127.0.0.1:${port}/json/version`))
              .status;
          } catch {
            return 0;
          }
        },
        { timeout: 60000, intervals: [500, 1000, 2000] },
      )
      .toBe(200);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    page = browser
      .contexts()[0]
      .pages()
      .find((p) => p.url().startsWith("http://127.0.0.1:"));
    assert.ok(page, "Portable app opened its local workspace");
    await page.waitForLoadState("networkidle");
    await page.getByRole('link',{name:'Tüm araçlar',exact:true}).click();
    await expect(page.locator(".tool-card")).toHaveCount(33);
    execFileSync(
      "python",
      [path.join(__dirname, "fixtures.py"), path.join(temp, "fixtures")],
      { windowsHide: true },
    );
    await page
      .locator(".tool-open")
      .filter({
        has: page.getByRole("heading", { name: "PDF birleştir", exact: true }),
      })
      .click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles([
        path.join(temp, "fixtures/birinci.pdf"),
        path.join(temp, "fixtures/ikinci.pdf"),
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
    const pages = await page.evaluate(async () => {
      const library = await (await fetch("/api/files")).json();
      const result = library.files.find((f) => f.name === "birinci-birlestirildi.pdf");
      return (
        await (
          await fetch(`/api/files/${result.id}/info`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          })
        ).json()
      ).pages;
    });
    assert.equal(pages, 5);
    await fs.writeFile(
      path.join(__dirname, "test-artifacts/portable-results.json"),
      JSON.stringify(
        {
          passed: true,
          checks: [
            "Portable EXE extraction and launch",
            "33 tools rendered",
            "Local file import and preview",
            "Bundled engine merged 5 pages",
          ],
        },
        null,
        2,
      ),
    );
    console.log(
      "PASS: portable EXE launched and merged 5 pages using its bundled engine.",
    );
  } finally {
    await page?.close().catch(() => {});
    await browser?.close().catch(() => {});
    await new Promise((resolve) => {
      if (processHandle.exitCode !== null) return resolve();
      processHandle.once("exit", resolve);
      setTimeout(resolve, 10000);
    });
    await fs.rm(temp, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 500,
    });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
