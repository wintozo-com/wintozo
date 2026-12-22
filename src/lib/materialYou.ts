/**
 * WinChat You — палитры Material You (Material 3 Expressive).
 *
 * В настоящем Material You схема строится из обоев устройства (dynamic color).
 * В вебе обоев нет, поэтому мы даём выбор «seed»-цвета, а из него собираем
 * выразительную схему: насыщенные контейнеры, контрастные акценты (коралл,
 * лайм), крупные формы и тональные поверхности.
 */

import type { CSSProperties } from "react";
import {
  DEFAULT_YOU_SHAPE,
  getYouShapeOption,
  normalizeYouShape,
  type YouShape,
} from "./youShapes";

export { YOU_SHAPES, type YouShape } from "./youShapes";

export interface YouSeed {
  id: string;
  name: string;
  seed: string;
  /** Основной цвет бренда и заливок. */
  primary: string;
  onPrimary: string;
  primaryStrong: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  /** Тёплый контрастный акцент (коралл / малина). */
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  /** Второй контрастный акцент (лайм / мята / голубой). */
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  surface: string;
  surfaceLow: string;
  surfaceContainer: string;
  surfaceHigh: string;
  surfaceHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
}

/** Настройка светлой/тёмной схемы для WinChat You. */
export type YouAppearance = "seed" | "light" | "dark" | "system";

export const YOU_APPEARANCES: {
  id: YouAppearance;
  name: string;
  hint: string;
}[] = [
  { id: "seed", name: "Палитра", hint: "Как задумано в выбранной палитре" },
  { id: "light", name: "Светлая", hint: "Светлая схема из выбранного цвета" },
  { id: "dark", name: "Тёмная", hint: "Тёмная схема из выбранного цвета" },
  { id: "system", name: "Система", hint: "Как в настройках устройства" },
];

export const CUSTOM_SEED_ID = "custom";
export const CUSTOM_SEED_NAME = "Свой цвет";

/* ------------------------------------------------------------------ */
/*  Цветовая математика: HSL-схемы Material You из одного seed-цвета   */
/* ------------------------------------------------------------------ */

