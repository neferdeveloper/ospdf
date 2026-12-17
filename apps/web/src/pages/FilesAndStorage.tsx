import { formatBytes } from "@pdfly/shared";
import { Icons } from "../components/Icon";
import { RECENT_FILES, STORAGE } from "../data/files";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import styles from "./home.module.css";

const TONES = ["paper", "sheet", "cover", "photo"] as const;
const FOLDER_NAMES = ["Belgeler", "Projeler", "Kişisel", "Arşiv"];
const FOLDER_KEYS = ["Documents", "Projects", "Personal", "Archive"];

function folderSizes(list: { folder: string; bytes: number }[]) {
  return FOLDER_NAMES.map((name, index) => ({
    name,
    size: formatBytes(list.filter((file) => file.folder === FOLDER_KEYS[index]).reduce((sum, file) => sum + file.bytes, 0)),
  }));
}

function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hours ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function FilesAndStorage() {
  const { user, files, refreshFiles } = useSession();
  const recent = files?.files.slice(0, 5) ?? [];

  return (
    <div className={styles.lower}>
      <section className={styles.panel}>
        <div className={styles.headRow}>
          <h2>
            <Icons.file size={16} /> Son dosyalar
          </h2>
          <a href="#/files" className={styles.link}>
            Tümünü gör <Icons.arrow size={14} />
          </a>
        </div>
        {recent.length > 0 ? (
          <div className={styles.fileRow}>
            {recent.map((file, index) => (
              <div key={file.id} className={styles.file}>
                <span className={`${styles.thumb} ${styles[TONES[index % TONES.length] ?? "paper"]}`} style={file.mime === "application/pdf" ? { backgroundImage: `url(/api/files/${file.id}/preview)`, backgroundSize: "cover" } : undefined} />
                <strong title={file.name}>{file.name}</strong>
                <small>
                  {file.size} · {ago(file.createdAt)}{" "}
                  <button className={styles.remove} onClick={() => void api.remove(file.id).then(refreshFiles)}>
                    Kaldır
                  </button>
                </small>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.fileRow}>
            
            <p className={styles.empty}>Henüz dosya yok. Başlamak için yukarıya bir dosya bırak.</p>
          </div>
        )}
      </section>

      <section className={styles.panel}>
        <div className={styles.headRow}>
          <h2>
            <Icons.cloud size={16} /> Depolama
          </h2>
          <a href="#/files" className={styles.link}>
            Yönet <Icons.arrow size={14} />
          </a>
        </div>
        <div className={styles.usage}>
          <span>
            {files
              ? `${files.storage.usedLabel} of ${files.storage.totalLabel} used`
              : `${STORAGE.used} of ${STORAGE.total} used`}
          </span>
        </div>
        <div className={styles.bar}>
          <span
            style={{
              width: `${Math.min(
                100,
                files && files.storage.total ? (files.storage.used / files.storage.total) * 100 : 0,
              )}%`,
            }}
          />
        </div>
        <ul className={styles.folders}>
          {folderSizes(files?.files ?? []).map((folder) => (
            <li key={folder.name}>
              <Icons.folder size={16} />
              {folder.name}
              <strong>{folder.size}</strong>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
