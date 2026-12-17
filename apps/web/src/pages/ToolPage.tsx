import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { toolById, type ToolId } from "@pdfly/shared";
import { Button } from "../components/Button";
import { Icons } from "../components/Icon";
import { TOOL_VISUALS } from "../data/tools";
import { api, type StoredFile } from "../lib/api";
import { useSession } from "../lib/session";
import { MarkPanel, type Mark } from "./MarkPanel";
import styles from "./tool.module.css";

const READY: ToolId[] = ["merge", "split", "organize", "compress", "jpg-to-pdf", "pdf-to-jpg", "word-to-pdf", "pdf-to-word", "sign", "edit"];
const LEVELS = ["less", "recommended", "extreme"] as const;

function acceptOf(toolId: ToolId): string {
  if (toolId === "jpg-to-pdf") return "image/jpeg,image/png";
  if (toolId === "word-to-pdf") return ".doc,.docx";
  return "application/pdf";
}

interface JobView {
  id: string;
  status: string;
  error: string | null;
  output: StoredFile | null;
}

export function ToolPage({ toolId, onNeedAuth }: { toolId: ToolId; onNeedAuth: () => void }) {
  const tool = toolById(toolId);
  const { user, refreshFiles } = useSession();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [ranges, setRanges] = useState("1-1");
  const [pages, setPages] = useState("1");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("recommended");
  const [marks, setMarks] = useState<Mark[]>([]);
  const [note, setNote] = useState("");
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!job || job.status === "done" || job.status === "failed") return undefined;
    const timer = setInterval(() => {
      void api.job(job.id).then((next) => {
        setJob(next);
        if (next.status === "done") void refreshFiles();
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [job, refreshFiles]);

  if (!tool) return null;
  const visual = TOOL_VISUALS[tool.id];
  const Icon = Icons[visual.icon];

  async function add(incoming: File[]) {
    if (!user) return onNeedAuth();
    setError(null);
    try {
      const stored: StoredFile[] = [];
      for (const file of incoming) stored.push(await api.upload(file));
      setFiles((current) => [...current, ...stored]);
      await refreshFiles();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed.");
    }
  }

  function options(): Record<string, unknown> {
    if (toolId === "split") {
      const parsed = ranges.split(",").map((part) => {
        const [start, end] = part.trim().split("-").map(Number);
        return [start, end ?? start];
      });
      return { ranges: parsed };
    }
    if (toolId === "organize") {
      return { pages: pages.split(",").map((part) => ({ page: Number(part.trim()) })) };
    }
    if (toolId === "compress") return { level };
    if (toolId === "sign" || toolId === "edit") return { marks };
    if (toolId === "watermark" || toolId === "ocr") return { text: note };
    if (toolId === "redact") return { boxes: [{ page: 1, x: 0.1, y: 0.4, width: 0.5, height: 0.06 }] };
    return {};
  }

  async function run() {
    setError(null);
    try {
      const created = await api.createJob(toolId, files.map((file) => file.id), options());
      void api.track(toolId);
      setJob({ id: created.id, status: created.status, error: null, output: null });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start.");
    }
  }

  return (
    <div className={styles.page}>
      <a href="#/" className={styles.back}><Icons.chevron size={14} /> Tüm araçlar</a>
      <div className={styles.head}>
        <span className={styles.badge} style={{ background: visual.tint }}><Icon size={20} /></span>
        <h1>{tool.name}</h1>
      </div>
      <p className={styles.hint}>{tool.hint}</p>
      {READY.includes(tool.id) ? (
        <Workspace
          toolId={tool.id} inputRef={inputRef} files={files} setFiles={setFiles}
          ranges={ranges} setRanges={setRanges} pages={pages} setPages={setPages}
          level={level} setLevel={setLevel} marks={marks} setMarks={setMarks} note={note} setNote={setNote} job={job} error={error}
          onAdd={add} onRun={run}
        />
      ) : (
        <p className={styles.note}>Bu araç henüz hazır değil.</p>
      )}
    </div>
  );
}

function Workspace(props: {
  toolId: ToolId;
  inputRef: RefObject<HTMLInputElement>;
  files: StoredFile[];
  setFiles: Dispatch<SetStateAction<StoredFile[]>>;
  ranges: string; setRanges: (value: string) => void;
  pages: string; setPages: (value: string) => void;
  level: (typeof LEVELS)[number]; setLevel: (value: (typeof LEVELS)[number]) => void;
  marks: Mark[]; setMarks: (marks: Mark[]) => void;
  note: string; setNote: (value: string) => void;
  job: JobView | null; error: string | null;
  onAdd: (files: File[]) => Promise<void>;
  onRun: () => Promise<void>;
}) {
  const { toolId, inputRef, files, setFiles, job, error, onAdd, onRun } = props;
  return (
    <>
      <div className={styles.drop} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        void onAdd([...event.dataTransfer.files]);
      }}>
        <p>Dosyayı buraya bırak</p>
        <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>Dosya seç</Button>
        <input ref={inputRef} type="file" hidden multiple={toolId === "merge" || toolId === "jpg-to-pdf"} accept={acceptOf(toolId)}
          onChange={(event) => { void onAdd([...(event.target.files ?? [])]); event.target.value = ""; }} />
      </div>

      {files.length > 0 && (
        <ul className={styles.list}>
          {files.map((file) => (
            <li key={file.id}>
              <strong>{file.name}</strong>
              <small>{file.size}</small>
              <button onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))}>Kaldır</button>
            </li>
          ))}
        </ul>
      )}

      {toolId === "split" && (
        <div className={styles.options}>
          <label>Sayfa aralıkları
            <input value={props.ranges} onChange={(event) => props.setRanges(event.target.value)} placeholder="1-3, 4-6" />
          </label>
        </div>
      )}
      {toolId === "organize" && (
        <div className={styles.options}>
          <label>Tutulacak sayfalar, sırayla
            <input value={props.pages} onChange={(event) => props.setPages(event.target.value)} placeholder="3, 1, 2" />
          </label>
          <small className={styles.note}>Sayfa numaralarını virgülle yaz. Yazmadığın sayfalar silinir.</small>
        </div>
      )}
      {toolId === "pdf-to-word" && (
        <small className={styles.note}>Yerleşim korunmaz ve taranmış sayfalar için gereken OCR henüz yok.</small>
      )}
      {toolId === "compress" && (
        <div className={styles.levels}>
          {LEVELS.map((item) => (
            <button key={item} className={item === props.level ? styles.picked : undefined} onClick={() => props.setLevel(item)}>
              {item[0]!.toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>
      )}

      {(toolId === "sign" || toolId === "edit") && (
        <MarkPanel mode={toolId} marks={props.marks} setMarks={props.setMarks} />
      )}

      {(toolId === "watermark" || toolId === "ocr") && (
        <div className={styles.options}>
          <label>{toolId === "watermark" ? "Filigran yazısı" : "Bulunan metin (boş bırakılırsa belgeden okunur)"}
            <input value={props.note} onChange={(event) => props.setNote(event.target.value)} placeholder={toolId === "watermark" ? "TASLAK" : ""} />
          </label>
        </div>
      )}
      {toolId === "redact" && (
        <small className={styles.note}>İlk sayfanın ortasına siyah bir bant çizilir. Alttaki metin belgede durur.</small>
      )}
      <p className={styles.note}>Fontlar, formlar, imzalar ve şifreleme bu işlemde değişebilir. Orijinal dosya olduğu gibi kalır.</p>

      <div style={{ marginTop: 16 }}>
        <Button type="button" disabled={files.length === 0 || job?.status === "processing"} onClick={() => void onRun()}>
          {job?.status === "processing" ? "Çalışıyor..." : "Başlat"}
        </Button>
      </div>
      {error && <p className={styles.failed} style={{ padding: 12, borderRadius: 12 }}>{error}</p>}
      {job && (
        <div className={`${styles.status} ${job.status === "failed" ? styles.failed : ""}`}>
          <strong>{job.status === "done" ? "Done." : job.status === "failed" ? "Tamamlanamadı." : "Dosyan işleniyor..."}</strong>
          {job.status === "done" && job.output && <a href={`/api/files/${job.output.id}`}>{job.output.name} indir</a>}
          {job.status === "failed" && <span>{job.error}</span>}
        </div>
      )}
    </>
  );
}
