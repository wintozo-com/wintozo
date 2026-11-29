/* ============================================================
   Настройки стартовой заставки (boot animation).

   • classic — зимняя заставка, подстраивающаяся под светлую/тёмную тему;
   • dots — новая: чёрные точки слетаются в логотип;
   • you — WinChat You (Material You): голубой тональный фон,
     настоящий логотип и перетекающие формы Material 3 Expressive.
   ============================================================ */

export type BootStyle = "classic" | "dots" | "you" | "poka";

/** Уникальный номер каждой boot-анимации. По умолчанию активна стандартная заставка «classic» (№3). */
export const BOOT_STYLE_NUMBERS: Record<BootStyle, number> = {
  dots: 1,
  you: 2,
  classic: 3,
  poka: 4,
};

export function getBootStyleNumber(style: BootStyle = getBootStyle()): number {
  return BOOT_STYLE_NUMBERS[style];
}

export const BOOT_STYLES: { id: BootStyle; name: string; description: string }[] = [
  {
    id: "classic",
    name: "Стандартная",
    description: "Вращающиеся ёлочки в светлой или тёмной теме",
  },
  {
    id: "dots",
    name: "Новая",
    description: "Чёрные точки слетаются в логотип",
  },
  {
    id: "you",
    name: "Cordy You",
    description: "Голубой фон и формы Material You",
  },
  {
    id: "poka",
    name: "WinChat 7.0 → Cordy 8.0",
    description: "Точки сходятся, WinChat 7.0 рассыпается и появляется Cordy 8.0",
  },
];

export const BOOT_STYLE_KEY = "winchat_boot_style";
/** Пользователю уже предлагали переключить заставку на You-стиль. */
const YOU_BOOT_ASKED_KEY = "winchat_you_boot_asked";

export function getBootStyle(): BootStyle {
  try {
    const v = localStorage.getItem(BOOT_STYLE_KEY);
    return v === "classic" || v === "dots" || v === "you" || v === "poka" ? v : "classic";
  } catch {
    return "classic";
  }
}

export function saveBootStyle(id: BootStyle): void {
  try {
    localStorage.setItem(BOOT_STYLE_KEY, id);
  } catch {
    /* no-op */
  }
  window.dispatchEvent(new Event("winchat-boot-style-change"));
}

/** Плашку «переключить заставку на You?» уже показывали. */
export function isYouBootAsked(): boolean {
  try {
    return localStorage.getItem(YOU_BOOT_ASKED_KEY) === "1";
  } catch {
    return false;
  }
}

export function markYouBootAsked(): void {
  try {
    localStorage.setItem(YOU_BOOT_ASKED_KEY, "1");
  } catch {
    /* no-op */
  }
}
