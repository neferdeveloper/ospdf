const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  shell,
  session,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { randomBytes, randomUUID } = require("node:crypto");
const { createService, CACHE_FOLDERS } = require("./service.cjs");

app.setName("OSPDF");
let service, window;
const testMode = process.argv.includes("--smoke-test");
const dataArgument = process.argv.find((a) => a.startsWith("--data-dir="));
if (dataArgument)
  app.setPath(
    "userData",
    path.resolve(dataArgument.slice("--data-dir=".length)),
  );
if (!testMode && !app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => {
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});

async function printHtml(html) {
  const tempDir = path.join(app.getPath("userData"), "temp", randomUUID());
  await fs.mkdir(tempDir, { recursive: true });
  const page = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      partition: `html-${randomUUID()}`,
    },
  });
  page.webContents.session.webRequest.onBeforeRequest((details, callback) =>
    callback({
      cancel: !details.url.startsWith("data:") && details.url !== "about:blank",
    }),
  );
  page.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  try {
    const safe =
      "<!doctype html><meta charset='utf-8'><meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'\">" +
      html;
    await page.loadURL(
      "data:text/html;charset=utf-8," + encodeURIComponent(safe),
    );
    const bytes = await page.webContents.printToPDF({
      printBackground: true,
      pageSize: "A4",
    });
    const out = path.join(tempDir, "html.pdf");
    await fs.writeFile(out, bytes);
    return { outputs: [out], tempDir };
  } catch (error) {
    await fs.rm(tempDir, { recursive: true, force: true });
    throw error;
  } finally {
    page.destroy();
  }
}

app
  .whenReady()
  .then(async () => {
    const root = app.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, "..");
    const token = randomBytes(32).toString("hex");
    const engine = app.isPackaged
      ? { command: path.join(root, "engine", "ospdf-engine.exe"), args: [] }
      : {
          command: process.env.OSPDF_PYTHON || "python",
          args: [path.join(__dirname, "engine.py")],
        };
    service = await createService({
      dataDir: app.getPath("userData"),
      webDir: path.join(root, "apps/web/dist"),
      engine,
      tessdata: path.join(root, "desktop/tessdata"),
      token,
      printHtml,
      cacheDirs: CACHE_FOLDERS.map((name) =>
        path.join(app.getPath("userData"), name),
      ),
    });
    const origin = service.url;
    session.defaultSession.webRequest.onBeforeSendHeaders(
      (details, callback) => {
        if (new URL(details.url).origin === origin)
          details.requestHeaders["x-ospdf-token"] = token;
        callback({ requestHeaders: details.requestHeaders });
      },
    );
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const allowed =
        details.url.startsWith(origin + "/") ||
        details.url.startsWith("data:") ||
        details.url.startsWith("blob:") ||
        details.url === "about:blank";
      callback({ cancel: !allowed });
    });
    session.defaultSession.setPermissionRequestHandler(
      (_wc, _permission, callback) => callback(false),
    );
    window = new BrowserWindow({
      width: 1440,
      height: 960,
      minWidth: 900,
      minHeight: 640,
      show: false,
      backgroundColor: "#f3f5f7",
      title: "OSPDF",
      icon: path.join(root, "desktop/icon.ico"),
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (event, url) => {
      if (new URL(url).origin !== origin) event.preventDefault();
    });
    window.webContents.session.on("will-download", (_event, item) => {
      item.setSaveDialogOptions({
        title: "Sonucu kaydet",
        defaultPath: path.join(app.getPath("downloads"), item.getFilename()),
      });
    });
    const trusted = (event) => {
      if (
        event.sender !== window.webContents ||
        new URL(event.senderFrame.url).origin !== origin
      )
        throw new Error("İstek reddedildi.");
    };
    ipcMain.handle("ospdf:choose", async (event) => {
      trusted(event);
      const chosen = await dialog.showOpenDialog(window, {
        title: "Dosya ekle",
        properties: ["openFile", "multiSelections"],
        filters: [
          {
            name: "Belgeler ve görseller",
            extensions: [
              "pdf",
              "doc",
              "docx",
              "xls",
              "xlsx",
              "ppt",
              "pptx",
              "png",
              "jpg",
              "jpeg",
            ],
          },
        ],
      });
      return chosen.canceled ? [] : service.importPaths(chosen.filePaths);
    });
    ipcMain.handle("ospdf:save", async (event, id) => {
      trusted(event);
      const file = service.getFile(id);
      const choice = await dialog.showSaveDialog(window, {
        title: "Sonucu kaydet",
        defaultPath: path.join(app.getPath("downloads"), file.name),
      });
      if (choice.canceled) return false;
      await fs.copyFile(service.filePath(id), choice.filePath);
      return true;
    });
    ipcMain.handle("ospdf:data-folder", async (event) => {
      trusted(event);
      return shell.openPath(app.getPath("userData"));
    });
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Dosya",
          submenu: [
            {
              label: "Dosya ekle",
              accelerator: "CmdOrCtrl+O",
              click: () => window.webContents.send("ospdf:open"),
            },
            { type: "separator" },
            { role: "quit", label: "Çıkış" },
          ],
        },
        {
          label: "Düzen",
          submenu: [
            { role: "undo", label: "Geri al" },
            { role: "redo", label: "Yinele" },
            { type: "separator" },
            { role: "cut", label: "Kes" },
            { role: "copy", label: "Kopyala" },
            { role: "paste", label: "Yapıştır" },
            { role: "selectAll", label: "Tümünü seç" },
          ],
        },
        {
          label: "Görünüm",
          submenu: [
            { role: "resetZoom", label: "Gerçek boyut" },
            { role: "zoomIn", label: "Yakınlaştır" },
            { role: "zoomOut", label: "Uzaklaştır" },
            { role: "togglefullscreen", label: "Tam ekran" },
          ],
        },
      ]),
    );
    await window.loadURL(origin);
    window.show();
    if (testMode) {
      console.log(JSON.stringify({ url: origin, ready: true }));
    }
  })
  .catch((error) => {
    dialog.showErrorBox("OSPDF başlatılamadı", error.message);
    app.exit(1);
  });
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  void service?.close();
});
