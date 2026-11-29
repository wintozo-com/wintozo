/**
 * Короткие интерфейсные звуки Cordy без внешних файлов.
 * Используем WebAudio: один и тот же набор работает и в браузере, и в WebView.
 */

let ctx: AudioContext | null = null;
let ringTimer: number | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  return ctx;
}

/** Вызвать из обработчика клика/тапа, чтобы браузер разрешил звук. */
export function unlockSounds(): void {
  const context = audioContext();
  if (context?.state === "suspended") void context.resume();
}

function tone(freq: number, duration: number, volume = 0.06, delay = 0): void {
  const context = audioContext();
  if (!context) return;
  if (context.state === "suspended") void context.resume();
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function ringBurst(): void {
  tone(430, 0.32, 0.05);
  tone(520, 0.32, 0.05, 0.36);
}

/** Повторяющийся звонок: исходящий дозвон и входящий вызов. */
export function startRingtone(): void {
  if (ringTimer !== null) return;
  unlockSounds();
  ringBurst();
  ringTimer = window.setInterval(ringBurst, 2200);
}

export function stopRingtone(): void {
  if (ringTimer === null) return;
  window.clearInterval(ringTimer);
  ringTimer = null;
}

/** Короткий приятный сигнал, когда соединение установлено. */
export function playCallConnected(): void {
  unlockSounds();
  tone(660, 0.12, 0.07);
  tone(880, 0.2, 0.07, 0.13);
}

/** Звук входящего сообщения. */
export function playMessageSound(): void {
  unlockSounds();
  tone(880, 0.09, 0.045);
  tone(1175, 0.13, 0.045, 0.1);
}
