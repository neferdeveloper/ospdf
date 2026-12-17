import { resolve } from "node:path";

export const env = {
  port: Number(process.env.API_PORT ?? 4000),
  origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
  sessionSecret: process.env.SESSION_SECRET ?? "pdfly-dev-secret-change-me",
  storageDir: resolve(process.env.STORAGE_DIR ?? "./storage"),
  cookieSecure: process.env.COOKIE_SECURE === "true",
  soffice: process.env.SOFFICE_PATH ?? "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
  popplerBin: process.env.POPPLER_BIN ?? "",
  gsBin: process.env.GS_BIN ?? "gswin64c",
};
