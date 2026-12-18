/**
 * Cordy You — основная палитра Material You (Material 3 Expressive).
 * Порт из WinChat (wintozo/src/lib/materialYou.ts) с CSS-переменными --you-*.
 * Остальные 14 seed-палитры WinChat удалены по запросу: осталась только
 * основная «Лаванда» (YOU_SEEDS[0]); формы (youShapes) сохранены полностью.
 * Отличия от оригинала: ключи localStorage/события cordy_* вместо winchat_*,
 * applyYouPalette дополнительно выставляет токены School (--bg/--surface/--a1/…).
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

export const YOU_SEEDS: YouSeed[] = [
  {
    id: "lavender",
    name: "Лаванда",
    seed: "#7c4dff",
    primary: "#7c4dff",
    onPrimary: "#ffffff",
    primaryStrong: "#5b2ee0",
    primaryContainer: "#e4d7ff",
    onPrimaryContainer: "#2a0a5e",
    secondary: "#ff7a6b",
    onSecondary: "#4a0f08",
    secondaryContainer: "#ffdad4",
    onSecondaryContainer: "#410002",
    tertiary: "#a8e06a",
    onTertiary: "#1b3400",
    tertiaryContainer: "#d7f5b0",
    onTertiaryContainer: "#1e3700",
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
  // Остальные палитры удалены: в Material You осталась только основная.
];

const SEED_KEY = "cordy_you_seed";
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

export function getYouSeed(id = getYouSeedId()): YouSeed {
  return YOU_SEEDS.find((s) => s.id === id) ?? YOU_SEEDS[0];
}

const SHAPE_KEY = "cordy_you_shape";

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
  window.dispatchEvent(new Event("cordy-you-shape-change"));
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
  const s = getYouSeed(id);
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

  // Дизайн-токены School (index.css: --bg/--surface/--ink/--a1/--a2…):
  // вся существующая разметка перекрашивается в палитру You без правок.
  r.setProperty("--bg", s.surface);
  r.setProperty("--surface", s.surfaceLow);
  r.setProperty("--surface-2", s.surfaceContainer);
  r.setProperty("--ink", s.onSurface);
  r.setProperty("--soft", s.onSurfaceVariant);
  r.setProperty("--line", s.outlineVariant);
  r.setProperty("--line-strong", s.outline);
  r.setProperty("--a1", s.primary);
  r.setProperty("--a2", s.secondary);

  applyYouShape();

  // Тёмная палитра? (по относительной яркости поверхности)
  const hex = s.surface.replace("#", "");
  const rv = parseInt(hex.slice(0, 2), 16);
  const gv = parseInt(hex.slice(2, 4), 16);
  const bv = parseInt(hex.slice(4, 6), 16);
  const lum = (0.2126 * rv + 0.7152 * gv + 0.0722 * bv) / 255;
  const scheme = lum < 0.45 ? "dark" : "light";
  document.documentElement.dataset.youScheme = scheme;
  document.documentElement.style.colorScheme = scheme;

  document.documentElement.dataset.youSeed = s.id;
  window.dispatchEvent(new Event("cordy-you-seed-change"));
  return s;
}
