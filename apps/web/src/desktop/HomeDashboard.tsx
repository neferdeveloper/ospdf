import { useRef, useState, type ReactNode } from "react";
import { Icons } from "../components/Icon";
import type { StoredFile, DesktopJob } from "../lib/api";
import {
  categories,
  findTool,
  type Category,
  type DesktopTool,
} from "./catalog";

const preferred = [
  "merge",
  "split",
  "compress",
  "pdf-to-word",
  "sign",
  "organize",
];
const toolColor: Record<string, string> = {
  merge: "coral",
  split: "orange",
  compress: "green",
  "pdf-to-word": "blue",
  sign: "violet",
  organize: "gold",
  "word-to-pdf": "blue",
  "pdf-to-jpg": "blue",
  "jpg-to-pdf": "blue",
  "excel-to-pdf": "green",
  "pdf-to-excel": "green",
  ocr: "gold",
  protect: "violet",
  unlock: "violet",
  redact: "graphite",
  edit: "orange",
};
export const colorForTool = (id: string) => toolColor[id] || "coral";

export function HomeDashboard({
  directory,
  favoritesView,
  query,
  tools,
  category,
  onCategory,
  favorites,
  onFavorite,
  onTool,
  onChoose,
  onDrop,
  files,
  jobs,
  loading,
  renderFiles,
}: {
  directory: boolean;
  favoritesView: boolean;
  query: string;
  tools: DesktopTool[];
  category: Category;
  onCategory: (c: Category) => void;
  favorites: string[];
  onFavorite: (id: string) => void;
  onTool: (id: string) => void;
  onChoose: () => Promise<void>;
  onDrop: (files: File[]) => Promise<void>;
  files: StoredFile[];
  jobs: DesktopJob[];
  loading: boolean;
  renderFiles: (files: StoredFile[], compact?: boolean) => ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const featured = !directory && !query && category === "Tümü";
  const visible = featured
    ? preferred
        .map((id) => tools.find((t) => t.id === id))
        .filter((t): t is DesktopTool => !!t)
    : tools;
  const recent = jobs.filter((j) => j.status === "done").slice(0, 4);
  async function drop(incoming: File[]) {
    setImporting(true);
    try {
      await onDrop(incoming);
    } finally {
      setImporting(false);
    }
  }
  return (
    <div className={`studio-home ${directory ? "directory-view" : ""}`}>
      <div className="studio-home-main">
        {!directory && !query ? (
          <section className="studio-intro">
            <div className="studio-intro-copy">
              <h1>
                Belgelerine
                <br />
                yer aç.
              </h1>
              <p>
                Birleştir, dönüştür, düzenle.
                <br />
                PDF işlerin için kendine ait bir alan.
              </p>
              <span className="intro-local">
                <Icons.lock size={14} />
                Üyelik yok. Dosyaların cihazında.
              </span>
            </div>
            <div
              className={`home-drop ${dragging ? "is-dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void drop([...e.dataTransfer.files]);
              }}
            >
              <span className="home-drop-symbol">
                <Icons.file size={36} />
                <span>
                  <Icons.plus size={14} />
                </span>
              </span>
              <strong>
                {importing ? "Dosyalar ekleniyor…" : "Dosyalarını buraya bırak"}
              </strong>
              <button
                className="primary"
                disabled={importing}
                onClick={() => void onChoose()}
              >
                <Icons.plus size={17} />
                Dosya seç
              </button>
              <span className="drop-formats">
                PDF, Word, Excel, PowerPoint, JPG, PNG
              </span>
              <input
                ref={input}
                type="file"
                hidden
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
                onChange={(e) => {
                  void drop([...(e.target.files || [])]);
                  e.target.value = "";
                }}
              />
            </div>
          </section>
        ) : (
          <div className="directory-heading">
            <h1>
              {favoritesView
                ? "Favori araçların"
                : query
                  ? "Aradığını bul."
                  : "Her belge için bir araç."}
            </h1>
            <p>
              {query
                ? `“${query}” için ${tools.length} araç bulundu.`
                : favoritesView
                  ? "Elinin altında tutmak istediğin araçlar."
                  : "33 araç. Tek çalışma alanı. Tamamen senin kontrolünde."}
            </p>
          </div>
        )}
        <section className="studio-tools">
          <div className="section-heading">
            <h2>
              {featured
                ? "Sık kullandığın araçlar"
                : favoritesView
                  ? "Kaydettiğin araçlar"
                  : query
                    ? "Arama sonuçları"
                    : "PDF araçları"}
            </h2>
            {featured ? (
              <a className="quiet-link" href="#/tools">
                Tüm araçları gör
                <Icons.arrow size={16} />
              </a>
            ) : (
              <span>{visible.length} araç</span>
            )}
          </div>
          <div className="filter-tabs" aria-label="Araç kategorileri">
            {categories.map((c) => (
              <button
                key={c}
                className={category === c ? "active" : ""}
                onClick={() => onCategory(c)}
              >
                {c === "Tümü" && featured ? "Öne çıkan" : c}
              </button>
            ))}
          </div>
          <div className="studio-tool-list tools-grid">
            {visible.map((tool) => {
              const Icon = Icons[tool.icon];
              return (
                <article
                  className={`tool-card color-${colorForTool(tool.id)}`}
                  key={tool.id}
                >
                  <button className="tool-open" onClick={() => onTool(tool.id)}>
                    <span className="tool-icon">
                      <Icon size={25} />
                    </span>
                    <span className="tool-copy">
                      <h3>{tool.name}</h3>
                      <p>{tool.description}</p>
                    </span>
                    <span className="tool-arrow">
                      <Icons.chevron size={17} />
                    </span>
                  </button>
                  <button
                    className={`favorite-button ${favorites.includes(tool.id) ? "is-favorite" : ""}`}
                    title={
                      favorites.includes(tool.id)
                        ? "Favorilerden çıkar"
                        : "Favorilere ekle"
                    }
                    aria-label={`${tool.name} ${favorites.includes(tool.id) ? "favorilerden çıkar" : "favorilere ekle"}`}
                    aria-pressed={favorites.includes(tool.id)}
                    onClick={() => onFavorite(tool.id)}
                  >
                    <Icons.star size={15} />
                  </button>
                </article>
              );
            })}
          </div>
          {!visible.length && (
            <div className="empty-state">
              <Icons.search size={30} />
              <h3>Burada henüz bir araç yok.</h3>
              <p>
                {favoritesView
                  ? "Araçların yıldızına basarak favorilerine ekleyebilirsin."
                  : "Başka bir kelime veya kategori dene."}
              </p>
            </div>
          )}
        </section>
        <section className="studio-recents">
          <div className="section-heading">
            <h2>Son belgelerin</h2>
            <a className="quiet-link" href="#/files">
              Tüm dosyalarım
              <Icons.arrow size={16} />
            </a>
          </div>
          {loading ? (
            <div className="skeleton" />
          ) : files.length ? (
            renderFiles(files.slice(0, 4), true)
          ) : (
            <div className="studio-empty">
              <Icons.file size={32} />
              <div>
                <h3>İlk belgenle başla.</h3>
                <p>
                  Eklediğin belgeler ve hazırladığın dosyalar burada görünecek.
                </p>
              </div>
              <button className="text-button" onClick={() => void onChoose()}>
                Dosya ekle
                <Icons.plus size={16} />
              </button>
            </div>
          )}
        </section>
        <footer className="workspace-footer">
          <span>
            <Icons.lock size={13} />
            Belgelerin bu bilgisayarda işlenir.
          </span>
          <span>OSPDF · Masaüstü</span>
        </footer>
      </div>
      <aside className="home-rail">
        <section>
          <h2>Hızlı işlemler</h2>
          <div className="quick-list">
            {[
              {
                id: "open",
                title: "Dosya seç",
                desc: "Bilgisayarından belge ekle",
                icon: "plus",
              },
              {
                id: "ocr",
                title: "Metni tanı",
                desc: "Taranmış PDF’leri aranabilir yap",
                icon: "scan",
              },
              {
                id: "jpg-to-pdf",
                title: "Görseli PDF yap",
                desc: "JPG ve PNG’lerini bir araya getir",
                icon: "image",
              },
            ].map((item) => {
              const Icon = Icons[item.icon as keyof typeof Icons];
              return (
                <button
                  key={item.id}
                  onClick={() =>
                    item.id === "open" ? void onChoose() : onTool(item.id)
                  }
                >
                  <span>
                    <Icon size={21} />
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.desc}</small>
                  </div>
                  <Icons.chevron size={15} />
                </button>
              );
            })}
          </div>
        </section>
        <section className="rail-recent">
          <div className="section-heading">
            <h2>Son kullanılanlar</h2>
            <a href="#/history" aria-label="İşlem geçmişini aç">
              <Icons.arrow size={17} />
            </a>
          </div>
          {recent.length ? (
            <div className="rail-activity">
              {recent.map((j) => {
                const tool = findTool(j.tool);
                const Icon = Icons[tool?.icon || "file"];
                return (
                  <button key={j.id} onClick={() => onTool(j.tool)}>
                    <Icon size={20} />
                    <div>
                      <strong>{tool?.name || j.tool}</strong>
                      <small>
                        {new Date(j.createdAt).toLocaleDateString("tr-TR", {
                          day: "numeric",
                          month: "short",
                        })}
                      </small>
                    </div>
                    <Icons.chevron size={15} />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rail-empty">
              <Icons.clock size={31} />
              <strong>Henüz bir işlem yok.</strong>
              <p>Kullandığın araçlar burada yerini alacak.</p>
            </div>
          )}
        </section>
        <section className="rail-privacy">
          <Icons.lock size={21} />
          <h3>
            Sana ait.
            <br />
            Cihazında kalır.
          </h3>
          <p>
            Belgelerin bir sunucuya yüklenmez. Tüm işlemler kendi bilgisayarında
            gerçekleşir.
          </p>
          <a href="#/settings" className="quiet-link">
            Nasıl çalışır?
            <Icons.arrow size={15} />
          </a>
        </section>
      </aside>
    </div>
  );
}