interface HSL {
  h: number;
  s: number;
  l: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function normalizeHex(input: string): string | null {
  const raw = (input || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw
      .split("")
      .map((c) => c + c)
      .join("")
      .toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = (normalizeHex(hex) ?? "#6750a4").slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  const d = max - min;
  if (d > 0.0001) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function hexToHsl(hex: string): HSL {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHsl(r, g, b);
}

function hslHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

/** Относительная яркость sRGB (0..1). */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Контрастный текст на заливке. */
function onColor(hex: string, hue: number): string {
  return luminance(hex) > 0.44 ? hslHex(hue, 55, 13) : "#ffffff";
}

function isDarkSeed(s: YouSeed): boolean {
  return luminance(s.surface) < 0.4;
}

/** Собирает полную M3-схему (light/dark) из трёх опорных оттенков. */
function makeScheme(
  id: string,
  name: string,
  seedHex: string,
  pH: HSL,
  sH: HSL,
  tH: HSL,
  dark: boolean,
): YouSeed {
  const pS = pH.s < 8 ? pH.s : clamp(pH.s, 44, 92);
  const sS = sH.s < 8 ? sH.s : clamp(sH.s, 48, 88);
  const tS = tH.s < 8 ? tH.s : clamp(tH.s, 40, 80);

  if (dark) {
    const primary = hslHex(pH.h, pS, 78);
    const secondary = hslHex(sH.h, sS, 74);
    const tertiary = hslHex(tH.h, tS, 72);
    return {
      id,
      name,
      seed: seedHex,
      primary,
      onPrimary: hslHex(pH.h, pS, 14),
      primaryStrong: hslHex(pH.h, pS, 64),
      primaryContainer: hslHex(pH.h, clamp(pS * 0.55, 24, 52), 28),
      onPrimaryContainer: hslHex(pH.h, clamp(pS, 55, 85), 90),
      secondary,
      onSecondary: hslHex(sH.h, sS, 15),
      secondaryContainer: hslHex(sH.h, clamp(sS * 0.5, 22, 46), 28),
      onSecondaryContainer: hslHex(sH.h, clamp(sS, 55, 85), 90),
      tertiary,
      onTertiary: hslHex(tH.h, tS, 14),
      tertiaryContainer: hslHex(tH.h, clamp(tS * 0.5, 22, 46), 26),
      onTertiaryContainer: hslHex(tH.h, clamp(tS, 55, 82), 88),
      surface: hslHex(pH.h, clamp(pS * 0.28, 8, 26), 8),
      surfaceLow: hslHex(pH.h, clamp(pS * 0.3, 8, 26), 10.5),
      surfaceContainer: hslHex(pH.h, clamp(pS * 0.3, 8, 26), 12.5),
      surfaceHigh: hslHex(pH.h, clamp(pS * 0.3, 8, 28), 15.5),
      surfaceHighest: hslHex(pH.h, clamp(pS * 0.32, 8, 30), 19.5),
      onSurface: hslHex(pH.h, clamp(pS * 0.3, 8, 24), 94),
      onSurfaceVariant: hslHex(pH.h, clamp(pS * 0.22, 6, 18), 78),
      outline: hslHex(pH.h, 10, 58),
      outlineVariant: hslHex(pH.h, clamp(pS * 0.25, 8, 22), 30),
    };
  }

  const primary = hslHex(pH.h, pS, 44);
  const secondary = hslHex(sH.h, sS, 46);
  const tertiary = hslHex(tH.h, tS, 40);
  return {
    id,
    name,
    seed: seedHex,
    primary,
    onPrimary: onColor(primary, pH.h),
    primaryStrong: hslHex(pH.h, pS, 32),
    primaryContainer: hslHex(pH.h, clamp(pS * 0.78, 45, 82), 90),
    onPrimaryContainer: hslHex(pH.h, clamp(pS, 50, 86), 18),
    secondary,
    onSecondary: onColor(secondary, sH.h),
    secondaryContainer: hslHex(sH.h, clamp(sS * 0.86, 50, 88), 90),
    onSecondaryContainer: hslHex(sH.h, clamp(sS, 50, 82), 20),
    tertiary,
    onTertiary: onColor(tertiary, tH.h),
    tertiaryContainer: hslHex(tH.h, clamp(tS * 0.8, 40, 78), 88),
    onTertiaryContainer: hslHex(tH.h, clamp(tS, 45, 78), 18),
    surface: hslHex(pH.h, clamp(pS * 0.32, 10, 34), 96),
    surfaceLow: hslHex(pH.h, clamp(pS * 0.3, 10, 32), 98.5),
    surfaceContainer: hslHex(pH.h, clamp(pS * 0.34, 10, 36), 93.5),
    surfaceHigh: hslHex(pH.h, clamp(pS * 0.36, 10, 38), 90.5),
    surfaceHighest: hslHex(pH.h, clamp(pS * 0.38, 10, 40), 87),
    onSurface: hslHex(pH.h, clamp(pS * 0.35, 8, 30), 12),
    onSurfaceVariant: hslHex(pH.h, clamp(pS * 0.22, 6, 20), 38),
    outline: hslHex(pH.h, 12, 52),
    outlineVariant: hslHex(pH.h, clamp(pS * 0.34, 12, 28), 80),
  };
}

/** Строит светлую палитру из произвольного цвета («Свой цвет»). */
export function buildSeedFromColor(
  hex: string,
  id = CUSTOM_SEED_ID,
  name = CUSTOM_SEED_NAME,
): YouSeed {
  const base = normalizeHex(hex) ?? "#e0567a";
  const pH = hexToHsl(base);
  const sH: HSL = { h: (pH.h + 48) % 360, s: pH.s, l: pH.l };
  const tH: HSL = { h: (pH.h + 152) % 360, s: pH.s, l: pH.l };
  return makeScheme(id, name, base, pH, sH, tH, false);
}

/** Перекрашивает палитру в нужную схему (light/dark), сохраняя характер seed. */
export function deriveScheme(seed: YouSeed, target: "light" | "dark"): YouSeed {
  if ((target === "dark") === isDarkSeed(seed)) return seed;
  const pH = hexToHsl(seed.primary);
  const sH = hexToHsl(seed.secondary);
  const tH = hexToHsl(seed.tertiary);
  return makeScheme(seed.id, seed.name, seed.seed, pH, sH, tH, target === "dark");
}

export const YOU_SEEDS: YouSeed[] = [
  {
    id: "lavender",
    name: "Лаванда",
    seed: "#7c4dff",
    primary: "#6e56ff",
    onPrimary: "#ffffff",
    primaryStrong: "#4a2ce6",
    primaryContainer: "#e3dcff",
    onPrimaryContainer: "#1a0a66",
    secondary: "#ff6fa5",
    onSecondary: "#4b0028",
    secondaryContainer: "#ffd9e6",
    onSecondaryContainer: "#3f0022",
    tertiary: "#00b8a9",
    onTertiary: "#00211d",
    tertiaryContainer: "#9ff3e8",
    onTertiaryContainer: "#00201c",
    surface: "#efe5ff",
    surfaceLow: "#f7f0ff",
    surfaceContainer: "#ebe0ff",
    surfaceHigh: "#e3d5ff",
    surfaceHighest: "#dbc9ff",
    onSurface: "#1d1233",
    onSurfaceVariant: "#54406f",
    outline: "#8873a3",
    outlineVariant: "#d6c4ec",
  },
  {
    id: "ocean",
    name: "Океан",
    seed: "#0077b6",
    primary: "#0069c0",
    onPrimary: "#ffffff",
    primaryStrong: "#004a8f",
    primaryContainer: "#cfe6ff",
    onPrimaryContainer: "#001d36",
    secondary: "#ff8f5a",
    onSecondary: "#4a1b00",
    secondaryContainer: "#ffdbcb",
    onSecondaryContainer: "#341000",
    tertiary: "#21c9b4",
    onTertiary: "#00332b",
    tertiaryContainer: "#a8f2e6",
    onTertiaryContainer: "#00201a",
    surface: "#e7f3ff",
    surfaceLow: "#f4faff",
    surfaceContainer: "#d7ecfd",
    surfaceHigh: "#c8e3f7",
    surfaceHighest: "#b8d9f1",
    onSurface: "#071d2c",
    onSurfaceVariant: "#3c5567",
    outline: "#698398",
    outlineVariant: "#bdd3e2",
  },
  {
    id: "laguna",
    name: "Лагуна",
    seed: "#00897b",
    primary: "#00978a",
    onPrimary: "#ffffff",
    primaryStrong: "#00655c",
    primaryContainer: "#a7f3e9",
    onPrimaryContainer: "#00201b",
    secondary: "#ff7a5c",
    onSecondary: "#4a1500",
    secondaryContainer: "#ffd9cf",
    onSecondaryContainer: "#341000",
    tertiary: "#5b6adb",
    onTertiary: "#ffffff",
    tertiaryContainer: "#dfe2ff",
    onTertiaryContainer: "#12175e",
    surface: "#e6f5f1",
    surfaceLow: "#f2fbf8",
    surfaceContainer: "#d7eeea",
    surfaceHigh: "#c8e7e1",
    surfaceHighest: "#b8ded7",
    onSurface: "#0a201c",
    onSurfaceVariant: "#3d5a54",
    outline: "#6b8a82",
    outlineVariant: "#bfdcd4",
  },
  {
    id: "forest",
    name: "Лес",
    seed: "#2e7d32",
    primary: "#2f9d4f",
    onPrimary: "#ffffff",
    primaryStrong: "#1b6b31",
    primaryContainer: "#c9f2d3",
    onPrimaryContainer: "#00220a",
    secondary: "#ff6f91",
    onSecondary: "#4b0025",
    secondaryContainer: "#ffd9e3",
    onSecondaryContainer: "#3f001f",
    tertiary: "#6fd3c5",
    onTertiary: "#002b26",
    tertiaryContainer: "#b4f0e6",
    onTertiaryContainer: "#00201c",
    surface: "#e7f6e4",
    surfaceLow: "#f3fbf1",
    surfaceContainer: "#ddf1d9",
    surfaceHigh: "#d2ebcd",
    surfaceHighest: "#c6e4c1",
    onSurface: "#101f10",
    onSurfaceVariant: "#3f5240",
    outline: "#6e826f",
    outlineVariant: "#c0d4bf",
  },
  {
    id: "sunset",
    name: "Закат",
    seed: "#e65100",
    primary: "#e65100",
    onPrimary: "#ffffff",
    primaryStrong: "#b23c00",
    primaryContainer: "#ffdcc4",
    onPrimaryContainer: "#3a1100",
    secondary: "#ff5d8f",
    onSecondary: "#4d0023",
    secondaryContainer: "#ffd9e3",
    onSecondaryContainer: "#3e001c",
    tertiary: "#9ccc65",
    onTertiary: "#1c3400",
    tertiaryContainer: "#d4f5a8",
    onTertiaryContainer: "#142600",
    surface: "#fff0e4",
    surfaceLow: "#fff8f1",
    surfaceContainer: "#ffe8d6",
    surfaceHigh: "#ffdfc7",
    surfaceHighest: "#ffd5b8",
    onSurface: "#2a1200",
    onSurfaceVariant: "#6b4a2e",
    outline: "#96724f",
    outlineVariant: "#e6c8ac",
  },
  {
    id: "cherry",
    name: "Вишня",
    seed: "#d81b60",
    onPrimary: "#ffffff",
    primaryStrong: "#a70046",
    primary: "#d81b60",
    primaryContainer: "#ffd9e2",
    onPrimaryContainer: "#3e001d",
    secondary: "#ff9e6d",
    onSecondary: "#4a1c00",
    secondaryContainer: "#ffe0cc",
    onSecondaryContainer: "#3a1400",
    tertiary: "#9ad6ff",
    onTertiary: "#002f47",
    tertiaryContainer: "#cbe8ff",
    onTertiaryContainer: "#001e30",
    surface: "#ffe8ef",
    surfaceLow: "#fff5f8",
    surfaceContainer: "#ffdfe9",
    surfaceHigh: "#ffd3e1",
    surfaceHighest: "#ffc7d8",
    onSurface: "#2a0a14",
    onSurfaceVariant: "#6b3b4a",
    outline: "#9a6a78",
    outlineVariant: "#e6bcc8",
  },
  {
    id: "indigo",
    name: "Индиго",
    seed: "#5b5bff",
    primary: "#5b5bff",
    onPrimary: "#ffffff",
    primaryStrong: "#3b3bdb",
    primaryContainer: "#dfe0ff",
    onPrimaryContainer: "#0c0a6b",
    secondary: "#ff7a6b",
    onSecondary: "#4a0f08",
    secondaryContainer: "#ffdad4",
    onSecondaryContainer: "#410002",
    tertiary: "#8ce99a",
    onTertiary: "#00340c",
    tertiaryContainer: "#c9f7cf",
    onTertiaryContainer: "#002106",
    surface: "#e8e8ff",
    surfaceLow: "#f3f3ff",
    surfaceContainer: "#dfdfFA",
    surfaceHigh: "#d3d4f6",
    surfaceHighest: "#c6c8f0",
    onSurface: "#13132b",
    onSurfaceVariant: "#46465f",
    outline: "#74748e",
    outlineVariant: "#c7c7e0",
  },
  {
    id: "red",
    name: "Красный",
    seed: "#cf2e3c",
    primary: "#cf2e3c",
    onPrimary: "#ffffff",
    primaryStrong: "#a32431",
    primaryContainer: "#ffdfe1",
    onPrimaryContainer: "#4e0b12",
    secondary: "#ff7a5c",
    onSecondary: "#430b03",
    secondaryContainer: "#ffd8cd",
    onSecondaryContainer: "#3c0903",
    tertiary: "#b18cff",
    onTertiary: "#2a1045",
    tertiaryContainer: "#e0d2ff",
    onTertiaryContainer: "#241040",
    surface: "#fff1ef",
    surfaceLow: "#fdf6f5",
    surfaceContainer: "#ffe9e6",
    surfaceHigh: "#ffe2db",
    surfaceHighest: "#ffd8cf",
    onSurface: "#2b0d0a",
    onSurfaceVariant: "#6b3c35",
    outline: "#9a5f58",
    outlineVariant: "#e8c9c3",
  },
  {
    id: "orange",
    name: "Оранжевый",
    seed: "#ee7b1d",
    primary: "#ee7b1d",
    onPrimary: "#ffffff",
    primaryStrong: "#c96612",
    primaryContainer: "#ffe0bd",
    onPrimaryContainer: "#3a1800",
    secondary: "#ff5c52",
    onSecondary: "#4a0d08",
    secondaryContainer: "#ffd7cf",
    onSecondaryContainer: "#3a0a06",
    tertiary: "#8ce99a",
    onTertiary: "#00340c",
    tertiaryContainer: "#c9f7cf",
    onTertiaryContainer: "#002106",
    surface: "#fff3e8",
    surfaceLow: "#fdf8f2",
    surfaceContainer: "#fbe8d8",
    surfaceHigh: "#f8dec6",
    surfaceHighest: "#f4d5b8",
    onSurface: "#301a0c",
    onSurfaceVariant: "#6b4a2e",
    outline: "#8f6a45",
    outlineVariant: "#e6c8a8",
  },
  {
    id: "beige",
    name: "Бежевый",
    seed: "#7c4a20",
    primary: "#7c4a20",
    onPrimary: "#fff6ea",
    primaryStrong: "#5f360f",
    primaryContainer: "#ecd9c0",
    onPrimaryContainer: "#3a2412",
    secondary: "#c26a35",
    onSecondary: "#fff3ea",
    secondaryContainer: "#f5d9c6",
    onSecondaryContainer: "#40200c",
    tertiary: "#8a9a4e",
    onTertiary: "#2c3813",
    tertiaryContainer: "#e2e8c6",
    onTertiaryContainer: "#333d12",
    surface: "#f2e9dc",
    surfaceLow: "#f8f2e9",
    surfaceContainer: "#eee2d2",
    surfaceHigh: "#e7d8c4",
    surfaceHighest: "#e0cfb6",
    onSurface: "#2b2118",
    onSurfaceVariant: "#6b5a48",
    outline: "#96795a",
    outlineVariant: "#d9c8b2",
  },
  {
    id: "amber",
    name: "Янтарь",
    seed: "#c98a00",
    primary: "#8a5a00",
    onPrimary: "#ffffff",
    primaryStrong: "#6b4400",
    primaryContainer: "#ffdfa8",
    onPrimaryContainer: "#2b1b00",
    secondary: "#b0305c",
    onSecondary: "#ffffff",
    secondaryContainer: "#ffd9e2",
    onSecondaryContainer: "#3c0021",
    tertiary: "#1565c0",
    onTertiary: "#ffffff",
    tertiaryContainer: "#d6e3ff",
    onTertiaryContainer: "#001a41",
    surface: "#fff5e1",
    surfaceLow: "#fffbf3",
    surfaceContainer: "#fbe9ca",
    surfaceHigh: "#f5ddb2",
    surfaceHighest: "#eed2a0",
    onSurface: "#2b1c00",
    onSurfaceVariant: "#6b5636",
    outline: "#947f58",
    outlineVariant: "#e3d0aa",
  },
  {
    id: "sakura",
    name: "Сакура",
    seed: "#b03a63",
    primary: "#a8385f",
    onPrimary: "#ffffff",
    primaryStrong: "#85284a",
    primaryContainer: "#ffd9e3",
    onPrimaryContainer: "#3c0021",
    secondary: "#6d5bd0",
    onSecondary: "#ffffff",
    secondaryContainer: "#e5deff",
    onSecondaryContainer: "#21005d",
    tertiary: "#0f766e",
    onTertiary: "#ffffff",
    tertiaryContainer: "#b9ede6",
    onTertiaryContainer: "#00201c",
    surface: "#fdeef5",
    surfaceLow: "#fff8fb",
    surfaceContainer: "#fbe0ea",
    surfaceHigh: "#f6d3e1",
    surfaceHighest: "#f0c6d8",
    onSurface: "#2c0d18",
    onSurfaceVariant: "#66414f",
    outline: "#9a6f7e",
    outlineVariant: "#e6c2d0",
  },
  {
    id: "dark",
    name: "Тёмный",
    seed: "#8b7cf6",
    primary: "#a78bfa",
    onPrimary: "#1b0f33",
    primaryStrong: "#7c5cf0",
    primaryContainer: "#3b2a5e",
    onPrimaryContainer: "#e9defc",
    secondary: "#ff8a75",
    onSecondary: "#3a0d05",
    secondaryContainer: "#4a2350",
    onSecondaryContainer: "#ffd9d2",
    tertiary: "#8ce99a",
    onTertiary: "#0d2c0f",
    tertiaryContainer: "#1f4026",
    onTertiaryContainer: "#c9f7cf",
    surface: "#1b1425",
    surfaceLow: "#211832",
    surfaceContainer: "#271c38",
    surfaceHigh: "#2d2140",
    surfaceHighest: "#332746",
    onSurface: "#f3edfb",
    onSurfaceVariant: "#c9bfe0",
    outline: "#7f70a3",
    outlineVariant: "#473a63",
  },
  {
    id: "cosmos",
    name: "Космос",
    seed: "#8f79ff",
    primary: "#b7a6ff",
    onPrimary: "#21105c",
    primaryStrong: "#8f79ff",
    primaryContainer: "#3b2a70",
    onPrimaryContainer: "#e7deff",
    secondary: "#ff8fb1",
    onSecondary: "#4a0024",
    secondaryContainer: "#52233b",
    onSecondaryContainer: "#ffd9e4",
    tertiary: "#6fe3d6",
    onTertiary: "#003730",
    tertiaryContainer: "#124f47",
    onTertiaryContainer: "#b8f5ec",
    surface: "#100e1c",
    surfaceLow: "#171327",
    surfaceContainer: "#1d1833",
    surfaceHigh: "#241d3d",
    surfaceHighest: "#2b2347",
    onSurface: "#ece8ff",
    onSurfaceVariant: "#c3bce0",
    outline: "#7a7296",
    outlineVariant: "#453f63",
  },
  {
    id: "graphite",
    name: "Графит",
    seed: "#7aa7f0",
    primary: "#9ec3ff",
    onPrimary: "#002f5f",
    primaryStrong: "#7aa7f0",
    primaryContainer: "#1f3a5c",
    onPrimaryContainer: "#d6e5ff",
    secondary: "#ffb59c",
    onSecondary: "#4a1500",
    secondaryContainer: "#4d261b",
    onSecondaryContainer: "#ffdbcf",
    tertiary: "#9ed6b0",
    onTertiary: "#00391f",
    tertiaryContainer: "#1b4a31",
    onTertiaryContainer: "#baf3cd",
    surface: "#121417",
    surfaceLow: "#191c20",
    surfaceContainer: "#1f2327",
    surfaceHigh: "#262b30",
    surfaceHighest: "#2d3339",
    onSurface: "#e8eaee",
    onSurfaceVariant: "#bcc3cc",
    outline: "#77808a",
    outlineVariant: "#404750",
  },
];

const SEED_KEY = "winchat_you_seed";
const APPEARANCE_KEY = "winchat_you_appearance";
const CUSTOM_COLOR_KEY = "winchat_you_custom_color";
const DEFAULT_CUSTOM_COLOR = "#e0567a";
const DEFAULT_SEED = YOU_SEEDS[0].id;

export function getYouSeedId(): string {
  try {
    return localStorage.getItem(SEED_KEY) || DEFAULT_SEED;
  } catch {
    return DEFAULT_SEED;
  }
}

export function saveYouSeedId(id: string): void {
  try {
    localStorage.setItem(SEED_KEY, id);
  } catch {
    /* no-op */
  }
}

export function getYouAppearance(): YouAppearance {
  try {
    const v = localStorage.getItem(APPEARANCE_KEY);
    if (v === "seed" || v === "light" || v === "dark" || v === "system") return v;
  } catch {
    /* no-op */
  }
  return "seed";
}

export function saveYouAppearance(appearance: YouAppearance): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, appearance);
  } catch {
    /* no-op */
  }
}

