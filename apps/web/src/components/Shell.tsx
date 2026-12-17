import type { ReactNode } from "react";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
import styles from "../styles/shell.module.css";

export function Shell({ main, rail }: { main: ReactNode; rail: ReactNode }) {
  return (
    <div className={styles.frame}>
      <TopBar />
      <Sidebar />
      <main className={styles.main}>{main}</main>
      <aside className={styles.rail}>{rail}</aside>
    </div>
  );
}
