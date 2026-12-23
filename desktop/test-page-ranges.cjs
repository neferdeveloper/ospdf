
const { _electron: electron, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

(async () => {
  const root = path.resolve(__dirname, "..");
  const testRoot = path.join(root, ".candidate-tools");
  await fs.mkdir(testRoot, { recursive: true });
  const temp = await fs.mkdtemp(path.join(testRoot, "ui-range-"));
  const fixtures = path.join(temp, "fixtures");
  const python = process.env.OSPDF_PYTHON || "python";
  execFileSync(python, [path.join(__dirname, "fixtures.py"), fixtures], { windowsHide: true });
  const src = path.join(fixtures, "birinci.pdf");
  const original = await fs.readFile(src);
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: "1", OSPDF_PYTHON: python };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: [root, "--smoke-test", "--data-dir=" + path.join(temp, "profile")], env, timeout: 45000 });
  try {
    const page = await app.firstWindow();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.waitForLoadState("domcontentloaded");
    await expect(page.getByRole("heading", { name: "Belgelerine yer aç." })).toBeVisible();
    async function importFile(tool) {
      await page.evaluate(id => location.hash = "/tools/" + id, tool);
      await page.locator("input[type=file]").first().setInputFiles(src);
      await expect(page.locator(".input-file")).toHaveCount(1);
    }
    async function waitForPreview() {
      await expect(page.getByRole("img", { name: "birinci.pdf, sayfa 1", exact: true })).toBeVisible({ timeout: 30000 });
    }
    await importFile("split");
    await waitForPreview();
    const split = page.getByRole("button", { name: "PDF böl", exact: true }).last();
    const range = page.getByRole("textbox", { name: "Sayfa aralıkları" });
    const feedback = page.locator("#page-range-feedback");
    await range.fill("1, 2-9");
    await expect(feedback).toContainText("Sayfalar 1 ile 3 arasında olmalı.");
    await expect(range).toHaveAttribute("aria-invalid", "true");
    await expect(split).toBeDisabled();
    assert.equal(await page.evaluate(async () => (await (await fetch("/api/jobs")).json()).jobs.length), 0);
    await range.fill("1,");
    await expect(feedback).toContainText("Boş aralık bırakma.");
    await expect(split).toBeDisabled();
    await range.fill("1, 2–3");
    await expect(feedback).toContainText("2 ayrı PDF oluşturulacak.");
    await expect(range).toHaveAttribute("aria-invalid", "false");
    await expect(split).toBeEnabled();
    await split.click();
    await expect(page.getByRole("heading", { name: "Belgen hazır." })).toBeVisible({ timeout: 30000 });
    const pages = await page.evaluate(async () => {
      const { files } = await (await fetch("/api/files")).json();
      const parts = files.filter(file => /-bolum-\d{3}\.pdf$/.test(file.name)).sort((a,b) => a.name.localeCompare(b.name));
      return await Promise.all(parts.map(async ({id}) => (await (await fetch("/api/files/"+id+"/info",{method:"POST",headers:{"content-type":"application/json"},body:"{}"})).json()).pages));
    });
    assert.deepEqual(pages, [1, 2]);
    console.log("Split: invalid blocked without job; valid two PDFs of 1 and 2 pages");
    // Reproduce the race without changing the app service: hold the request
    // for page count until a selection has been typed into the real form.
    const infoPath = "**/api/files/*/info";
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(infoPath, async route => { await gate; await route.continue(); });
    const pending = page.waitForRequest(infoPath);
    try {
      await importFile("remove-pages");
      await pending;
      await expect(page.getByRole("textbox", { name: "Silinecek sayfalar" })).toHaveValue("");
      await page.getByRole("textbox", { name: "Silinecek sayfalar" }).fill("3");
    } finally {
      release();
    }
    await waitForPreview();
    await page.unroute(infoPath);
    const remove = page.getByRole("button", { name: "Sayfa sil", exact: true }).last();
    const rm = page.getByRole("textbox", { name: "Silinecek sayfalar" });
    await expect(rm).toHaveValue("3");
    console.log("Slow metadata: no implicit removal; typed selection survives preview load");
    await rm.fill("1-3");
    await expect(feedback).toContainText("Belgede en az bir sayfa kalmalı.");
    await expect(remove).toBeDisabled();
    await rm.fill("2");
    await expect(feedback).toContainText("1 sayfa çıkarılacak, 2 sayfa kalacak.");
    await expect(remove).toBeEnabled();
    await remove.click();
    await expect(page.getByRole("heading", { name: "Belgen hazır." })).toBeVisible({ timeout: 30000 });
    await page.screenshot({path:path.join(temp,"sayfalar-yerel.png")});
    assert.deepEqual(await fs.readFile(src), original);
    assert.deepEqual(errors,[]);
    console.log("Remove pages: output count shown before processing; original preserved");
  } finally { await app.close(); }
})().catch(e => {console.error(e);process.exitCode=1});
