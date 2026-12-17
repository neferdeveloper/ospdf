import { formatBytes } from "@pdfly/shared";
import { useState } from "react";
import { Icons } from "../components/Icon";
import { api, type StoredFile } from "../lib/api";
import { useSession } from "../lib/session";
import styles from "./files.module.css";

const FOLDER_LABELS: Record<string, string> = {
  Belgeler: "Documents",
  Projeler: "Projects",
  Kişisel: "Personal",
  Arşiv: "Archive",
};

export function FilesPage() {
  const { files, refreshFiles } = useSession();
  const [folder, setFolder] = useState("Belgeler");

  const visible = (files?.files ?? []).filter((file) => file.folder === FOLDER_LABELS[folder]);

  async function move(file: StoredFile, label: string) {
    await api.move(file.id, FOLDER_LABELS[label] ?? label);
    await refreshFiles();
  }

  return (
    <div>
      <h1 className={styles.title}>Dosyaların</h1>
      <div className={styles.tabs}>
        {Object.keys(FOLDER_LABELS).map((name) => (
          <button key={name} className={name === folder ? styles.picked : undefined} onClick={() => setFolder(name)}>
            {name}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className={styles.note}>{folder} klasöründe bir şey yok.</p>
      ) : (
        <ul className={styles.list}>
          {visible.map((file) => (
            <li key={file.id}>
              <Icons.file size={16} />
              <a href={`/api/files/${file.id}`}>{file.name}</a>
              <small>{file.size}</small>
              <select
                value={Object.entries(FOLDER_LABELS).find(([, value]) => value === file.folder)?.[0] ?? "Belgeler"}
                onChange={(event) => void move(file, event.target.value)}
                aria-label="Klasöre taşı"
              >
                {Object.keys(FOLDER_LABELS).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <button onClick={() => void api.remove(file.id).then(refreshFiles)}>Kaldır</button>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>
        {formatBytes(files?.storage.used ?? 0)} / {formatBytes(files?.storage.total ?? 0)} kullanılıyor.
      </p>
    </div>
  );
}
