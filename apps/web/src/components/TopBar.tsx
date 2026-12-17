import { Logo } from "./Logo";
import { Icons } from "./Icon";
import { ThemeToggle } from "./ThemeToggle";
import { useHash } from "../lib/router";
import styles from "./topbar.module.css";

const NAV = [
  { label: "Ana sayfa", href: "#/" },
  { label: "Dosyalar", href: "#/files" },
  { label: "Yardım", href: "#/help" },
];

export function TopBar() {
  const hash = useHash();
  const current = hash.startsWith("/tools") || hash === "/" ? "Ana sayfa" : hash === "/files" ? "Dosyalar" : hash === "/help" ? "Yardım" : "";

  return (
    <header className={styles.bar}>
      <Logo />
      <nav className={styles.nav} aria-label="Primary">
        {NAV.map((item) => (
          <a key={item.label} href={item.href} className={item.label === current ? styles.active : undefined} aria-current={item.label === current ? "page" : undefined}>
            {item.label}
          </a>
        ))}
      </nav>
      <form className={styles.search} role="search" onSubmit={(event) => event.preventDefault()}>
        <Icons.search size={16} />
        <input type="search" placeholder="Dosya veya araç ara..." aria-label="Ara" />
      </form>
      <div className={styles.account}>
        <ThemeToggle />
      </div>
    </header>
  );
}
