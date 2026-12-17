import styles from "./files.module.css";

const ITEMS = [
  ["Dosyalarım nerede?", "Bu bilgisayarda, apps/api/storage klasörünün içinde. Hiçbir yere yüklenmez."],
  ["Dosyalar ne kadar tutulur?", "Ücretsiz planda iki saat, Pro planda yedi gün. Süresi dolan dosyalar kendiliğinden silinir."],
  ["PDF'den Word neden düz görünüyor?", "Yalnızca metin aktarılır. Yerleşim, tablolar ve görseller korunmaz. Taranmış sayfalar için OCR gerekir."],
  ["İmza yasal olarak geçerli mi?", "Hayır. Sayfaya yerleştirilen görsel bir imzadır, nitelikli dijital imza değildir."],
];

export function HelpPage() {
  return (
    <div>
      <h1 className={styles.title}>Yardım</h1>
      {ITEMS.map(([title, body]) => (
        <section key={title} className={styles.plan} style={{ marginBottom: 12 }}>
          <h2>{title}</h2>
          <p className={styles.note}>{body}</p>
        </section>
      ))}
    </div>
  );
}
