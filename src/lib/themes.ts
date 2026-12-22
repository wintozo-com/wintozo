/**
 * WinChat Themes — палитры интерфейса.
 * Каждая тема задаёт: основной accent, soft-фон, фон чатов, шапку, градиент аватара.
 */

import { applyYouPalette, getYouSeedId } from "./materialYou";

/** id темы Material You — она включает отдельный режим WinChat You. */
export const YOU_THEME_ID = "material-you";

/** id темы Liquid Glass — отдельный режим WinChat Glass. */
export const GLASS_THEME_ID = "glass";

/** id новогодней темы: масштабная презентация «WinChat 2027», снегопад,
 *  гирлянды и морозное стекло поверх Glass при выборе. */
export const NEWYEAR_THEME_ID = "newyear";

export const THEMES = [
  {
    id: GLASS_THEME_ID,
    name: "WinChat Glass",
    description: "Прозрачное «жидкое стекло»: размытие, глянцевые блики и очень крупные скругления",
    accent: "#3f6df6",
    accentSoft: "rgba(255,255,255,0.65)",
    chatBg: "#e7edf6",
    headerBg: "rgba(255,255,255,0.55)",
    border: "rgba(255,255,255,0.75)",
    gradientFrom: "#7aa2ff",
    gradientTo: "#c4d6ff",
    ownerMsg: "#3f6df6",
    ownerMsgText: "#ffffff",
    otherMsg: "rgba(255,255,255,0.62)",
    otherMsgText: "#1a2434",
    otherMsgBorder: "rgba(255,255,255,0.85)",
    chatTitle: "#1a2434",
    chatSubtitle: "rgba(26,36,52,0.55)",
  },
  {
    id: "ocean",
    name: "Океан",
    description: "Глубокий тёмный, бирюзовый акцент — спокойствие моря",
    accent: "#0891b2",
    accentSoft: "#ecfeff",
    chatBg: "#eefbfd",
    headerBg: "rgba(255,255,255,0.9)",
    border: "rgba(8,145,178,0.1)",
    gradientFrom: "#0891b2",
    gradientTo: "#22d3ee",
    ownerMsg: "#0c4a6e",
    ownerMsgText: "#ecfeff",
    otherMsg: "#ffffff",
    otherMsgText: "#0c4a6e",
    otherMsgBorder: "rgba(6,182,212,0.15)",
    chatTitle: "#075985",
    chatSubtitle: "rgba(6,74,110,0.45)",
  },
  {
    id: "sunset",
    name: "Закат",
    description: "Тёплый оранжево-розовый — энергия и тепло",
    accent: "#f97316",
    accentSoft: "#fff7ed",
    chatBg: "#fffbeb",
    headerBg: "rgba(255,255,255,0.88)",
    border: "rgba(249,115,22,0.1)",
    gradientFrom: "#f97316",
    gradientTo: "#ec4899",
    ownerMsg: "#431407",
    ownerMsgText: "#fff7ed",
    otherMsg: "#ffffff",
    otherMsgText: "#431407",
    otherMsgBorder: "rgba(249,115,22,0.12)",
    chatTitle: "#431407",
    chatSubtitle: "rgba(67,20,7,0.45)",
  },
  {
    id: NEWYEAR_THEME_ID,
    name: "Новогодняя",
    description: "WinChat Glass в зимней ночи: снегопад, гирлянды, луна и морозное стекло",
    accent: "#0284c7",
    accentSoft: "#e0f2fe",
    chatBg: "#d9e9fb",
    headerBg: "rgba(255,255,255,0.72)",
    border: "rgba(2,132,199,0.18)",
    gradientFrom: "#38bdf8",
    gradientTo: "#1d4ed8",
    ownerMsg: "#0369a1",
    ownerMsgText: "#f0f9ff",
    otherMsg: "#ffffff",
    otherMsgText: "#0c2d4d",
    otherMsgBorder: "rgba(2,132,199,0.16)",
    chatTitle: "#082f49",
    chatSubtitle: "rgba(8,47,73,0.5)",
  },
] as const;

