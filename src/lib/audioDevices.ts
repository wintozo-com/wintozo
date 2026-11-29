/** Выбранный микрофон для звонков и голосовых сообщений. */
const AUDIO_INPUT_KEY = "cordy_audio_input_device";

export function getSelectedAudioInput(): string {
  try {
    return window.localStorage.getItem(AUDIO_INPUT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveSelectedAudioInput(deviceId: string): void {
  try {
    if (deviceId) window.localStorage.setItem(AUDIO_INPUT_KEY, deviceId);
    else window.localStorage.removeItem(AUDIO_INPUT_KEY);
  } catch {
    /* приватный режим — живём без сохранения */
  }
}

/** Список доступных микрофонов. */
export async function listAudioInputs(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === "audioinput");
}

/**
 * Запросить доступ к микрофону и обновить список устройств.
 * Без разрешения браузер отдаёт deviceId="" и labels вида "microphone 1".
 */
export async function requestAudioInputAccess(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.getUserMedia) return [];
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach((t) => t.stop());
  return listAudioInputs();
}

/** Человекочитаемое имя выбранного микрофона. */
export function audioInputLabel(devices: MediaDeviceInfo[], deviceId: string): string {
  if (!deviceId) return "автоматически";
  const found = devices.find((d) => d.deviceId === deviceId);
  return found?.label || "выбранный микрофон";
}
