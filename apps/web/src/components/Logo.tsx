import styles from "./logo.module.css";

export function Logo() {
  return (
    <a href="#/" className={styles.logo} aria-label="OSPDF home">
      <img src="/logo.png" alt="" className={styles.mark} />
    </a>
  );
}
