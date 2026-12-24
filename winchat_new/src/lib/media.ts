/** Утилиты работы с медиа в браузере: ресайз изображений и запись голоса. */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Не удалось прочитать изображение"));
    img.src = src;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), type, q));
}

/** Уменьшает фото перед отправкой (GIF/SVG не трогаем). */
export async function resizeImage(file: File, max = 1600, quality = 0.86): Promise<Blob> {
  if (!file.type.startsWith("image/") || /gif|svg/.test(file.type)) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    if (k === 1 && file.size < 900_000) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await toBlob(c, "image/jpeg", quality);
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Квадратная обрезка для аватарок. */
export async function squareAvatar(file: File, size = 512): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const s = Math.min(img.width, img.height);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    return await toBlob(c, "image/jpeg", 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type VoiceRecording = {
  stop: () => Promise<{ blob: Blob; duration: number }>;
  cancel: () => void;
};

/** Запись голосового с уровнем громкости для живой волны. */
export async function startVoiceRecording(onLevel: (level: number) => void): Promise<VoiceRecording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const actx = new AC();
  const an = actx.createAnalyser();
  an.fftSize = 256;
  actx.createMediaStreamSource(stream).connect(an);
  const data = new Uint8Array(an.frequencyBinCount);
  const timer = setInterval(() => {
    an.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    onLevel(Math.min(1, peak / 64));
  }, 70);

  const started = Date.now();
  rec.start(200);
  const cleanup = () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    void actx.close().catch(() => undefined);
  };

  return {
    stop: () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          cleanup();
          resolve({ blob: new Blob(chunks, { type: rec.mimeType || "audio/webm" }), duration: (Date.now() - started) / 1000 });
        };
        if (rec.state !== "inactive") rec.stop();
        else rec.onstop?.(new Event("stop"));
      }),
    cancel: () => {
      rec.onstop = null;
      if (rec.state !== "inactive") rec.stop();
      cleanup();
    },
  };
}
