import { useRef, useState, type DragEvent } from "react";
import { Button } from "../components/Button";
import { Icons } from "../components/Icon";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import styles from "./home.module.css";

export function Hero({ onNeedAuth }: { onNeedAuth: () => void }) {
  const { user, refreshFiles } = useSession();
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(files: File[]) {
    if (!user) {
      onNeedAuth();
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      for (const file of files) await api.upload(file);
      await refreshFiles();
      setMessage(files.length === 1 ? "Dosya eklendi." : `${files.length} dosya eklendi.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    void send([...event.dataTransfer.files]);
  }

  return (
    <section className={styles.hero}>
      <div className={styles.copy}>
        <h1>PDF'lerle çalışmanın kolay yolu.</h1>
        <p className={styles.lede}>
          Birleştir, böl, sıkıştır, dönüştür, düzenle, imzala ve sayfalarını yönet. Hepsi tek yerde.
        </p>
        <p className={styles.script}>
          Daha az dosya karmaşası.
          <br />
          Daha çok iş.
        </p>
      </div>

      <div className={styles.zone} onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
        <span className={styles.note}>PDF araçlarının hepsi burada</span>
        <span className={styles.cloud}>
          <Icons.upload size={26} />
        </span>
        <h2>PDF dosyalarını buraya bırak</h2>
        <p>ya da göz atmak için tıkla</p>
        <Button type="button" style={{ marginTop: 12 }} disabled={busy} onClick={() => inputRef.current?.click()}>
          <Icons.upload size={16} /> {busy ? "Yükleniyor..." : "Dosya seç"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          hidden
          multiple
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          onChange={(event) => {
            void send([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <p className={styles.fine}>{message ?? "Dosyaların bu bilgisayarda kalır, hiçbir yere gönderilmez. Fontlar, formlar ve imzalar işlemde değişebilir."}</p>
      </div>
    </section>
  );
}
