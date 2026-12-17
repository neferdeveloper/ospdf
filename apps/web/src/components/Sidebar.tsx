import { TOOLS } from "@pdfly/shared";
import { Icons, type IconName } from "./Icon";
import { useHash } from "../lib/router";
import styles from "./sidebar.module.css";

const TOOL_ICON: Record<string, IconName> = {
  merge: "merge",
  split: "split",
  compress: "compress",
  "pdf-to-word": "word",
  "word-to-pdf": "word",
  "jpg-to-pdf": "image",
  "pdf-to-jpg": "image",
  sign: "sign",
  edit: "edit",
  organize: "organize",
  watermark: "file",
  redact: "edit",
  ocr: "file",
};

const FILES: { label: string; icon: IconName }[] = [
  { label: "Recent Files", icon: "clock" },
  { label: "Cloud Storage", icon: "cloud" },
  { label: "Shared with me", icon: "users" },
];

export function Sidebar() {
  const hash = useHash();
  const onFiles = hash === "/files";
  return (
    <aside className={styles.side}>
      <a href="#/" className={hash === "/" ? styles.home : styles.link}>
        <Icons.home size={18} />
        Home
      </a>

      <p className={styles.group}>Araçlar</p>
      {TOOLS.map((tool) => {
        const Icon = Icons[TOOL_ICON[tool.id] ?? "file"];
        const active = hash === `/tools/${tool.id}`;
        return (
          <a key={tool.id} href={`#/tools/${tool.id}`} className={active ? styles.home : styles.link} aria-current={active ? "page" : undefined}>
            <Icon size={18} />
            {tool.name}
          </a>
        );
      })}

      <p className={styles.group}>Dosyalarım</p>
      <a href="#/files" className={onFiles ? styles.home : styles.link} aria-current={onFiles ? "page" : undefined}>
        <Icons.clock size={18} />
        Tüm dosyalar
      </a>
    </aside>
  );
}