/** WinPro-темы — доступны только с активной подпиской */
export const WINPRO_THEMES = [
  {
    id: "midnight-gold",
    name: "Золотой люкс",
    description: "Кремовый фон и золотые акценты — премиум-стиль",
    accent: "#b8860b",
    accentSoft: "#fdf6e3",
    chatBg: "#fdfaf0",
    headerBg: "rgba(253,250,240,0.92)",
    border: "rgba(184,134,11,0.18)",
    gradientFrom: "#d4af37",
    gradientTo: "#b8860b",
    ownerMsg: "#2b2416",
    ownerMsgText: "#fdf6e3",
    otherMsg: "#ffffff",
    otherMsgText: "#2b2416",
    otherMsgBorder: "rgba(184,134,11,0.22)",
    chatTitle: "#2b2416",
    chatSubtitle: "rgba(43,36,22,0.45)",
  },
  {
    id: "neon-aurora",
    name: "Неоновая аура",
    description: "Свежий мятный фон с неоново-изумрудным акцентом",
    accent: "#00a86b",
    accentSoft: "#e6fff5",
    chatBg: "#f2fffa",
    headerBg: "rgba(242,255,250,0.92)",
    border: "rgba(0,168,107,0.16)",
    gradientFrom: "#00d68f",
    gradientTo: "#0093ff",
    ownerMsg: "#06301f",
    ownerMsgText: "#d6ffe9",
    otherMsg: "#ffffff",
    otherMsgText: "#06301f",
    otherMsgBorder: "rgba(0,168,107,0.18)",
    chatTitle: "#06301f",
    chatSubtitle: "rgba(6,48,31,0.45)",
  },
  {
    id: "royal-purple",
    name: "Королевский фиолет",
    description: "Лавандовый фон и глубокий фиолетовый акцент",
    accent: "#7c3aed",
    accentSoft: "#f5f0ff",
    chatBg: "#faf6ff",
    headerBg: "rgba(250,246,255,0.92)",
    border: "rgba(124,58,237,0.16)",
    gradientFrom: "#8b5cf6",
    gradientTo: "#ec4899",
    ownerMsg: "#2a1a4a",
    ownerMsgText: "#f0e6ff",
    otherMsg: "#ffffff",
    otherMsgText: "#2a1a4a",
    otherMsgBorder: "rgba(124,58,237,0.18)",
    chatTitle: "#2a1a4a",
    chatSubtitle: "rgba(42,26,74,0.45)",
  },
  {
    id: YOU_THEME_ID,
    name: "Material You",
    description: "Выразительная палитра WinChat You: насыщенные тона, блобы и крупные формы",
    accent: "#6e56ff",
    accentSoft: "#e3dcff",
    chatBg: "#efe5ff",
    headerBg: "rgba(239,229,255,0.82)",
    border: "rgba(110,86,255,0.16)",
    gradientFrom: "#6e56ff",
    gradientTo: "#ff6fa5",
    ownerMsg: "#6e56ff",
    ownerMsgText: "#ffffff",
    otherMsg: "#f7f0ff",
    otherMsgText: "#1d1233",
    otherMsgBorder: "rgba(136,115,163,0.18)",
  },
] as const;

export type Theme = (typeof THEMES)[number];
export type WinProTheme = (typeof WINPRO_THEMES)[number];

/** Все доступные темы (базовые) */
export const ALL_THEMES = THEMES;

/** Получить все темы включая WinPro (фильтрация на уровне вызывающего) */
export function getAllThemes(includeWinPro: boolean): Array<Theme | WinProTheme> {
  return includeWinPro ? [...THEMES, ...WINPRO_THEMES] : [...THEMES];
}

/** Получить тему по id, иначе дефолт (WinChat Glass) */
export function getThemeById(id: string): Theme | WinProTheme | undefined {
  const found = [...THEMES, ...WINPRO_THEMES].find((t) => t.id === id);
  return found ?? THEMES[0];
}

/** Проверить, что тема WinPro */
export function isWinProTheme(id: string): boolean {
  return WINPRO_THEMES.some((t) => t.id === id);
}

/** Проверить, что включён режим WinChat You (Material You) */
export function isYouTheme(id: string): boolean {
  return id === YOU_THEME_ID;
}