export function getCustomColor(): string {
  try {
    return normalizeHex(localStorage.getItem(CUSTOM_COLOR_KEY) || "") ?? DEFAULT_CUSTOM_COLOR;
  } catch {
    return DEFAULT_CUSTOM_COLOR;
  }
}

export function saveCustomColor(hex: string): void {
  const norm = normalizeHex(hex);
  if (!norm) return;
  try {
    localStorage.setItem(CUSTOM_COLOR_KEY, norm);
  } catch {
    /* no-op */
  }
}

export function getYouSeed(id = getYouSeedId()): YouSeed {
  if (id === CUSTOM_SEED_ID) return buildSeedFromColor(getCustomColor());
  return YOU_SEEDS.find((s) => s.id === id) ?? YOU_SEEDS[0];
}

function prefersDark(): boolean {
  try {
    return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

/** Какая схема реально применится при текущей настройке внешнего вида. */
export function resolveYouScheme(appearance: YouAppearance = getYouAppearance()): "light" | "dark" {
  if (appearance === "system") return prefersDark() ? "dark" : "light";
  if (appearance === "light" || appearance === "dark") return appearance;
  return isDarkSeed(getYouSeed()) ? "dark" : "light";
}

/** Палитра с учётом принудительной светлой/тёмной схемы. */
export function resolveYouSeed(
  seed: YouSeed = getYouSeed(),
  appearance: YouAppearance = getYouAppearance(),
): YouSeed {
  if (appearance === "system") return deriveScheme(seed, prefersDark() ? "dark" : "light");
  if (appearance === "light" || appearance === "dark") return deriveScheme(seed, appearance);
  return seed;
}

let systemSchemeBound = false;
function bindSystemSchemeListener(): void {
  if (systemSchemeBound || typeof window === "undefined" || !window.matchMedia) return;
  systemSchemeBound = true;
  try {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener?.("change", () => {
      if (
        getYouAppearance() === "system" &&
        document.documentElement.classList.contains("theme-you")
      ) {
        applyYouPalette(getYouSeedId());
      }
    });
  } catch {
    /* no-op */
  }
}

const SHAPE_KEY = "winchat_you_shape";

export function getYouShape(): YouShape {
  try {
    return normalizeYouShape(localStorage.getItem(SHAPE_KEY));
  } catch {
    return DEFAULT_YOU_SHAPE;
  }
}

export function saveYouShape(id: YouShape): void {
  try {
    localStorage.setItem(SHAPE_KEY, id);
  } catch {
    /* no-op */
  }
}

export function applyYouShape(id = getYouShape()): YouShape {
  const s = getYouShapeOption(id);
  const r = document.documentElement.style;
  r.setProperty("--you-r", s.r);
  r.setProperty("--you-r-sm", s.rSm);
  r.setProperty("--you-r-lg", s.rLg);
  // Силуэт из бут-анимации: кнопки You обрезаются этим clip-path.
  r.setProperty("--you-shape-clip", s.clip);
  document.documentElement.dataset.youShape = s.id;
  window.dispatchEvent(new Event("winchat-you-shape-change"));
  return s.id;
}

/**
 * CSS-переменные Material You (префикс --yb-) для бут-анимации, собранные
 * из выбранного сида You. Fallback, если переменной нет, — базовая M3-палитра.
 * Стартовая заставка (BootAnimation_you) использует их, чтобы она точно
 * следовала цвету активной темы (например, «Лаванда» → голубая лаванда).
 */
export function youPaletteVars(seed: YouSeed = getYouSeed()): CSSProperties {
  const v = {
    "--yb-primary": seed.primary,
    "--yb-on-primary": seed.onPrimary,
    "--yb-primary-strong": seed.primaryStrong,
    "--yb-primary-container": seed.primaryContainer,
    "--yb-on-primary-container": seed.onPrimaryContainer,
    "--yb-secondary": seed.secondary,
    "--yb-on-secondary": seed.onSecondary,
    "--yb-secondary-container": seed.secondaryContainer,
    "--yb-on-secondary-container": seed.onSecondaryContainer,
    "--yb-tertiary": seed.tertiary,
    "--yb-on-tertiary": seed.onTertiary,
    "--yb-tertiary-container": seed.tertiaryContainer,
    "--yb-on-tertiary-container": seed.onTertiaryContainer,
    "--yb-surface": seed.surface,
    "--yb-surface-low": seed.surfaceLow,
    "--yb-surface-container": seed.surfaceContainer,
    "--yb-surface-high": seed.surfaceHigh,
    "--yb-surface-highest": seed.surfaceHighest,
    "--yb-on-surface": seed.onSurface,
    "--yb-on-surface-variant": seed.onSurfaceVariant,
    "--yb-outline": seed.outline,
    "--yb-outline-variant": seed.outlineVariant,
  };
  return v as CSSProperties;
}

/** Применить выразительную схему Material You к CSS-переменным документа. */
export function applyYouPalette(id = getYouSeedId()): YouSeed {
  const native = getYouSeed(id);
  const appearance = getYouAppearance();
  const s = resolveYouSeed(native, appearance);
  const r = document.documentElement.style;

  r.setProperty("--you-primary", s.primary);
  r.setProperty("--you-on-primary", s.onPrimary);
  r.setProperty("--you-primary-strong", s.primaryStrong);
  r.setProperty("--you-primary-container", s.primaryContainer);
  r.setProperty("--you-on-primary-container", s.onPrimaryContainer);
  r.setProperty("--you-secondary", s.secondary);
  r.setProperty("--you-on-secondary", s.onSecondary);
  r.setProperty("--you-secondary-container", s.secondaryContainer);
  r.setProperty("--you-on-secondary-container", s.onSecondaryContainer);
  r.setProperty("--you-tertiary", s.tertiary);
  r.setProperty("--you-on-tertiary", s.onTertiary);
  r.setProperty("--you-tertiary-container", s.tertiaryContainer);
  r.setProperty("--you-on-tertiary-container", s.onTertiaryContainer);
  r.setProperty("--you-surface", s.surface);
  r.setProperty("--you-surface-low", s.surfaceLow);
  r.setProperty("--you-surface-container", s.surfaceContainer);
  r.setProperty("--you-surface-high", s.surfaceHigh);
  r.setProperty("--you-surface-highest", s.surfaceHighest);
  r.setProperty("--you-on-surface", s.onSurface);
  r.setProperty("--you-on-surface-variant", s.onSurfaceVariant);
  r.setProperty("--you-outline", s.outline);
  r.setProperty("--you-outline-variant", s.outlineVariant);

  // Общие акценты WinChat тоже подстраиваются под «обои».
  r.setProperty("--color-accent", s.primary);
  r.setProperty("--color-accent-soft", s.primaryContainer);
  r.setProperty("--color-paper", s.surface);
  r.setProperty("--color-ink", s.onSurface);
  r.setProperty("--color-ink-soft", s.onSurfaceVariant);

  applyYouShape();

  // Схема (светлая/тёмная) — с учётом настройки «Светлая/Тёмная/Система».
  const scheme = isDarkSeed(s) ? "dark" : "light";
  document.documentElement.dataset.youScheme = scheme;
  document.documentElement.dataset.youAppearance = appearance;
  document.documentElement.style.colorScheme = scheme;

  document.documentElement.dataset.youSeed = native.id;
  bindSystemSchemeListener();
  window.dispatchEvent(new Event("winchat-you-seed-change"));
  return s;
}
