import { useSyncExternalStore } from "react";

export type Appearance = "dark" | "light" | "system";
export type Backdrop = "orbs" | "aurora" | "grid" | "plain";
export type Shape = "pill" | "soft" | "sharp";

export type ThemeSettings = {
  appearance: Appearance;
  seed: string;
  backdrop: Backdrop;
  shape: Shape;
  glass: number;
  sounds: boolean;
  motion: boolean;
};

export const DEFAULT_THEME: ThemeSettings = {
  appearance: "dark",
  seed: "glass",
  backdrop: "orbs",
  shape: "soft",
  glass: 70,
  sounds: true,
  motion: true,
};

export type Seed = { id: string; name: string; color: string };

/** Палитры из WinChat You + фирменный Glass. */
export const SEEDS: Seed[] = [
  { id: "glass", name: "Glass", color: "#5b6cff" },
  { id: "lavender", name: "Лаванда", color: "#8a5cff" },
  { id: "cosmos", name: "Космос", color: "#9a7bff" },
  { id: "ocean", name: "Океан", color: "#1a9bdc" },
  { id: "laguna", name: "Лагуна", color: "#14b8a6" },
  { id: "forest", name: "Лес", color: "#34b95a" },
  { id: "amber", name: "Янтарь", color: "#f2a900" },
  { id: "sunset", name: "Закат", color: "#ff7a2f" },
  { id: "orange", name: "Оранжевый", color: "#ff8c2a" },
  { id: "red", name: "Красный", color: "#f0475a" },
  { id: "cherry", name: "Вишня", color: "#f0388a" },
  { id: "sakura", name: "Сакура", color: "#e0679a" },
  { id: "indigo", name: "Индиго", color: "#5b5bff" },
  { id: "graphite", name: "Графит", color: "#7aa7f0" },
];

const KEY = "wc_theme";
let current: ThemeSettings = DEFAULT_THEME;
let inited = false;
const listeners = new Set<() => void>();

function read(): ThemeSettings {
  try {
    const raw = window.localStorage.getItem(KEY);
    return { ...DEFAULT_THEME, ...(raw ? (JSON.parse(raw) as Partial<ThemeSettings>) : {}) };
  } catch {
    return DEFAULT_THEME;
  }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
}

const hsl = (h: number, s: number, l: number, a = 1) =>
  `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}% / ${a})`;

export function resolveMode(s: ThemeSettings = current): "dark" | "light" {
  if (s.appearance === "system") {
    return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return s.appearance;
}

export function seedColor(id: string) {
  return (SEEDS.find((s) => s.id === id) ?? SEEDS[0]).color;
}

function apply(s: ThemeSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const mode = resolveMode(s);
  const [h, s0] = hexToHsl(seedColor(s.seed));
  const sat = clamp(s0, 55, 92);
  const dark = mode === "dark";
  const set = (k: string, v: string) => root.style.setProperty(k, v);

  set("--accent", hsl(h, sat, dark ? 68 : 52));
  set("--accent-2", hsl(h + 40, sat, dark ? 70 : 56));
  set("--accent-3", hsl(h - 46, sat, dark ? 64 : 54));
  set("--accent-soft", hsl(h, sat, dark ? 68 : 52, dark ? 0.16 : 0.12));
  set("--accent-soft-2", hsl(h, sat, dark ? 68 : 52, dark ? 0.28 : 0.22));
  set("--accent-glow", hsl(h, sat, dark ? 62 : 55, dark ? 0.55 : 0.4));
  set("--bubble-a", hsl(h, sat, dark ? 56 : 54));
  set("--bubble-b", hsl(h + 30, sat, dark ? 46 : 46));
  set("--orb-1", hsl(h, 92, dark ? 52 : 68));
  set("--orb-2", hsl(h + 52, 90, dark ? 50 : 70));
  set("--orb-3", hsl(h - 54, 86, dark ? 46 : 66));
  set("--orb-4", hsl(h + 170, 80, dark ? 40 : 72));
  set("--blur", `${Math.round(10 + s.glass * 0.34)}px`);

  root.dataset.mode = mode;
  root.dataset.backdrop = s.backdrop;
  root.dataset.shape = s.shape;
  root.dataset.motion = s.motion ? "on" : "off";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#04050a" : "#eef1fa");
}

function emit() {
  listeners.forEach((l) => l());
}

export function initTheme() {
  if (inited || typeof window === "undefined") return;
  inited = true;
  current = read();
  apply(current);
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (current.appearance === "system") {
      apply(current);
      emit();
    }
  });
  emit();
}

export function getTheme() {
  return current;
}

export function setTheme(patch: Partial<ThemeSettings>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode */
  }
  apply(current);
  emit();
}

/** Применить настройки, пришедшие с сервера (синхронизация между устройствами). */
export function adoptTheme(remote: unknown) {
  if (!remote || typeof remote !== "object") return;
  const r = remote as Partial<ThemeSettings>;
  const next: ThemeSettings = { ...current };
  (Object.keys(DEFAULT_THEME) as (keyof ThemeSettings)[]).forEach((k) => {
    if (r[k] !== undefined && typeof r[k] === typeof DEFAULT_THEME[k]) (next as Record<string, unknown>)[k] = r[k];
  });
  setTheme(next);
}

export function useTheme(): ThemeSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => DEFAULT_THEME,
  );
}