/** Проверить, что включён режим WinChat Glass (Liquid Glass) */
export function isGlassTheme(id: string): boolean {
  return id === GLASS_THEME_ID;
}

/** Проверить, что выбрана новогодняя тема */
export function isNewYearTheme(id: string): boolean {
  return id === NEWYEAR_THEME_ID;
}

export interface ChatThemeColors {
  accent: string;
  accentSoft: string;
  chatBg: string;
  headerBg: string;
  border: string;
  title: string;
  subtitle: string;
  activeBg: string;
}

/** Цвета строк сайдбара под текущую тему (в You-режиме — из CSS-переменных). */
export function getChatThemeColors(): ChatThemeColors {
  const t = getCurrentTheme();
  try {
    if (isYouTheme(t.id)) {
      const style = getComputedStyle(document.documentElement);
      const v = (name: string) => style.getPropertyValue(name).trim();
      return {
        accent: v("--you-primary"),
        accentSoft: v("--you-primary-container"),
        chatBg: v("--you-surface"),
        headerBg: v("--you-surface-low"),
        border: v("--you-outline-variant"),
        title: v("--you-on-surface"),
        subtitle: v("--you-on-surface-variant"),
        activeBg: v("--you-secondary-container"),
      };
    }
  } catch {
    /* no-op */
  }
  const c = t as {
    accent: string;
    accentSoft?: string;
    chatBg?: string;
    headerBg?: string;
    border?: string;
    chatTitle?: string;
    chatSubtitle?: string;
  };
  return {
    accent: c.accent,
    accentSoft: c.accentSoft || c.accent,
    chatBg: c.chatBg || "#f5f5f2",
    headerBg: c.headerBg || "#ffffff",
    border: c.border || "rgba(0,0,0,0.08)",
    title: c.chatTitle || "#101214",
    subtitle: c.chatSubtitle || "rgba(16,18,20,0.45)",
    activeBg: c.accentSoft || c.accent,
  };
}

/** Получить текущую тему из localStorage (id сохраняется при выборе) */
export function getCurrentTheme(): Theme {
  let id = "";
  try { id = localStorage.getItem("winchat_theme_id") || ""; } catch {}
  return getThemeById(id) as Theme;
}

/** Сохранить id выбранной темы */
export function saveThemeId(id: string): void {
  try { localStorage.setItem("winchat_theme_id", id); } catch {}
}

/** Применить тему к CSS-переменным документа. */
export function applyTheme(theme: Theme | WinProTheme): void {
  const r = document.documentElement.style;
  r.setProperty("--color-accent", theme.accent);
  r.setProperty("--color-accent-soft", theme.accentSoft);
  r.setProperty("--winchat-theme-id", theme.id);

  if ("chatBg" in theme) {
    document.documentElement.classList.remove("theme-dark");
    r.setProperty("--color-paper", theme.chatBg);
  }

  // WinChat Glass: прозрачные стеклянные панели (CSS-слой .theme-glass).
  // Новогодняя тема построена ПОВЕРХ Glass: у неё оба класса —
  // .theme-glass (база, не меняется) + .theme-newyear (свой слой поверх).
  document.documentElement.classList.toggle(
    "theme-glass",
    isGlassTheme(theme.id) || isNewYearTheme(theme.id),
  );

  // Новогодняя: снегопад и морозное стекло (CSS-слой .theme-newyear).
  document.documentElement.classList.toggle("theme-newyear", isNewYearTheme(theme.id));

  // WinChat You: отдельная тональная схема Material You + «обои» пользователя.
  if (isYouTheme(theme.id)) {
    document.documentElement.classList.add("theme-you");
    applyYouPalette(getYouSeedId());
  } else {
    document.documentElement.classList.remove("theme-you");
    delete document.documentElement.dataset.youSeed;
    delete document.documentElement.dataset.youScheme;
    delete document.documentElement.dataset.youAppearance;
    delete document.documentElement.dataset.youShape;
    document.documentElement.style.colorScheme = "";
    r.removeProperty("--color-ink");
    r.removeProperty("--color-ink-soft");
  }

  window.dispatchEvent(new Event("winchat-theme-change"));
}
