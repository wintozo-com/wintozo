/**
 * Cordy Themes — Liquid Glass и Material You в School.
 *
 * Полный порт системы тем из WinChat (wintozo/src/lib/themes.ts):
 *  • Liquid Glass («WinChat Glass») — прозрачные стеклянные панели,
 *    кинематографичная аврора, линзовые кромки (CSS-слой .theme-glass);
 *  • Material You («WinChat You») — тональная палитра из seed-цвета,
 *    живой фон-блоб и выразительные формы (CSS-слой .theme-you,
 *    палитры — lib/materialYou.ts, формы — lib/youShapes.ts).
 *
 * Отличие от WinChat: тема выбирается настройкой settings.visual
 * ("classic" | "glass" | "you") из AppContext, а не отдельным ключом.
 * В режиме "classic" работают прежние настройки School:
 * theme (auto/light/dark) + accent (data-accent).
 */

import {
  applyYouPalette,
  applyYouShape,
  getYouSeed,
  saveYouSeedId,
  saveYouShape,
  type YouSeed,
  type YouShape,
} from "./materialYou";

/** id темы Liquid Glass — отдельный режим Cordy Glass. */
export const GLASS_THEME_ID = "glass";

/** id темы Material You — она включает отдельный режим Cordy You. */
export const YOU_THEME_ID = "material-you";

/** id классического режима School (auto/light/dark + accent). */
export const CLASSIC_THEME_ID = "classic";

export type VisualTheme = "classic" | "glass" | "you";

export interface SchoolTheme {
  id: string;
  name: string;
  description: string;
  accent: string;
  accentSoft: string;
  chatBg: string;
  gradientFrom: string;
  gradientTo: string;
  ownerMsg: string;
  otherMsg: string;
  otherMsgBorder: string;
}

/**
 * Liquid Glass — палитра-превью. chatBg/ownerMsg — градиенты:
 * карточка темы в настройках показывает живую аврору, а не плоский фон.
 */
export const GLASS_THEME: SchoolTheme = {
  id: GLASS_THEME_ID,
  name: "Liquid Glass",
  description:
    "Живое жидкое стекло: аврора, плавающие сферы света, глубокий блюр, блики и линзовые кромки",
  accent: "#3f6df6",
  accentSoft: "rgba(255,255,255,0.65)",
  chatBg:
    "radial-gradient(circle at 12% -6%, #7aa2ff 0%, transparent 55%)," +
    "radial-gradient(circle at 92% 0%, #c4a8ff 0%, transparent 55%)," +
    "radial-gradient(circle at 85% 105%, #6ee7c8 0%, transparent 55%)," +
    "linear-gradient(160deg, #eef5ff, #d9e8fe 45%, #efe9ff)",
  gradientFrom: "#5b8cff",
  gradientTo: "#a78bfa",
  ownerMsg: "linear-gradient(135deg, #5b8cff, #3f6df6 45%, #7c5cff)",
  otherMsg: "rgba(255,255,255,0.66)",
  otherMsgBorder: "rgba(255,255,255,0.9)",
};

/** Material You — базовая палитра (Lavender); живой цвет даёт seed из materialYou. */
export const YOU_THEME: SchoolTheme = {
  id: YOU_THEME_ID,
  name: "Material You",
  description:
    "Выразительная палитра Cordy You: насыщенные тона, блобы и крупные формы",
  accent: "#7c4dff",
  accentSoft: "#e4d7ff",
  chatBg: "#efe5ff",
  gradientFrom: "#7c4dff",
  gradientTo: "#ff7a6b",
  ownerMsg: "#7c4dff",
  otherMsg: "#f7f0ff",
  otherMsgBorder: "rgba(136,115,163,0.18)",
};

/** Превью темы под текущий seed You (для карточки в настройках). */
export function youThemePreview(seed: YouSeed): SchoolTheme {
  return {
    ...YOU_THEME,
    accent: seed.primary,
    accentSoft: seed.primaryContainer,
    chatBg: seed.surface,
    gradientFrom: seed.primary,
    gradientTo: seed.secondary,
    ownerMsg: seed.primary,
    otherMsg: seed.surfaceLow,
    otherMsgBorder: seed.outlineVariant,
  };
}

