import { useEffect, useRef, useState, type PointerEvent } from "react";
import { formatBytes } from "@pdfly/shared";
import { Icons } from "../components/Icon";
import {
  api,
  type StoredFile,
  type DesktopJob,
  type DocumentInfo,
} from "../lib/api";
import type { DesktopTool } from "./catalog";
import { saveFile } from "./App";
import { DocumentThumbnail } from "./DocumentThumbnail";
import { describeSelection, rangeTools } from "./page-selection";

interface Mark {
  kind: "text" | "rect" | "image";
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  size?: number;
  image?: string;
}
type Options = Record<string, unknown>;

export function Workspace({
  tool,
  initialFiles,
  library,
  onRefresh,
  notify,
  office,
}: {
  tool: DesktopTool;
  initialFiles: StoredFile[];
  library: StoredFile[];
  onRefresh: () => Promise<void>;
  notify: (message: string) => void;
  office?: boolean;
}) {
  const [files, setFiles] = useState<StoredFile[]>(initialFiles);
  const [info, setInfo] = useState<DocumentInfo | null>(null);
  const [infoError, setInfoError] = useState("");
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [job, setJob] = useState<DesktopJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [options, setOptions] = useState<Options>({
    pages: "",
    ranges: "1",
    angle: 90,
    level: "recommended",
    text: "TASLAK",
    margin: 10,
    start: 1,
    password: "",
    newPassword: "",
    language: "tur+eng",
    html: "<h1>Merhaba</h1>\n<p>İlk PDF belgem.</p>",
  });
  const [marks, setMarks] = useState<Mark[]>([]);
  const [markText, setMarkText] = useState("");
  const [markKind, setMarkKind] = useState<Mark["kind"]>("text");
  const [markSize, setMarkSize] = useState(16);
  const [signature, setSignature] = useState("");
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [previewId, setPreviewId] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const signaturePad = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const busy =
    starting || job?.status === "queued" || job?.status === "processing";
  const editor = ["edit", "sign", "redact"].includes(tool.id);
  const officeTool = ["word-to-pdf", "excel-to-pdf", "ppt-to-pdf"].includes(
    tool.id,
  );
  const Icon = Icons[tool.icon];
  const update = (key: string, value: unknown) => {
    if (busy) return;
    setOptions((o) => ({ ...o, [key]: value }));
    setJob(null);
  };
  const previewFile = files.find((f) => f.id === previewId) || files[0];
  const firstId = previewFile?.id;
  const pdf = previewFile?.mime === "application/pdf";
  const split = tool.id === "split";
  const rangeKey = split ? "ranges" : "pages";
  const range = rangeTools.has(tool.id)
    ? describeSelection(tool.id, String(options[rangeKey] ?? ""), info?.pages)
    : null;
  const rangeError = range && "error" in range ? range.error : "";
  const rangeStatus = range && "status" in range ? range.status : "";


  useEffect(() => {
    setFiles(initialFiles);
  }, [initialFiles]);
  useEffect(() => {
    setInfo(null);
    setInfoError("");
    setPage(1);
    setMarks([]);
    setFieldValues({});
    setPreview("");
    if (!firstId || !pdf) return;
    let alive = true;
    void api
      .info(firstId, String(options.password || ""))
      .then((data) => {
        if (!alive) return;
        // Metadata may arrive after the user has already typed a range.
        // Blank already means all pages, except for explicit removal.
        setInfo(data);
      })
      .catch((e) => {
        if (alive) setInfoError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [firstId, pdf]);
  useEffect(() => {
    if (!firstId || !pdf || !info) return;
    let alive = true;
    let objectUrl = "";
    setPreviewLoading(true);
    setPreview("");
    void fetch(`/api/files/${firstId}/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page, password: options.password, zoom: 1.15 }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json()).error);
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (alive) setPreview(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((e) => {
        if (alive) setInfoError(e.message);
      })
      .finally(() => {
        if (alive) setPreviewLoading(false);
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [firstId, pdf, info, page]);
  useEffect(() => {
    if (!job || !["queued", "processing"].includes(job.status)) return;
    let alive = true;
    const timer = setInterval(() => {
      void api
        .desktopJob(job.id)
        .then((next) => {
          if (!alive) return;
          setJob(next);
          if (next.status === "done") {
            void onRefresh().catch((e) => notify(e.message));
            notify("İşlem tamamlandı. Sonuçları kaydedebilirsin.");
          }
        })
        .catch((e) => {
          if (alive) setError(`İşlem durumu alınamadı: ${e.message}`);
        });
    }, 900);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [job?.id, job?.status, onRefresh, notify]);

  function accepts(file: StoredFile | File) {
    const name = file.name.toLowerCase();
    if (tool.id === "jpg-to-pdf") return /\.(jpe?g|png)$/.test(name);
    if (tool.id === "word-to-pdf") return /\.docx?$/.test(name);
    if (tool.id === "excel-to-pdf") return /\.xlsx?$/.test(name);
    if (tool.id === "ppt-to-pdf") return /\.pptx?$/.test(name);
    return name.endsWith(".pdf");
  }
  function addStored(incoming: StoredFile[]) {
    const accepted = incoming.filter(accepts);
    if (accepted.length !== incoming.length)
      setError(
        "Bazı dosyalar bu araca uygun değil. Desteklenen dosya türünü seç.",
      );
    setFiles((current) => {
      const next = [
        ...current,
        ...accepted.filter((f) => !current.some((c) => c.id === f.id)),
      ];
      return tool.multiple ? next : next.slice(-1);
    });
    setJob(null);
  }
  async function add(incoming: File[]) {
    setError("");
    setImporting(true);
    try {
      const accepted = incoming.filter(accepts);
      if (accepted.length !== incoming.length)
        throw new Error("Bu araca uygun dosya türlerini seç.");
      const added = [];
      for (const file of accepted) added.push(await api.upload(file));
      addStored(added);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }
  const choose = async () => {
    if (!window.ospdf) {
      input.current?.click();
      return;
    }
    setError("");
    setImporting(true);
    try {
      addStored(await window.ospdf.chooseFiles());
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  };
  async function unlockPreview() {
    if (!firstId) return;
    setInfoError("");
    try {
      setInfo(await api.info(firstId, String(options.password)));
    } catch (e) {
      setInfoError((e as Error).message);
    }
  }
  async function run() {
    setError("");
    setStarting(true);
    try {
      if (rangeError) throw new Error(rangeError);
      if (editor && !marks.length)
        throw new Error("Önizleme üzerinde en az bir öğe ekle.");
      if (tool.id === "merge" && files.length < 2)
        throw new Error("Birleştirmek için en az iki PDF ekle.");
      if (tool.id === "compare" && files.length !== 2)
        throw new Error("Karşılaştırmak için tam iki PDF seç.");
      if (officeTool && office === false)
        throw new Error(
          "Önce LibreOffice kur. Ayarlar bölümünden durumunu kontrol edebilirsin.",
        );
      const created = await api.createJob(
        tool.id,
        files.map((f) => f.id),
        { ...options, marks, fields: fieldValues },
      );
      setJob({
        id: created.id,
        status: created.status,
        tool: tool.id,
        error: null,
        createdAt: new Date().toISOString(),
        outputs: [],
      });
      void api.track(tool.id).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }
  function reorder(index: number, direction: number) {
    setFiles((current) => {
      const copy = [...current];
      [copy[index], copy[index + direction]] = [
        copy[index + direction]!,
        copy[index]!,
      ];
      return copy;
    });
    setJob(null);
  }
  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(0.99, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(0.99, (event.clientY - rect.top) / rect.height)),
    };
  }
  function startMark(event: PointerEvent<HTMLDivElement>) {
    if (!editor || busy) return;
    const p = point(event);
    if (tool.id === "redact" || markKind === "rect") {
      dragStart.current = p;
      event.currentTarget.setPointerCapture(event.pointerId);
      setSelection({ ...p, width: 0, height: 0 });
      return;
    }
    if (tool.id === "sign" || markKind === "image") {
      if (!signature) {
        setError("Önce bir imza çiz veya bir görsel ekle.");
        return;
      }
      setMarks((m) => [
        ...m,
        {
          kind: "image",
          page,
          ...p,
          width: Math.min(0.3, 1 - p.x),
          height: Math.min(0.12, 1 - p.y),
          image: signature,
        },
      ]);
    } else {
      if (!markText.trim()) {
        setError("Önce eklenecek metni yaz.");
        return;
      }
      setMarks((m) => [
        ...m,
        {
          kind: "text",
          page,
          ...p,
          width: Math.min(0.8, 1 - p.x),
          height: Math.min(0.15, 1 - p.y),
          text: markText,
          size: markSize,
        },
      ]);
    }
    setError("");
    setJob(null);
  }
  function finishMark(event: PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    const end = point(event),
      start = dragStart.current;
    dragStart.current = null;
    const box = {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x),
      height: Math.abs(end.y - start.y),
    };
    setSelection(null);
    if (box.width > 0.005 && box.height > 0.005) {
      setMarks((m) => [...m, { kind: "rect", page, ...box }]);
      setJob(null);
    }
  }
  function draw(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const pad = event.currentTarget;
    const r = pad.getBoundingClientRect();
    const ctx = pad.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#203f53";
    ctx.lineTo(
      ((event.clientX - r.left) * pad.width) / r.width,
      ((event.clientY - r.top) * pad.height) / r.height,
    );
    ctx.stroke();
  }
  const readImage = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSignature(String(reader.result));
      setMarkKind("image");
    };
    reader.readAsDataURL(file);
  };
  const selectedLibrary = library.filter(
    (f) => accepts(f) && !files.some((chosen) => chosen.id === f.id),
  );
  function field(
    label: string,
    key: string,
    type = "text",
    extra: Record<string, unknown> = {},
  ) {
    return (
      <label className="field">
        <span>{label}</span>
        <input
          type={type}
          value={String(options[key] ?? "")}
          onChange={(e) =>
            update(
              key,
              type === "number" ? Number(e.target.value) : e.target.value,
            )
          }
          {...extra}
        />
      </label>
    );
  }

  return (
    <div className="tool-workspace">
      <a className="back-link" href="#/">
        <Icons.chevron size={14} />
        Tüm araçlar
      </a>
      <div className="page-heading tool-heading">
        <span className="tool-icon large">
          <Icon size={28} />
        </span>
        <div>
          <h1>{tool.name}</h1>
          <p>{tool.hint}</p>
        </div>
        <span className="local-indicator">
          <span className="status-dot" />
          Yerel işlem
        </span>
      </div>
      <div className="work-layout">
        <section className="work-canvas">
          {tool.id === "html-to-pdf" ? (
            <div className="html-editor">
              <label className="field">
                <span>HTML içeriği</span>
                <textarea
                  value={String(options.html)}
                  onChange={(e) => update("html", e.target.value)}
                  spellCheck={false}
                />
              </label>
              <p className="helper">
                CSS’yi style etiketiyle ekleyebilirsin. Güvenlik için betikler
                ve harici kaynaklar yüklenmez.
              </p>
            </div>
          ) : (
            <>
              <div
                className={`drop-zone ${dragging ? "dragging" : ""} ${files.length ? "compact" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (!busy) void add([...e.dataTransfer.files]);
                }}
              >
                <span className="drop-icon">
                  <Icons.upload size={28} />
                </span>
                <h2>
                  {importing
                    ? "Dosyalar ekleniyor…"
                    : files.length
                      ? "Başka dosya ekle"
                      : "Dosyanı buraya bırak"}
                </h2>
                <p>veya bilgisayarından seç · Dosya başına en fazla 500 MB</p>
                <div className="drop-actions">
                  <button
                    disabled={importing || busy}
                    className="primary"
                    onClick={() => void choose()}
                  >
                    <Icons.plus size={17} />
                    Dosya seç
                  </button>
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() => setShowLibrary(!showLibrary)}
                  >
                    <Icons.folder size={16} />
                    Kütüphaneden seç
                  </button>
                </div>
                <input
                  ref={input}
                  type="file"
                  accept={tool.accept}
                  multiple={tool.multiple}
                  hidden
                  onChange={(e) => {
                    void add([...(e.target.files || [])]);
                    e.target.value = "";
                  }}
                />
              </div>
              {showLibrary && (
                <section className="library-picker">
                  <div className="section-heading">
                    <h3>Yerel kütüphane</h3>
                    <button
                      className="icon-button"
                      aria-label="Kütüphaneyi kapat"
                      onClick={() => setShowLibrary(false)}
                    >
                      <Icons.close size={16} />
                    </button>
                  </div>
                  {selectedLibrary.length ? (
                    selectedLibrary.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          addStored([f]);
                          setShowLibrary(false);
                        }}
                      >
                        <Icons.file size={17} />
                        <span>{f.name}</span>
                        <small>{formatBytes(f.bytes)}</small>
                        <Icons.plus size={16} />
                      </button>
                    ))
                  ) : (
                    <p className="helper">Bu araca uygun başka dosya yok.</p>
                  )}
                </section>
              )}
              {files.length > 0 && (
                <section
                  className={`input-files ${tool.multiple ? "thumbnail-tray" : ""}`}
                  aria-label="Seçilen dosyalar"
                >
                  {files.map((f, i) => (
                    <div className="input-file" key={f.id}>
                      {tool.multiple && (
                        <>
                          <span className="document-order">{i + 1}</span>
                          <DocumentThumbnail
                            file={f}
                            password={String(options.password || "")}
                            onSelect={() =>
                              setPreviewId(previewId === f.id ? "" : f.id)
                            }
                          />
                        </>
                      )}
                      <span className="file-type">
                        {f.name.split(".").pop()?.toUpperCase()}
                      </span>
                      <div>
                        <strong title={f.name}>{f.name}</strong>
                        <small>
                          {formatBytes(f.bytes)}
                          {f.id === firstId && info
                            ? ` · ${info.pages} sayfa`
                            : ""}
                        </small>
                      </div>
                      {tool.multiple && (
                        <>
                          <button
                            className="icon-button"
                            disabled={i === 0 || busy}
                            title="Yukarı taşı"
                            aria-label={`${f.name} yukarı taşı`}
                            onClick={() => reorder(i, -1)}
                          >
                            <Icons.arrow size={16} className="move-up"/>
                          </button>
                          <button
                            className="icon-button"
                            disabled={i === files.length - 1 || busy}
                            title="Aşağı taşı"
                            aria-label={`${f.name} aşağı taşı`}
                            onClick={() => reorder(i, 1)}
                          >
                            <Icons.arrow size={16} className="move-down"/>
                          </button>
                        </>
                      )}
                      <button
                        className="icon-button"
                        disabled={busy}
                        aria-label={`${f.name} seçimden çıkar`}
                        title="Seçimden çıkar"
                        onClick={() => {
                          setFiles((current) =>
                            current.filter((c) => c.id !== f.id),
                          );
                          setJob(null);
                        }}
                      >
                        <Icons.close size={16} />
                      </button>
                    </div>
                  ))}
                </section>
              )}
              {pdf &&
                files.length > 0 &&
                (!tool.multiple || files.length === 1 || !!previewId) && (
                  <section className="document-viewer">
                    <div className="viewer-toolbar">
                      <strong>Belge önizlemesi</strong>
                      <div>
                        <button
                          className="icon-button"
                          aria-label="Önceki sayfa"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => p - 1)}
                        >
                        <Icons.chevron size={17} className="previous-chevron"/>
                        </button>
                        <span>
                          {page} / {info?.pages || "—"}
                        </span>
                        <button
                          className="icon-button"
                          aria-label="Sonraki sayfa"
                          disabled={!info || page >= info.pages}
                          onClick={() => setPage((p) => p + 1)}
                        >
                        <Icons.chevron size={17}/>
                        </button>
                      </div>
                    </div>
                    {infoError && (
                      <div className="preview-error">
                        <p>{infoError}</p>
                        {field("Dosya şifresi", "password", "password")}
                        <button
                          className="secondary"
                          onClick={() => void unlockPreview()}
                        >
                          Şifreyle aç
                        </button>
                      </div>
                    )}
                    {previewLoading ? (
                      <div className="preview-loading">
                        <span className="skeleton" />
                        Sayfa hazırlanıyor…
                      </div>
                    ) : preview ? (
                      <div
                        className={`preview-page ${editor ? "interactive" : ""}`}
                        onPointerDown={startMark}
                        onPointerMove={(e) => {
                          if (!dragStart.current) return;
                          const p = point(e),
                            s = dragStart.current;
                          setSelection({
                            x: Math.min(s.x, p.x),
                            y: Math.min(s.y, p.y),
                            width: Math.abs(p.x - s.x),
                            height: Math.abs(p.y - s.y),
                          });
                        }}
                        onPointerUp={finishMark}
                        onPointerCancel={() => {
                          dragStart.current = null;
                          setSelection(null);
                        }}
                      >
                        <img
                          src={preview}
                          alt={`${previewFile!.name}, sayfa ${page}`}
                          draggable={false}
                        />
                        {marks
                          .filter((m) => m.page === page)
                          .map((m, i) => (
                            <span
                              key={i}
                              className={`preview-mark ${tool.id === "redact" ? "redaction" : m.kind}`}
                              style={{
                                left: `${m.x * 100}%`,
                                top: `${m.y * 100}%`,
                                width: `${m.width * 100}%`,
                                height: `${m.height * 100}%`,
                                fontSize: `${m.size || 16}px`,
                              }}
                            >
                              {m.kind === "text" ? (
                                m.text
                              ) : m.kind === "image" ? (
                                <img
                                  src={m.image}
                                  alt="Yerleştirilen imza veya görsel"
                                />
                              ) : null}
                            </span>
                          ))}
                        {selection && (
                          <span
                            className="selection-box"
                            style={{
                              left: `${selection.x * 100}%`,
                              top: `${selection.y * 100}%`,
                              width: `${selection.width * 100}%`,
                              height: `${selection.height * 100}%`,
                            }}
                          />
                        )}
                      </div>
                    ) : !infoError ? (
                      <p className="helper">Belge bilgileri okunuyor…</p>
                    ) : null}
                    {editor && (
                      <p className="viewer-hint">
                        {tool.id === "redact"
                          ? "Kaldırılacak alanı sürükleyerek seç."
                          : markKind === "rect"
                            ? "Vurgu alanını sürükleyerek seç."
                            : "Öğeyi yerleştirmek için sayfaya tıkla."}
                      </p>
                    )}
                  </section>
                )}
            </>
          )}
          {job?.status === "done" && (
            <section className="result-panel" role="status">
              <div className="result-heading">
                <Icons.check size={26} />
                <div>
                  <h2>Belgen hazır.</h2>
                  <p>
                    Sonuçlar kütüphaneye eklendi. İstediğin klasöre
                    kaydedebilirsin.
                  </p>
                </div>
              </div>
              {job.outputs?.map((f) => (
                <div className="result-file" key={f.id}>
                  <Icons.file size={19} />
                  <div>
                    <strong>{f.name}</strong>
                    <small>{formatBytes(f.bytes)}</small>
                  </div>
                  <button
                    className={
                      f.name.endsWith(".zip") ? "primary" : "secondary"
                    }
                    onClick={() =>
                      void saveFile(f)
                        .then((saved) => saved && notify("Dosya kaydedildi."))
                        .catch((e) => notify(e.message))
                    }
                  >
                    <Icons.download size={16} />
                    {f.name.endsWith(".zip")
                      ? "Tümünü ZIP olarak kaydet"
                      : "Kaydet"}
                  </button>
                </div>
              ))}
            </section>
          )}
        </section>
        <aside className="work-options">
          <h2>İşlem ayarları</h2>
          {tool.multiple && (
            <p className="helper">
              {tool.id === "compare"
                ? "Tam iki PDF ekle. İlk dosya kaynak, ikinci dosya karşılaştırılan sürümdür."
                : "Dosyaların sırası çıktıdaki sıradır. Oklarla değiştirebilirsin."}
            </p>
          )}
          {range && (
            <>
              {field(
                split
                  ? "Sayfa aralıkları"
                  : tool.id === "remove-pages"
                    ? "Silinecek sayfalar"
                    : tool.id === "organize"
                      ? "Tutulacak sayfalar, sırayla"
                      : "Sayfalar",
                rangeKey,
                "text",
                {
                  placeholder: split ? "Örnek: 1-3, 4-6" : "Örnek: 1-3, 5",
                  "aria-invalid": Boolean(rangeError && files.length),
                  "aria-describedby": "page-range-help page-range-feedback",
                  spellCheck: false,
                },
              )}
              <p className="helper" id="page-range-help">
                {split
                  ? "Virgülle ayırdığın her aralık ayrı bir PDF olur."
                  : tool.id === "remove-pages"
                    ? "Silinecek sayfaları virgülle ayır. Kaynak PDF değişmez."
                    : "Tüm sayfalar için boş bırak. Aralık için tire, ayrı sayfalar için virgül kullan."}
              </p>
              <div id="page-range-feedback" aria-live="polite" aria-atomic="true">
                {files.length > 0 && rangeError
                  ? <p className="error-banner">{rangeError}</p>
                  : files.length > 0 && rangeStatus
                    ? <p className="helper">{rangeStatus}</p>
                    : null}
              </div>
            </>
          )}
          {tool.id === "organize" && info && (
            <div className="page-order-controls">
              <button
                className="secondary"
                onClick={() =>
                  update(
                    "pages",
                    Array.from(
                      { length: info.pages },
                      (_, i) => info.pages - i,
                    ).join(", "),
                  )
                }
              >
                Sırayı ters çevir
              </button>
              <button
                className="text-button"
                onClick={() => update("pages", `1-${info.pages}`)}
              >
                Tüm sayfalar
              </button>
            </div>
          )}
          {tool.id === "rotate" && (
            <label className="field">
              <span>Döndürme açısı</span>
              <select
                value={String(options.angle)}
                onChange={(e) => update("angle", Number(e.target.value))}
              >
                <option value="90">90° sağa</option>
                <option value="180">180° ters çevir</option>
                <option value="270">90° sola</option>
              </select>
            </label>
          )}
          {tool.id === "compress" && (
            <div className="compression-options">
              {[
                {
                  id: "less",
                  title: "Yüksek kalite",
                  text: "Daha az sıkıştırma",
                },
                {
                  id: "recommended",
                  title: "Dengeli",
                  text: "Önerilen kalite ve boyut",
                },
                {
                  id: "extreme",
                  title: "En küçük boyut",
                  text: "Görsel kalitesi azalabilir",
                },
              ].map((item) => (
                <label
                  key={item.id}
                  className={options.level === item.id ? "chosen" : ""}
                >
                  <input
                    type="radio"
                    name="level"
                    checked={options.level === item.id}
                    onChange={() => update("level", item.id)}
                  />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.text}</small>
                  </span>
                </label>
              ))}
            </div>
          )}
          {tool.id === "crop" &&
            field("Her kenardan kırp (mm)", "margin", "number", {
              min: 0,
              max: 200,
              step: 1,
            })}
          {tool.id === "watermark" && field("Filigran metni", "text")}
          {tool.id === "page-numbers" &&
            field("Başlangıç numarası", "start", "number", {
              min: 0,
              max: 999999,
            })}
          {tool.id === "protect" &&
            field("Yeni dosya şifresi", "newPassword", "password", {
              minLength: 4,
              autoComplete: "new-password",
            })}
          {tool.id === "unlock" &&
            field("Mevcut dosya şifresi", "password", "password", {
              autoComplete: "off",
            })}
          {tool.id === "ocr" && (
            <label className="field">
              <span>Belge dili</span>
              <select
                value={String(options.language)}
                onChange={(e) => update("language", e.target.value)}
              >
                <option value="tur+eng">Türkçe ve İngilizce</option>
                <option value="tur">Türkçe</option>
                <option value="eng">İngilizce</option>
              </select>
            </label>
          )}
          {editor && (
            <>
              <div className="editor-mode">
                {tool.id === "edit" &&
                  (["text", "rect", "image"] as const).map((kind) => (
                    <button
                      key={kind}
                      className={markKind === kind ? "active" : ""}
                      onClick={() => setMarkKind(kind)}
                    >
                      {kind === "text"
                        ? "Metin"
                        : kind === "rect"
                          ? "Vurgu"
                          : "Görsel"}
                    </button>
                  ))}
              </div>
              {tool.id === "edit" && markKind === "text" && (
                <>
                  <label className="field">
                    <span>Eklenecek metin</span>
                    <textarea
                      value={markText}
                      onChange={(e) => setMarkText(e.target.value)}
                      placeholder="Metnini yaz"
                      rows={3}
                    />
                  </label>
                  <label className="field">
                    <span>Yazı boyutu</span>
                    <input
                      type="number"
                      value={markSize}
                      min={8}
                      max={72}
                      onChange={(e) => setMarkSize(Number(e.target.value))}
                    />
                  </label>
                </>
              )}
              {tool.id === "sign" && (
                <>
                  <p className="helper">İmzanı aşağıya çiz.</p>
                  <canvas
                    className="signature-pad"
                    ref={signaturePad}
                    width={500}
                    height={180}
                    onPointerDown={(e) => {
                      drawing.current = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const c = e.currentTarget.getContext("2d");
                      const r = e.currentTarget.getBoundingClientRect();
                      c?.beginPath();
                      c?.moveTo(
                        ((e.clientX - r.left) * 500) / r.width,
                        ((e.clientY - r.top) * 180) / r.height,
                      );
                    }}
                    onPointerMove={draw}
                    onPointerUp={() => {
                      drawing.current = false;
                      setSignature(
                        signaturePad.current?.toDataURL("image/png") || "",
                      );
                    }}
                    onPointerCancel={() => {
                      drawing.current = false;
                    }}
                  />
                  <button
                    className="text-button"
                    onClick={() => {
                      signaturePad.current
                        ?.getContext("2d")
                        ?.clearRect(0, 0, 500, 180);
                      setSignature("");
                    }}
                  >
                    Çizimi temizle
                  </button>
                </>
              )}
              {(tool.id === "sign" ||
                (tool.id === "edit" && markKind === "image")) && (
                <>
                  <button
                    className="secondary full-width"
                    onClick={() => imageInput.current?.click()}
                  >
                    <Icons.image size={16} />
                    Görsel seç
                  </button>
                  <input
                    type="file"
                    ref={imageInput}
                    accept="image/png,image/jpeg"
                    hidden
                    onChange={(e) => readImage(e.target.files?.[0])}
                  />
                  {signature && (
                    <p className="available">
                      Görsel hazır. Sayfaya tıklayarak yerleştir.
                    </p>
                  )}
                </>
              )}
              {marks.length > 0 && (
                <div className="marks-list">
                  <h3>Eklenen öğeler ({marks.length})</h3>
                  {marks.map((m, i) => (
                    <div key={i}>
                      <span>
                        {i + 1}.{" "}
                        {tool.id === "redact"
                          ? "Karartma"
                          : m.kind === "text"
                            ? m.text
                            : m.kind === "image"
                              ? "Görsel"
                              : "Vurgu"}
                        <small>Sayfa {m.page}</small>
                      </span>
                      <button
                        className="icon-button"
                        title="Öğeyi kaldır"
                        aria-label={`${i + 1}. öğeyi kaldır`}
                        onClick={() => {
                          setMarks((current) =>
                            current.filter((_, index) => index !== i),
                          );
                          setJob(null);
                        }}
                      >
                        <Icons.close size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {tool.id === "fill-forms" &&
            (info?.fields.length ? (
              <div className="form-fields">
                {info.fields.map((f, i) => (
                  <label className="field" key={`${f.name}-${i}`}>
                    <span>
                      {f.name} <small>(sayfa {f.page})</small>
                    </span>
                    {f.type === "CheckBox" ? (
                      <select
                        value={fieldValues[f.name] ?? f.value ?? "Off"}
                        onChange={(e) =>
                          setFieldValues((v) => ({
                            ...v,
                            [f.name]: e.target.value,
                          }))
                        }
                      >
                        <option value="Off">İşaretli değil</option>
                        <option value={f.onValue || "Yes"}>İşaretli</option>
                      </select>
                    ) : f.choices?.length ? (
                      <select
                        value={fieldValues[f.name] ?? f.value ?? ""}
                        onChange={(e) =>
                          setFieldValues((v) => ({
                            ...v,
                            [f.name]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Seç</option>
                        {f.choices.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={fieldValues[f.name] ?? f.value ?? ""}
                        onChange={(e) =>
                          setFieldValues((v) => ({
                            ...v,
                            [f.name]: e.target.value,
                          }))
                        }
                      />
                    )}
                  </label>
                ))}
              </div>
            ) : (
              <p className="helper">
                {files.length
                  ? "Bu belgede doldurulabilir form alanı bulunamadı. Metin eklemek için PDF düzenle aracını kullan."
                  : "Form alanlarını görmek için bir PDF ekle."}
              </p>
            ))}
          {officeTool && office === false && (
            <div className="warning-note">
              LibreOffice kurulu değil. Kurduktan sonra uygulamayı yeniden aç.
            </div>
          )}
          {tool.note && (
            <div className="tool-note">
              <Icons.chat size={17} />
              <p>{tool.note}</p>
            </div>
          )}
          <div className="run-area">
            <p>
              <Icons.layers size={15} />
              Orijinal dosyan korunur.
              <br />
              Sonuç yeni bir dosya olarak oluşturulur.
            </p>
            <button
              className="primary full-width"
              disabled={
                busy ||
                importing ||
                Boolean(rangeError) ||
                (!files.length && tool.id !== "html-to-pdf") ||
                (officeTool && office === false)
              }
              onClick={() => void run()}
            >
              {busy ? (
                <>
                  <span className="working-dot" />
                  {job?.status === "queued" ? "Sıraya alındı…" : "İşleniyor…"}
                </>
              ) : (
                <>
                  <Icon size={17} />
                  {tool.name}
                </>
              )}
            </button>
            {busy && (
              <p className="helper" role="status">
                Belge cihazında işleniyor. Büyük dosyalar ve OCR birkaç dakika
                sürebilir.
              </p>
            )}
          </div>
          {(error || job?.status === "failed") && (
            <div className="error-banner" role="alert">
              {error || job?.error}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
