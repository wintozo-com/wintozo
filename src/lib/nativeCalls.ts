import { Capacitor, registerPlugin } from "@capacitor/core";

interface CordyCallPlugin {
  startWatch(options: { userId: string }): Promise<void>;
  stopWatch(): Promise<void>;
  setAppForeground(options: { active: boolean }): Promise<void>;
}

const CordyCall = registerPlugin<CordyCallPlugin>("CordyCall");

/** Включить слежение за входящими звонками, когда приложение свёрнуто. */
export async function startCallWatch(userId: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CordyCall.startWatch({ userId });
  } catch (e) {
    console.warn("[CordyCall] native watch start failed", e);
  }
}

export async function stopCallWatch(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CordyCall.stopWatch();
  } catch (e) {
    console.warn("[CordyCall] native watch stop failed", e);
  }
}