/** Все темы для карточек в настройках (classic — прежний вид School). */
export const VISUAL_THEMES: SchoolTheme[] = [
  {
    id: CLASSIC_THEME_ID,
    name: "Классика",
    description: "Привычный вид School: светлая или тёмная тема и цвет акцента",
    accent: "#7b5cff",
    accentSoft: "#c25cff",
    chatBg: "#f2f0ff",
    gradientFrom: "#7b5cff",
    gradientTo: "#c25cff",
    ownerMsg: "#7b5cff",
    otherMsg: "#ffffff",
    otherMsgBorder: "rgba(84,70,180,0.1)",
  },
  GLASS_THEME,
  YOU_THEME,
];

export function getVisualTheme(id: string): SchoolTheme {
  return VISUAL_THEMES.find((t) => t.id === id) ?? VISUAL_THEMES[0];
}

/** Проверить, что включён режим Liquid Glass */
export function isGlassTheme(id: string): boolean {
  return id === GLASS_THEME_ID;
}

/** Проверить, что включён режим Material You */
export function isYouTheme(id: string): boolean {
  return id === YOU_THEME_ID;
}

export interface AppearanceSettings {
  visual?: VisualTheme | string;
  /** auto | light | dark — только для classic */
  theme?: string;
  accent?: string;
  youSeed?: string;
  youShape?: string;
}

/** Все inline-переменные, которые ставит applyYouPalette/applyYouShape. */
const YOU_INLINE_VARS = [
  "--you-primary", "--you-on-primary", "--you-primary-strong",
  "--you-primary-container", "--you-on-primary-container",
  "--you-secondary", "--you-on-secondary",
  "--you-secondary-container", "--you-on-secondary-container",
  "--you-tertiary", "--you-on-tertiary",
  "--you-tertiary-container", "--you-on-tertiary-container",
  "--you-surface", "--you-surface-low", "--you-surface-container",
  "--you-surface-high", "--you-surface-highest",
  "--you-on-surface", "--you-on-surface-variant",
  "--you-outline", "--you-outline-variant",
  "--you-r", "--you-r-sm", "--you-r-lg", "--you-shape-clip",
  "--color-accent", "--color-accent-soft", "--color-paper",
  "--color-ink", "--color-ink-soft",
  "--bg", "--surface", "--surface-2", "--ink", "--soft",
  "--line", "--line-strong", "--a1", "--a2",
];

function clearYouInlineVars(): void {
  const r = document.documentElement.style;
  for (const name of YOU_INLINE_VARS) r.removeProperty(name);
  delete document.documentElement.dataset.youSeed;
  delete document.documentElement.dataset.youScheme;
  document.documentElement.style.colorScheme = "";
}

function setMetaColor(content: string): void {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", content);
}

/**
 * Применить визуальную тему School к документу.
 * Зеркалит applyTheme() из WinChat: ставит классы .theme-glass/.theme-you,
 * для You — вызывает applyYouPalette()+applyYouShape(), для classic —
 * возвращает прежнее поведение (data-theme/data-accent).
 */
export function applyVisualTheme(settings: AppearanceSettings): void {
  const root = document.documentElement;
  const visual: VisualTheme =
    settings.visual === "glass" || settings.visual === "you"
      ? settings.visual
      : "classic";

  // Liquid Glass: прозрачные стеклянные панели (CSS-слой .theme-glass).
  root.classList.toggle("theme-glass", visual === "glass");

  // Material You: отдельная тональная схема + «живой» фон.
  root.classList.toggle("theme-you", visual === "you");

  if (visual === "you") {
    const seed = getYouSeed(settings.youSeed);
    saveYouSeedId(seed.id);
    applyYouPalette(seed.id);
    if (settings.youShape) {
      saveYouShape(settings.youShape as YouShape);
      applyYouShape(settings.youShape as YouShape);
    }
    // Основная палитра «Лаванда» светлая — схему берём из яркости seed.
    root.dataset.theme = root.dataset.youScheme === "dark" ? "dark" : "light";
    root.dataset.accent = "";
    delete root.dataset.accent;
    setMetaColor(seed.primary);
  } else if (visual === "glass") {
    clearYouInlineVars();
    root.dataset.theme = "light";
    delete root.dataset.accent;
    setMetaColor(GLASS_THEME.accent);
  } else {
    clearYouInlineVars();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const dark =
      settings.theme === "dark" ||
      (settings.theme !== "light" && mq.matches);
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.accent = settings.accent || "violet";
    setMetaColor(dark ? "#0e0c22" : "#7b5cff");
  }

  window.dispatchEvent(new Event("cordy-theme-change"));
}
