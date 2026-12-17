import { Icons } from "../components/Icon";
import styles from "./home.module.css";

export function StatusBanners() {
  return (
    <div className={styles.banners}>
      <div className={`${styles.banner} ${styles.ok}`}>
        <Icons.check size={20} />
        <div>
          <strong>PDF merged successfully.</strong>
          <p>Your file has been saved to cloud storage.</p>
        </div>
        <button type="button">View file</button>
      </div>
      <div className={`${styles.banner} ${styles.busy}`}>
        <Icons.spinner size={20} />
        <div>
          <strong>Processing your file...</strong>
          <p>This may take a few seconds. You can safely leave this page.</p>
        </div>
      </div>
    </div>
  );
}
