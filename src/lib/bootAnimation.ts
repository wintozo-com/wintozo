/* ============================================================
   Настройки стартовой заставки (boot animation).

   • classic — зимняя заставка, подстраивающаяся под светлую/тёмную тему;
   • dots — новая: точки слетаются в логотип WinChat;
   • you — WinChat You (Material You): голубой тональный фон,
     настоящий логотип и перетекающие формы Material 3 Expressive;
   • winchat_you_liquid — WinChat Glass: светлое жидкое стекло,
     аврора, преломление и логотип WinChat.
   ============================================================ */

export type BootStyle = "classic" | "dots" | "you" | "winchat_you_liquid";

/** Уникальный номер каждой boot-анимации. */
export const BOOT_STYLE_NUMBERS: Record<BootStyle, number> = {
  dots: 1,
  you: 2,
  classic: 3,
  winchat_you_liquid: 4,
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
    name: "Орбиты WinChat",
    description: "Точки слетаются в логотип WinChat",
  },
  {
    id: "you",
    name: "WinChat You",
    description: "Голубой фон и формы Material You",
  },
  {
    id: "winchat_you_liquid",
    name: "WinChat Glass",
    description: "Светлое жидкое стекло, аврора и логотип WinChat",
  },
];

export const BOOT_STYLE_KEY = "winchat_boot_style";
/** Пользователю уже предлагали переключить заставку на You-стиль. */
const YOU_BOOT_ASKED_KEY = "winchat_you_boot_asked";

export function getBootStyle(): BootStyle {
  try {
    const v = localStorage.getItem(BOOT_STYLE_KEY);
    if (
      v === "classic" ||
      v === "dots" ||
      v === "you" ||
      v === "winchat_you_liquid"
    ) {
      return v;
    }
    // Старые значения (в том числе "poka") больше не используются.
    if (v === "poka") return "dots";
    return "classic";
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
