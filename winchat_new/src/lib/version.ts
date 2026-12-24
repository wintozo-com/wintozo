import type { MeDTO } from "./types";
import { isOobeInstallDone, isOobeUpdateDone } from "./oobe";

export const APP_VERSION = "11.0.0";
export const APP_CODENAME = "Aurora";
export const PREVIOUS_VERSION = "10.0.0";

export type ChangelogEntry = { version: string; title: string; date: string; items: string[] };

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "11.0.0",
    title: "Aurora — новый интерфейс",
    date: "Декабрь 2026",
    items: [
      "Полностью новый интерфейс: жидкое стекло, пульсирующие орбы и мягкие тени",
      "Тёмная, светлая и системная темы с 14 акцентными палитрами",
      "Нативные звонки: аудио и видео по WebRTC с отдельным экраном вызова",
      "Голосовые сообщения с живой волной и предпросмотром записи",
      "SVG-стикеры, реакции, ответы, пересылка и редактирование",
      "Группы, каналы, инвайт-ссылки и публичный поиск каналов",
      "Новый OOBE: приветствие при установке и экран после обновления",
    ],
  },
  {
    version: "10.0.0",
    title: "WinChat Glass и You",
    date: "2026",
    items: [
      "Темы Liquid Glass и Material You, WinPro-палитры",
      "Каналы, инвайты, стикеры, WinPass и OTA-обновления",
      "Android, Windows и веб — один интерфейс",
    ],
  },
];

const major = (v: string) => parseInt(v.split(".")[0] ?? "0", 10) || 0;

/** Какой OOBE нужно показать: установка (новый аккаунт) или обновление (старая версия). */
export function oobeKind(user: MeDTO | null): "install" | "update" | null {
  if (!user) return null;
  /* Явно назначенная старая версия OOBE (через profiles.oobe_version) имеет приоритет */
  if (user.oobeVersion && major(user.oobeVersion) < major(APP_VERSION)) return "update";
  /* OOBE уже проходили в этом браузере — больше не показываем */
  if (isOobeInstallDone() || isOobeUpdateDone()) return null;
  if (!user.oobeVersion) return "install";
  return null;
}
