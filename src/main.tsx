import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Começa a escutar o aviso de instalação do Chrome antes de tudo.
import "./lib/instalacao";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
