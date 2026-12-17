import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DesktopApp } from "./desktop/App";
import "./styles/tokens.css";
import "./desktop/desktop.css";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/outfit/wght.css";
import "./desktop/studio.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DesktopApp />
  </StrictMode>,
);
