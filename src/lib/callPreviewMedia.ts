/**
 * Превью звонков Cordy.
 *
 * Логика:
 *  • В браузере/Electron видео открывается напрямую с GitHub (без скачивания).
 *  • На Android в фоне, без единого упоминания в интерфейсе, файл кладётся в
 *    /sdcard/WinChat/oobe/files/media/calls_prewiew.webm и используется
 *    локально (работает и без интернета).
 *  • Первый запуск после установки/обновления запускает фоновую загрузку сам.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { WINCHAT_MEDIA } from "./servers";

export const CALL_PREVIEW_URL = `https://github.com/wintozo-com/${WINCHAT_MEDIA}/raw/refs/heads/main/calls_prewiew.webm`;

export const CALL_PREVIEW_FILE = "calls_prewiew.webm";
/** Публичный путь, куда кладётся файл на Android. */
export const CALL_PREVIEW_DEVICE_PATH = `/sdcard/WinChat/oobe/files/media/${CALL_PREVIEW_FILE}`;

/** Отметка «фоновая загрузка превью уже запускалась в этой версии». */
const OOBE_MEDIA_KEY = "cordy_oobe_media_version";

interface OobeMediaResult {
  ready: boolean;
  path?: string;
  file?: string;
  uri?: string | null;
  key?: string;
  size?: number;
  downloaded?: boolean;
}

interface WinChatStorageOobePlugin {
  ensureOobeMedia(options: {
    url: string;
    fileName?: string;
    key?: string;
    force?: boolean;
  }): Promise<OobeMediaResult>;
  oobeMediaStatus(options: { fileName?: string }): Promise<{
    exists: boolean;
    size?: number;
    file?: string;
    path?: string;
    uri?: string | null;
  }>;
}

const WinChatStorage = registerPlugin<WinChatStorageOobePlugin>("WinChatStorage");

export function isNativeCallMedia(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

function toWebSource(file?: string | null): string | null {
  if (!file) return null;
  try {
    // Capacitor отдаёт файл через локальный http-сервер WebView.
    return Capacitor.convertFileSrc(file);
  } catch {
    return null;
  }
}

/** Список источников: локальный файл (если есть) → прямой URL. */
export async function resolveCallPreviewSources(): Promise<string[]> {
  const sources: string[] = [];
  if (isNativeCallMedia()) {
    try {
      const status = await WinChatStorage.oobeMediaStatus({
        fileName: CALL_PREVIEW_FILE,
      });
      const local = toWebSource(status?.file) || status?.uri || status?.path || null;
      if (status?.exists && local) sources.push(local);
    } catch {
      /* локальный источник недоступен — играем напрямую */
    }
  }
  sources.push(CALL_PREVIEW_URL);
  return Array.from(new Set(sources.filter(Boolean)));
}

/**
 * Запускает тихую фоновую загрузку превью на Android.
 * Ошибки никогда не всплывают в интерфейс — это служебная операция.
 */
export async function prepareCallPreviewInBackground(version: string): Promise<void> {
  if (!isNativeCallMedia()) return;

  let already = false;
  try {
    already = localStorage.getItem(OOBE_MEDIA_KEY) === version;
  } catch {
    /* no-op */
  }

  try {
    if (!already) localStorage.setItem(OOBE_MEDIA_KEY, version);
  } catch {
    /* no-op */
  }

  if (already) return;

  try {
    await WinChatStorage.ensureOobeMedia({
      url: CALL_PREVIEW_URL,
      fileName: CALL_PREVIEW_FILE,
      key: version,
      force: false,
    });
  } catch (e) {
    // Следующий запуск попробует ещё раз: отметку снимаем.
    try {
      if (localStorage.getItem(OOBE_MEDIA_KEY) === version) {
        localStorage.removeItem(OOBE_MEDIA_KEY);
      }
    } catch {
      /* no-op */
    }
    if (import.meta.env.DEV) console.warn("[Cordy] OOBE media download failed", e);
  }
}
