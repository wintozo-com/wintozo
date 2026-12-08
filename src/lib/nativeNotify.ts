/**
 * Нативные уведомления Android (локальные, без FCM).
 *
 * WebView/Html не умеет показывать системные уведомления так же надёжно,
 * как обычное приложение, поэтому новые сообщения и пропущенные звонки
 * отправляются через небольшой Capacitor-плагин WinChatNotify.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

interface WinChatNotifyPlugin {
  requestPermission(): Promise<{ granted: boolean }>;
  notify(options: {
    title: string;
    body: string;
    tag?: string;
    chatId?: string | null;
    id?: number;
  }): Promise<void>;
  cancel(options: { id?: number; tag?: string }): Promise<void>;
}

const WinChatNotify = registerPlugin<WinChatNotifyPlugin>("WinChatNotify");

export function isNativeNotifyAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export async function requestNativeNotifyPermission(): Promise<boolean> {
  if (!isNativeNotifyAvailable()) return false;
  try {
    const res = await WinChatNotify.requestPermission();
    return !!res?.granted;
  } catch {
    return false;
  }
}

export async function showNativeNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  chatId?: string | null;
  id?: number;
}): Promise<boolean> {
  if (!isNativeNotifyAvailable()) return false;
  try {
    await WinChatNotify.notify(opts);
    return true;
  } catch {
    return false;
  }
}

export async function cancelNativeNotification(opts: { id?: number; tag?: string }): Promise<void> {
  if (!isNativeNotifyAvailable()) return;
  try {
    await WinChatNotify.cancel(opts);
  } catch {
    /* no-op */
  }
}
