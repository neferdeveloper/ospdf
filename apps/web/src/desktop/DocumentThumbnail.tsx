import { useEffect, useState } from "react";
import { Icons } from "../components/Icon";
import type { StoredFile } from "../lib/api";

export function DocumentThumbnail({
  file,
  password,
  onSelect,
}: {
  file: StoredFile;
  password: string;
  onSelect: () => void;
}) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      objectUrl = "";
    if (file.mime !== "application/pdf") return;
    void fetch(`/api/files/${file.id}/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page: 1, zoom: 0.42, password }),
    })
      .then((response) => {
        if (!response.ok) throw new Error("preview");
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file.id, file.mime, password]);
  return (
    <button
      className="document-thumbnail"
      onClick={onSelect}
      title={`${file.name} önizle`}
      aria-label={`${file.name} önizle`}
    >
      {url ? (
        <img src={url} alt={`${file.name}, ilk sayfa`} />
      ) : (
        <span className={`thumbnail-placeholder ${failed ? "" : "loading"}`}>
          <Icons.file size={42} />
          <small>
            {failed
              ? "Önizlemeyi aç"
              : file.mime === "application/pdf"
                ? "Hazırlanıyor…"
                : file.name.split(".").pop()?.toUpperCase()}
          </small>
        </span>
      )}
    </button>
  );
}
