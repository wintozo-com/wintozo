import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Локальный HTTPS для звонков с телефона: getUserMedia работает только
// в безопасном контексте. Сертификат создаётся командой:
// npx mkcert create-ca --key certs/ca.key --cert certs/ca.crt
// npx mkcert create-cert --ca-key certs/ca.key --ca-cert certs/ca.crt \
//   --key certs/dev-key.pem --cert certs/dev-cert.pem \
//   --domains 192.168.31.140 localhost 127.0.0.1
const certPath = path.resolve(__dirname, "certs/dev-cert.pem");
const keyPath = path.resolve(__dirname, "certs/dev-key.pem");
const https =
  fs.existsSync(certPath) && fs.existsSync(keyPath)
    ? { cert: fs.readFileSync(certPath), key: fs.readFileSync(keyPath) }
    : undefined;

// https://vite.dev/config/
export default defineConfig({
  // Бандл НЕ сливаем в один файл: на телефонах мобильный инлайн JS+CSS
  // весит 3.4+ МБ и долго парсится в WebView (показывает белый экран).
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    https,
    allowedHosts: [".e2b.app", "localhost", "192.168.31.140"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
