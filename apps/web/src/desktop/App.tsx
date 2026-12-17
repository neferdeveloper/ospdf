import { useCallback, useEffect, useRef, useState } from "react";
import { formatBytes } from "@pdfly/shared";
import { Icons } from "../components/Icon";
import {
  api,
  type StoredFile,
  type DesktopJob,
  type MaintenanceReport,
  type UpdateResult,
  type CleanupOptions,
} from "../lib/api";
import { useHash } from "../lib/router";
import { categories, tools, findTool, type Category } from "./catalog";
import { Workspace } from "./Workspace";
import { HomeDashboard } from "./HomeDashboard";

const folders: Record<string, string> = {
  Documents: "Belgeler",
  Projects: "Projeler",
  Personal: "Kişisel",
  Archive: "Arşiv",
};
const date = (value: string) =>
  new Date(value).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
  });
export async function saveFile(file: StoredFile) {
  if (window.ospdf) return window.ospdf.saveFile(file.id);
  const link = document.createElement("a");
  link.href = `/api/files/${file.id}`;
  link.download = file.name;
  link.click();
  return true;
}

export function DesktopApp() {
  const hash = useHash();
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [jobs, setJobs] = useState<DesktopJob[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("Tümü");
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem("ospdf-favorites") ||
          '["merge","compress","sign","ocr"]',
      );
    } catch {
      return [];
    }
  });
  const [initialFiles, setInitialFiles] = useState<StoredFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("ospdf-theme-version") === "studio-v2"
      ? localStorage.getItem("ospdf-theme") || "dark"
      : "dark",
  );
  const [caps, setCaps] = useState<Awaited<
    ReturnType<typeof api.capabilities>
  > | null>(null);
  const [folder, setFolder] = useState("all");
  const [maintenance, setMaintenance] = useState<MaintenanceReport | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateResult | null>(null);
  const [busy, setBusy] = useState<"" | "clean" | "update">("");
  const [cleanOptions, setCleanOptions] = useState<Required<CleanupOptions>>({
    temp: true,
    cache: true,
    history: true,
    recent: true,
    files: false,
  });
  const search = useRef<HTMLInputElement>(null);
  const tool = findTool(hash.replace("/tools/", ""));
  const isTool = hash.startsWith("/tools/") && tool;
  const notify = useCallback((message: string) => setToast(message), []);
  const refresh = useCallback(async () => {
    const [fileData, jobData] = await Promise.all([api.files(), api.jobs()]);
    setFiles(fileData.files);
    setJobs(jobData.jobs);
    setError("");
  }, []);
  useEffect(() => {
    void refresh()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    void api
      .capabilities()
      .then(setCaps)
      .catch(() => {});
  }, [refresh]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ospdf-theme", theme);
    localStorage.setItem("ospdf-theme-version", "studio-v2");
  }, [theme]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const openFiles = useCallback(async () => {
    try {
      if (!window.ospdf) return;
      const added = await window.ospdf.chooseFiles();
      if (!added.length) return;
      setInitialFiles(added);
      await refresh();
      const ext = added[0]!.name.split(".").pop()?.toLowerCase();
      location.hash = `/tools/${["jpg", "jpeg", "png"].includes(ext || "") ? "jpg-to-pdf" : ["doc", "docx"].includes(ext || "") ? "word-to-pdf" : ["xls", "xlsx"].includes(ext || "") ? "excel-to-pdf" : ["ppt", "pptx"].includes(ext || "") ? "ppt-to-pdf" : added.length > 1 ? "merge" : "organize"}`;
    } catch (e) {
      notify((e as Error).message);
    }
  }, [refresh, notify]);
  const dropHomeFiles = async (incoming: File[]) => {
    try {
      if (!incoming.length) return;
      const added: StoredFile[] = [];
      for (const file of incoming) added.push(await api.upload(file));
      setInitialFiles(added);
      await refresh();
      const name = added[0]!.name.toLowerCase();
      const target = /\.(png|jpe?g)$/.test(name)
        ? "jpg-to-pdf"
        : /\.docx?$/.test(name)
          ? "word-to-pdf"
          : /\.xlsx?$/.test(name)
            ? "excel-to-pdf"
            : /\.pptx?$/.test(name)
              ? "ppt-to-pdf"
              : added.length > 1
                ? "merge"
                : "organize";
      location.hash = `/tools/${target}`;
    } catch (caught) {
      notify((caught as Error).message);
    }
  };
  useEffect(() => window.ospdf?.onOpen(() => void openFiles()), [openFiles]);
  useEffect(() => {
    setQuery("");
  }, [hash]);
  const toggleFavorite = (id: string) =>
    setFavorites((current) => {
      const next = current.includes(id)
        ? current.filter((t) => t !== id)
        : [...current, id];
      localStorage.setItem("ospdf-favorites", JSON.stringify(next));
      return next;
    });
  const loadMaintenance = useCallback(async () => {
    try {
      setMaintenance(await api.maintenance());
    } catch (e) {
      notify((e as Error).message);
    }
  }, [notify]);
  useEffect(() => {
    if (hash === "/settings") void loadMaintenance();
  }, [hash, loadMaintenance]);
  const runCleanup = useCallback(
    async (options?: Partial<CleanupOptions>) => {
      const choice = { ...cleanOptions, ...options };
      if (
        choice.files &&
        !window.confirm(
          "Kütüphanedeki tüm dosyalar ve sonuçlar silinecek. Diskine kaydettiğin dosyalar korunur. Devam edilsin mi?",
        )
      )
        return;
      setBusy("clean");
      try {
        const result = await api.clean(choice);
        setMaintenance(result.report);
        await refresh();
        notify(`${formatBytes(result.freedBytes)} yer boşaltıldı.`);
      } catch (e) {
        notify((e as Error).message);
      } finally {
        setBusy("");
      }
    },
    [cleanOptions, notify, refresh],
  );
  const clearHistory = useCallback(async () => {
    setBusy("clean");
    try {
      await api.clean({ history: true, recent: true });
      await refresh();
      notify("İşlem geçmişi temizlendi.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }, [notify, refresh]);
  const checkUpdates = useCallback(async () => {
    setBusy("update");
    try {
      const result = await api.updates(true);
      setUpdateResult(result);
      const messages: string[] = [];
      if (result.installedEngine)
        messages.push(
          `PDF motoru ${result.installedEngine} sürümüne güncellendi`,
        );
      if (result.installedOcr.length)
        messages.push(
          `OCR dil dosyaları güncellendi: ${result.installedOcr.join(", ")}`,
        );
      if (result.errors.length) messages.push(result.errors.join(" · "));
      if (!messages.length) messages.push("Tüm bileşenler güncel.");
      notify(messages.join(" · "));
      void api
        .capabilities()
        .then(setCaps)
        .catch(() => {});
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }, [notify]);
  const normalized = query.toLocaleLowerCase("tr-TR");
  const visibleTools = tools.filter(
    (t) =>
      (hash !== "/favorites" || favorites.includes(t.id)) &&
      (category === "Tümü" || t.category === category) &&
      `${t.name} ${t.description}`
        .toLocaleLowerCase("tr-TR")
        .includes(normalized),
  );
  const visibleFiles = files.filter(
    (f) =>
      (folder === "all" || f.folder === folder) &&
      f.name.toLocaleLowerCase("tr-TR").includes(normalized),
  );
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const pageTitle = isTool
    ? tool.name
    : hash === "/files"
      ? "Dosyalarım"
      : hash === "/history"
        ? "İşlem geçmişi"
        : hash === "/settings"
          ? "Ayarlar ve yardım"
          : hash === "/favorites"
            ? "Favori araçlar"
            : "Çalışma alanı";
  const navigateTool = (id: string, source?: StoredFile) => {
    setInitialFiles(source ? [source] : []);
    location.hash = `/tools/${id}`;
  };
  const routeForFile = (file: StoredFile) =>
    file.mime === "application/pdf"
      ? "organize"
      : file.name.match(/\.docx?$/i)
        ? "word-to-pdf"
        : file.name.match(/\.xlsx?$/i)
          ? "excel-to-pdf"
          : file.name.match(/\.pptx?$/i)
            ? "ppt-to-pdf"
            : file.name.match(/\.(png|jpe?g)$/i)
              ? "jpg-to-pdf"
              : null;
  const openLibraryFile = (file: StoredFile) => {
    const route = routeForFile(file);
    if (route) navigateTool(route, file);
    else void saveFile(file).catch((e) => notify(e.message));
  };

  function fileTable(items: StoredFile[], compact = false) {
    return (
      <div className="file-table">
        <div className="file-table-head">
          <span>Dosya adı</span>
          <span>Boyut</span>
          <span>Eklenme</span>
          <span>İşlemler</span>
        </div>
        {items.map((file) => (
          <div className="file-row" key={file.id}>
            <div className="file-name">
              <span
                className={`file-type ${file.mime.includes("pdf") ? "pdf" : ""}`}
              >
                {file.name.split(".").pop()?.slice(0, 4).toUpperCase()}
              </span>
              <div>
                <button
                  className="text-button file-link"
                  onClick={() => openLibraryFile(file)}
                  title={file.name}
                >
                  {file.name}
                </button>
                <small>{folders[file.folder] || file.folder}</small>
              </div>
            </div>
            <span className="muted">{formatBytes(file.bytes)}</span>
            <span className="muted">{date(file.createdAt)}</span>
            <div className="row-actions">
              <button
                className="icon-button"
                title="Dosyayı kaydet"
                aria-label={`${file.name} kaydet`}
                onClick={() =>
                  void saveFile(file)
                    .then((saved) => saved && notify("Dosya kaydedildi."))
                    .catch((e) => notify(e.message))
                }
              >
                <Icons.download size={17} />
              </button>
              {!compact && (
                <>
                  <select
                    aria-label={`${file.name} klasörü`}
                    value={file.folder}
                    onChange={(e) =>
                      void api
                        .move(file.id, e.target.value)
                        .then(refresh)
                        .catch((e) => notify(e.message))
                    }
                  >
                    {Object.entries(folders).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <button
                    className="icon-button danger"
                    title="Kütüphaneden kaldır"
                    aria-label={`${file.name} kaldır`}
                    onClick={() =>
                      void api
                        .remove(file.id)
                        .then(refresh)
                        .then(() => notify("Dosya kütüphaneden kaldırıldı."))
                        .catch((e) => notify(e.message))
                    }
                  >
                    <Icons.close size={16} />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="desktop-frame">
      <a className="skip-link" href="#main-content">
        İçeriğe geç
      </a>
      <aside className="app-sidebar">
        <a className="brand" href="#/" aria-label="OSPDF çalışma alanı">
          <img className="brand-wordmark" src="/logo.png" alt="OSPDF" width={1644} height={308} />
          <img className="brand-monogram" src="/icon.png" alt="" aria-hidden="true" width={512} height={512} />
          <small>Masaüstü çalışma alanı</small>
        </a>
        <button className="primary new-button" onClick={() => void openFiles()}>
          <Icons.plus size={18} />
          Dosya ekle <kbd>Ctrl O</kbd>
        </button>
        <nav aria-label="Ana gezinme">
          {(
            [
              { id: "/", name: "Çalışma alanı", icon: "home" },
              { id: "/tools", name: "Tüm araçlar", icon: "organize" },
              { id: "/favorites", name: "Favori araçlar", icon: "star" },
              { id: "/files", name: "Dosyalarım", icon: "folder" },
              { id: "/history", name: "İşlem geçmişi", icon: "clock" },
            ] as const
          ).map((item) => {
            const Icon = Icons[item.icon];
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={
                  hash === item.id || (item.id === "/tools" && !!isTool)
                    ? "selected"
                    : ""
                }
                aria-current={hash === item.id ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{item.name}</span>
                {item.id === "/files" && <small>{files.length}</small>}
              </a>
            );
          })}
        </nav>
        <div className="sidebar-divider" />
        <p className="sidebar-caption">Hızlı erişim</p>
        <nav aria-label="Favori araçlar">
          {favorites.slice(0, 6).map((id) => {
            const item = findTool(id);
            if (!item) return null;
            const Icon = Icons[item.icon];
            return (
              <a
                key={id}
                href={`#/tools/${id}`}
                onClick={() => setInitialFiles([])}
                className={tool?.id === id ? "tool-selected" : ""}
              >
                <Icon size={18} />
                <span>{item.name}</span>
              </a>
            );
          })}
          {!favorites.length && (
            <p className="sidebar-empty">Yıldız ile araçları buraya ekle.</p>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-card">
            <span className="status-dot" />
            <strong>Her şey bu bilgisayarda</strong>
            <p>
              Belgelerin cihazında işlenir.
              <br />
              Üyelik ve bulut yüklemesi yok.
            </p>
          </div>
          <a className="settings-link" href="#/settings">
            <Icons.settings size={19} />
            Ayarlar ve yardım
          </a>
          <small className="sidebar-version">OSPDF 1.1.0 · Windows</small>
        </div>
      </aside>
      <div className="app-body">
        <header className="app-header">
          <div className="breadcrumb">
            OSPDF <span>/</span>
            <strong>{pageTitle}</strong>
          </div>
          <div className="header-right">
            <label className="global-search">
              <Icons.search size={17} />
              <input
                ref={search}
                placeholder="Araç veya dosya ara"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQuery("");
                }}
                aria-label="Araç veya dosya ara"
              />
              <kbd>Ctrl K</kbd>
            </label>
            <button
              className="icon-button theme-toggle"
              title="Görünümü değiştir"
              aria-label={
                theme === "dark" ? "Açık görünüme geç" : "Koyu görünüme geç"
              }
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <span
                className={
                  theme === "light" ? "theme-option active" : "theme-option"
                }
              >
                <Icons.sun size={17} />
              </span>
              <span
                className={
                  theme === "dark" ? "theme-option active" : "theme-option"
                }
              >
                <Icons.moon size={17} />
              </span>
            </button>
            {query &&
              (isTool || hash === "/settings" || hash === "/history") && (
                <div className="search-results" aria-label="Arama sonuçları">
                  <strong>Araçlar</strong>
                  {tools
                    .filter((t) =>
                      `${t.name} ${t.description}`
                        .toLocaleLowerCase("tr-TR")
                        .includes(normalized),
                    )
                    .slice(0, 6)
                    .map((t) => {
                      const Icon = Icons[t.icon];
                      return (
                        <button
                          key={t.id}
                          onClick={() => {
                            setQuery("");
                            navigateTool(t.id);
                          }}
                        >
                          <Icon size={17} />
                          {t.name}
                        </button>
                      );
                    })}
                  <strong>Dosyalar</strong>
                  {files
                    .filter((f) =>
                      f.name.toLocaleLowerCase("tr-TR").includes(normalized),
                    )
                    .slice(0, 5)
                    .map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          setQuery("");
                          openLibraryFile(f);
                        }}
                      >
                        <Icons.file size={17} />
                        <span>{f.name}</span>
                      </button>
                    ))}
                  <button className="text-button" onClick={() => setQuery("")}>
                    Aramayı kapat
                  </button>
                </div>
              )}
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {error && (
            <div className="error-banner" role="alert">
              {error}
              <button
                onClick={() => void refresh().catch((e) => setError(e.message))}
              >
                Tekrar dene
              </button>
            </div>
          )}
          {isTool ? (
            <Workspace
              key={tool.id}
              tool={tool}
              initialFiles={initialFiles}
              library={files}
              onRefresh={refresh}
              notify={notify}
              office={caps?.office}
            />
          ) : hash === "/files" ? (
            <>
              <div className="page-heading">
                <div>
                  <h1>Dosyaların, elinin altında.</h1>
                  <p>
                    Orijinaller ve oluşturduğun tüm sonuçlar bu bilgisayarda
                    saklanır.
                  </p>
                </div>
                <button className="primary" onClick={() => void openFiles()}>
                  <Icons.plus size={17} />
                  Dosya ekle
                </button>
              </div>
              <div className="filter-tabs">
                {["all", ...Object.keys(folders)].map((key) => (
                  <button
                    key={key}
                    className={folder === key ? "active" : ""}
                    onClick={() => setFolder(key)}
                  >
                    {key === "all" ? "Tüm dosyalar" : folders[key]}
                  </button>
                ))}
              </div>
              {visibleFiles.length ? (
                fileTable(visibleFiles)
              ) : (
                <Empty
                  icon="folder"
                  title="Henüz burada bir dosya yok"
                  text="Bir dosya ekle veya bir PDF aracıyla ilk sonucunu oluştur."
                />
              )}
            </>
          ) : hash === "/history" ? (
            <>
              <div className="page-heading">
                <div>
                  <h1>İşlem geçmişi</h1>
                  <p>Üzerinde çalıştığın belgeler ve oluşturduğun sonuçlar.</p>
                </div>
                <div className="page-actions">
                  <button
                    className="secondary"
                    disabled={busy === "clean"}
                    onClick={() => void clearHistory()}
                  >
                    Geçmişi temizle
                  </button>
                  <button
                    className="secondary"
                    onClick={() => void refresh().catch((e) => notify(e.message))}
                  >
                    Yenile
                  </button>
                </div>
              </div>
              {jobs.length ? (
                <div className="history-list">
                  {jobs
                    .filter((j) =>
                      (findTool(j.tool)?.name || j.tool)
                        .toLocaleLowerCase("tr-TR")
                        .includes(normalized),
                    )
                    .map((j) => (
                      <article key={j.id} className="history-item">
                        <span className="history-icon">
                          <Icons.clock size={22} />
                        </span>
                        <div>
                          <strong>{findTool(j.tool)?.name || j.tool}</strong>
                          <small>
                            {new Date(j.createdAt).toLocaleString("tr-TR")}
                          </small>
                          {j.error && <p className="error-text">{j.error}</p>}
                          <div className="history-outputs">
                            {j.outputs?.map((f) => (
                              <button
                                key={f.id}
                                className="text-button"
                                onClick={() =>
                                  void saveFile(f).catch((e) =>
                                    notify(e.message),
                                  )
                                }
                              >
                                <Icons.download size={14} />
                                {f.name}
                              </button>
                            ))}
                          </div>
                        </div>
                        <span className={`status-label ${j.status}`}>
                          {j.status === "done"
                            ? "Tamamlandı"
                            : j.status === "failed"
                              ? "Tamamlanamadı"
                              : j.status === "queued"
                                ? "Sırada"
                                : "İşleniyor"}
                        </span>
                      </article>
                    ))}
                </div>
              ) : (
                <Empty
                  icon="clock"
                  title="İlk işlemini bekliyor"
                  text="Bir araç kullandığında sonuçları burada göreceksin."
                />
              )}
            </>
          ) : hash === "/settings" ? (
            <>
              <div className="page-heading">
                <div>
                  <h1>Sana ait bir çalışma alanı.</h1>
                  <p>Ücretsiz, yerel ve üyelik gerektirmeden.</p>
                </div>
              </div>
              <div className="settings-grid">
                <section className="settings-section">
                  <h2>Uygulama</h2>
                  <div className="setting-row">
                    <div>
                      <strong>Görünüm</strong>
                      <p>Gözlerine uygun çalışma alanını seç.</p>
                    </div>
                    <select
                      value={theme}
                      onChange={(e) => setTheme(e.target.value)}
                    >
                      <option value="light">Açık</option>
                      <option value="dark">Koyu</option>
                    </select>
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>Yerel kütüphane</strong>
                      <p>
                        {formatBytes(totalBytes)} · {files.length} dosya
                      </p>
                      <code>{caps?.dataDir || "Uygulamanın veri klasörü"}</code>
                    </div>
                    <button
                      className="secondary"
                      onClick={() =>
                        void window.ospdf
                          ?.openDataFolder()
                          .catch((e) => notify(e.message))
                      }
                    >
                      Klasörü aç
                    </button>
                  </div>
                  <p className="helper">
                    Dosyalar sen kaldırana kadar saklanır. Yedek almak için
                    uygulamayı kapatıp bu klasörün tamamını kopyalayabilirsin.
                  </p>
                </section>
                <section className="settings-section">
                  <h2>Yer ve temizlik</h2>
                  <div className="setting-row">
                    <div>
                      <strong>Diskteki kullanım</strong>
                      <p>
                        Geçici dosyalar{" "}
                        {formatBytes(maintenance?.tempBytes ?? 0)} · Önbellek{" "}
                        {formatBytes(maintenance?.cacheBytes ?? 0)} · Kütüphane{" "}
                        {formatBytes(maintenance?.libraryBytes ?? 0)}
                      </p>
                      <p>
                        {maintenance
                          ? `${maintenance.historyCount} işlem kaydı · ${maintenance.recentCount} son araç`
                          : "Ölçülüyor…"}
                      </p>
                    </div>
                    <button
                      className="secondary"
                      disabled={busy === "clean"}
                      onClick={() => void loadMaintenance()}
                    >
                      Yenile
                    </button>
                  </div>
                  <div className="cleanup-options">
                    <label>
                      <input
                        type="checkbox"
                        checked={cleanOptions.temp}
                        onChange={(e) =>
                          setCleanOptions({
                            ...cleanOptions,
                            temp: e.target.checked,
                          })
                        }
                      />
                      Geçici dosyalar
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={cleanOptions.cache}
                        onChange={(e) =>
                          setCleanOptions({
                            ...cleanOptions,
                            cache: e.target.checked,
                          })
                        }
                      />
                      Önbellek
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={cleanOptions.history}
                        onChange={(e) =>
                          setCleanOptions({
                            ...cleanOptions,
                            history: e.target.checked,
                            recent: e.target.checked,
                          })
                        }
                      />
                      İşlem geçmişi
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={cleanOptions.files}
                        onChange={(e) =>
                          setCleanOptions({
                            ...cleanOptions,
                            files: e.target.checked,
                          })
                        }
                      />
                      Kütüphanedeki dosyalar
                    </label>
                  </div>
                  <button
                    className="primary"
                    disabled={busy === "clean"}
                    onClick={() => void runCleanup()}
                  >
                    {busy === "clean" ? "Temizleniyor…" : "Yeri temizle"}
                  </button>
                  <p className="helper">
                    Önbellek ve geçici dosyalar güvenle silinir. İşlem geçmişi
                    yalnızca kayıtları kaldırır. Kütüphanedeki dosyaları silmek
                    uygulamanın kopyalarını siler; diskine kaydettiğin belgeler
                    korunur.
                  </p>
                </section>
                <section className="settings-section">
                  <h2>Belge motorları</h2>
                  <div className="setting-row">
                    <div>
                      <strong>PDF motoru</strong>
                      <p>Önizleme, düzenleme, şifreleme ve dönüştürme</p>
                    </div>
                    <span className="available">
                      {caps ? `Hazır · ${caps.engine}` : "Kontrol ediliyor"}
                    </span>
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>Güncellemeler</strong>
                      <p>
                        {updateResult
                          ? `PDF motoru ${updateResult.status.engine.current || "?"} · en son ${
                              updateResult.status.engine.latest ?? "bilinmiyor"
                            }`
                          : "PDF motorunu ve OCR dil dosyalarını denetle."}
                      </p>
                      {updateResult?.status.engine.error && (
                        <p className="error-text">
                          {updateResult.status.engine.error}
                        </p>
                      )}
                      {updateResult?.status.ocrError && (
                        <p className="error-text">
                          {updateResult.status.ocrError}
                        </p>
                      )}
                    </div>
                    <button
                      className="secondary"
                      disabled={busy === "update"}
                      onClick={() => void checkUpdates()}
                    >
                      {busy === "update"
                        ? "Güncelleniyor…"
                        : "Kontrol et ve güncelle"}
                    </button>
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>Türkçe ve İngilizce OCR</strong>
                      <p>Dil dosyaları uygulamayla birlikte gelir.</p>
                    </div>
                    <span className="available">
                      {caps?.ocr ? "Hazır" : "Kontrol ediliyor"}
                    </span>
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>LibreOffice</strong>
                      <p>Word, Excel ve PowerPoint → PDF için gerekir.</p>
                    </div>
                    <span className={caps?.office ? "available" : "muted"}>
                      {caps?.office ? "Kurulu" : "Kurulum gerekli"}
                    </span>
                  </div>
                  <p className="helper">
                    LibreOffice kurulu değilse bu üç Office giriş aracı
                    kullanılamaz. Diğer araçlar bağımsız çalışır.
                  </p>
                </section>
                <section className="settings-section">
                  <h2>Bilmen gerekenler</h2>
                  <details open>
                    <summary>Dosyalarım internete gönderiliyor mu?</summary>
                    <p>
                      Hayır. Belgeler yerel PDF motoruyla bu bilgisayarda
                      işlenir. Uygulama harici ağ isteklerini engeller,
                      telemetri göndermez.
                    </p>
                  </details>
                  <details>
                    <summary>Orijinal belgeler değişiyor mu?</summary>
                    <p>
                      Her işlem yeni bir dosya oluşturur. Kütüphaneden
                      kaldırmak, eklediğin orijinal dosyayı diskinden silmez.
                    </p>
                  </details>
                  <details>
                    <summary>İmzalar ve karartma</summary>
                    <p>
                      İmza aracı görsel imza ekler; nitelikli e-imza üretmez.
                      Karartma aracı seçilen içerikleri yeni PDF’ten kaldırır.
                      İmzalı PDF’lerde yapılan değişiklikler mevcut dijital
                      imzayı geçersiz kılabilir.
                    </p>
                  </details>
                  <details>
                    <summary>Dönüştürme sınırları</summary>
                    <p>
                      Word çıktısı düz metindir. PowerPoint çıktısı sayfa
                      görselleridir. Excel aracı algılanabilen tabloları
                      çıkarır. OCR sonucunu ve önemli belgeleri her zaman
                      kontrol et.
                    </p>
                  </details>
                  <details>
                    <summary>Klavye kısayolları</summary>
                    <p>
                      Ctrl + O dosya ekler. Ctrl + K aramaya odaklanır. Ctrl +
                      ve Ctrl - arayüzü yakınlaştırır veya uzaklaştırır.
                    </p>
                  </details>
                </section>
                <section className="settings-section">
                  <h2>Gizlilik ve sürüm kapsamı</h2>
                  <p>
                    OSPDF 1.1.0. Kullanıcı hesabı, abonelik, reklam ve kullanım
                    takibi yoktur. Belgelerin gizliliği Windows kullanıcı
                    hesabının ve diskinin güvenliğine bağlıdır.
                  </p>
                  <p className="helper">
                    Bu sürüm bulut çeviri, yapay zekâ özeti, sertifikalı e-imza,
                    doğrudan tarayıcı donanımı veya doğrulanmış PDF/A çıktısı
                    sunmaz.
                  </p>
                </section>
              </div>
            </>
          ) : (
            <>
              <HomeDashboard
                directory={hash === "/tools" || hash === "/favorites"}
                favoritesView={hash === "/favorites"}
                query={query}
                tools={visibleTools}
                category={category}
                onCategory={setCategory}
                favorites={favorites}
                onFavorite={toggleFavorite}
                onTool={(id) => navigateTool(id)}
                onChoose={openFiles}
                onDrop={dropHomeFiles}
                files={visibleFiles}
                jobs={jobs}
                loading={loading}
                renderFiles={fileTable}
              />
            </>
          )}
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Icons.check size={18} />
          {toast}
          <button
            className="icon-button"
            aria-label="Bildirimi kapat"
            onClick={() => setToast("")}
          >
            <Icons.close size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function Empty({
  icon,
  title,
  text,
}: {
  icon: keyof typeof Icons;
  title: string;
  text: string;
}) {
  const Icon = Icons[icon];
  return (
    <div className="empty-state">
      <Icon size={34} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
