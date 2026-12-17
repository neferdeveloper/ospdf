import { useRef, useState } from "react";
import styles from "./tool.module.css";

export interface Mark {
  kind: "text" | "image" | "rect";
  page: number;
  x: number;
  y: number;
  text?: string;
  image?: string;
  color?: string;
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
}

export function MarkPanel({ mode, marks, setMarks }: {
  mode: "sign" | "edit";
  marks: Mark[];
  setMarks: (marks: Mark[]) => void;
}) {
  const [text, setText] = useState(mode === "sign" ? "Ada Lovelace" : "Note");
  const [page, setPage] = useState(1);
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  function place(kind: Mark["kind"], extra: Partial<Mark>) {
    setMarks([...marks, { kind, page, x: 0.1, y: 0.1, ...extra }]);
  }

  function draw(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = padRef.current;
    if (!canvas || !drawing.current) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1C1B19";
    ctx.lineTo((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
    ctx.stroke();
  }

  return (
    <div className={styles.options}>
      {mode === "sign" && (
        <small className={styles.note}>Bu görsel bir imzadır, yasal geçerliliği olan dijital imza değildir.</small>
      )}
      <label>
        Sayfa
        <input type="number" min={1} value={page} onChange={(event) => setPage(Number(event.target.value))} />
      </label>
      <label>
        {mode === "sign" ? "Adını yaz" : "Metin"}
        <input value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <div className={styles.levels}>
        <button type="button" onClick={() => place("text", { text, color: mode === "sign" ? "#1F3A8A" : "#1C1B19" })}>
          {mode === "sign" ? "Yazılı imza ekle" : "Metin ekle"}
        </button>
        {mode === "edit" && (
          <button type="button" onClick={() => place("rect", { color: "#FDE7E1" })}>Vurgu ekle</button>
        )}
      </div>

      <canvas
        ref={padRef}
        width={440}
        height={120}
        className={styles.pad}
        onPointerDown={(event) => {
          drawing.current = true;
          const ctx = padRef.current?.getContext("2d");
          ctx?.beginPath();
          draw(event);
        }}
        onPointerMove={draw}
        onPointerUp={() => { drawing.current = false; }}
      />
      <div className={styles.levels}>
        <button type="button" onClick={() => padRef.current && place("image", { image: padRef.current.toDataURL("image/png") })}>
          Çizimi kullan
        </button>
        <button type="button" onClick={() => {
          const ctx = padRef.current?.getContext("2d");
          if (ctx && padRef.current) ctx.clearRect(0, 0, padRef.current.width, padRef.current.height);
        }}>Temizle</button>
        <label className={styles.upload}>
          Görsel yükle
          <input type="file" accept="image/png,image/jpeg" hidden onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void readImage(file).then((image) => place("image", { image }));
            event.target.value = "";
          }} />
        </label>
      </div>

      {marks.length > 0 && (
        <ul className={styles.list}>
          {marks.map((mark, index) => (
            <li key={index}>
              <strong>{mark.kind === "text" ? mark.text : mark.kind === "rect" ? "Vurgu" : "Görsel"}</strong>
              <small>sayfa {mark.page}</small>
              <button onClick={() => setMarks(marks.filter((_, item) => item !== index))}>Kaldır</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
