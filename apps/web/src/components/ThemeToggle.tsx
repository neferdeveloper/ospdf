import { useEffect, useState } from "react";
import styles from "./topbar.module.css";

type Theme = "light" | "dark";

function current(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => setTheme(current()), []);

  function toggle() {
    const next: Theme = current() === "dark" ? "light" : "dark";
    if (next === "dark") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    localStorage.setItem("ospdf-theme", next);
    setTheme(next);
  }

  return (
    <button className={styles.bell} onClick={toggle} aria-label="Toggle color theme">
      {theme === "dark" ? "Açık" : "Koyu"}
    </button>
  );
}
