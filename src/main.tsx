import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./components/liquid-glass.css";
import "./index-you-extra.css";
import App from "./App";
import { initCustomFont } from "./lib/customFont";

/* Возвращаем пользовательский шрифт до первого рендера интерфейса. */
void initCustomFont();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
