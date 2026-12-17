import { TOOLS } from "@pdfly/shared";
import { Icons } from "../components/Icon";
import { TOOL_VISUALS } from "../data/tools";
import styles from "./home.module.css";

export function ToolGrid() {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2>Araçlar</h2>
        <p>PDF'lerin için gereken her şey.</p>
      </div>
      <div className={styles.toolGrid}>
        {TOOLS.map((tool) => {
          const visual = TOOL_VISUALS[tool.id];
          const Icon = Icons[visual.icon];
          return (
            <a key={tool.id} href={`#/tools/${tool.id}`} className={styles.toolCard}>
              <span className={styles.badge} style={{ background: visual.tint }}>
                <Icon size={18} />
                {tool.id === "word-to-pdf" && <em className={styles.tag}>PDF</em>}
              </span>
              <strong>{tool.name}</strong>
              <span>{tool.description}</span>
              <span className={styles.go}>
                <Icons.arrow size={16} />
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
