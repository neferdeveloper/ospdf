import { useEffect, useState } from "react";
import { TOOLS } from "@pdfly/shared";
import { Button } from "../components/Button";
import { Icons } from "../components/Icon";
import { QUICK_ACTIONS, RECENT_TOOLS, TOOL_VISUALS } from "../data/tools";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import styles from "./home.module.css";

function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 60) return minutes < 1 ? "just now" : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} hours ago` : `${Math.round(hours / 24)} days ago`;
}

function nameOf(id: string): string {
  return TOOLS.find((tool) => tool.id === id)?.name ?? id;
}

export function Rail() {
  const { user } = useSession();
  const [recent, setRecent] = useState<{ tool: string; at: string }[] | null>(null);
  useEffect(() => {
    if (user) void api.activity().then((data) => setRecent(data.recent));
    else setRecent(null);
  }, [user]);
  const used = (recent ?? []).map((item) => ({ id: item.tool, when: ago(item.at) }));

  return (
    <>
      <section className={styles.railCard}>
        <h2>
          <Icons.bolt size={16} /> Hızlı işlemler
        </h2>
        {QUICK_ACTIONS.map((id) => {
          const Icon = Icons[TOOL_VISUALS[id].icon];
          return (
            <a key={id} href={`#/tools/${id}`} className={styles.row}>
              <Icon size={16} />
              {nameOf(id)}
              <em>
                <Icons.chevron size={14} />
              </em>
            </a>
          );
        })}
      </section>

      <section className={styles.railCard}>
        <h2>
          <Icons.clock size={16} /> Son kullanılanlar
        </h2>
        {used.length === 0 && <p className={styles.empty}>Henüz bir araç kullanmadın.</p>}
        {used.map((item) => {
          const visual = TOOL_VISUALS[item.id as keyof typeof TOOL_VISUALS];
          if (!visual) return null;
          const Icon = Icons[visual.icon];
          return (
            <a key={item.id} href={`#/tools/${item.id}`} className={styles.row}>
              <span className={styles.badge} style={{ background: visual.tint, width: 26, height: 26 }}>
                <Icon size={14} />
              </span>
              {nameOf(item.id)}
              <em>{item.when}</em>
            </a>
          );
        })}
      </section>

      <section className={`${styles.railCard} ${styles.help}`}>
        <span className={styles.mascot}>
          <Icons.chat size={18} />
        </span>
        <h2>Yardım lazım mı?</h2>
        <p>Soruların için yardım sayfasına bakabilirsin.</p>
        <Button onClick={() => { window.location.hash = "#/help"; }}>
          <Icons.chat size={16} /> Yardım
        </Button>
      </section>
    </>
  );
}
