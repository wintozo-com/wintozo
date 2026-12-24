import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const bin = (name) => {
  const local = resolve(root, "node_modules", ".bin", name);
  return existsSync(local) || existsSync(local + ".cmd") ? local : name;
};

const procs = [];
let stopping = false;

function start(name, cmd, args) {
  const child = spawn(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  child.on("exit", (code) => {
    if (!stopping) {
      console.error(`[dev] ${name} завершился (${code})`);
      stop(code ?? 1);
    }
  });
  procs.push(child);
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const p of procs) {
    if (!p.killed && p.pid) {
      if (process.platform === "win32") spawn("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
      else p.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

start("server", bin("tsx"), ["watch", "server/index.ts"]);
start("vite", bin("vite"), ["--host"]);
