import { getTheme } from "./theme";

/** Звуки синтезируются WebAudio — никаких внешних файлов. */
let ctx: AudioContext | null = null;
let unlocked = false;
let bound = false;
let ringTimer: ReturnType<typeof setInterval> | null = null;

function ac(): AudioContext | null {
  /* До первого жеста пользователя AudioContext создавать нельзя — Chrome блокирует автозапуск */
  if (!unlocked || typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

export function unlockSounds() {
  if (bound || typeof window === "undefined") return;
  bound = true;
  const handler = () => {
    unlocked = true;
    ac();
  };
  const opts = { once: true, passive: true } as const;
  window.addEventListener("pointerdown", handler, opts);
  window.addEventListener("keydown", handler, opts);
  window.addEventListener("touchstart", handler, opts);
}

function tone(freq: number, start: number, dur: number, vol = 0.12, type: OscillatorType = "sine") {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

const on = () => getTheme().sounds;

export function playMessage() {
  if (!on()) return;
  tone(880, 0, 0.18, 0.09);
  tone(1318, 0.09, 0.26, 0.08);
}

export function playSend() {
  if (!on()) return;
  tone(660, 0, 0.12, 0.06);
  tone(990, 0.06, 0.16, 0.05);
}

export function playConnected() {
  if (!on()) return;
  tone(523, 0, 0.14, 0.09);
  tone(659, 0.1, 0.14, 0.09);
  tone(784, 0.2, 0.28, 0.09);
}

export function playEnd() {
  if (!on()) return;
  tone(494, 0, 0.16, 0.08);
  tone(370, 0.14, 0.3, 0.08);
}

export function startRingtone(kind: "in" | "out") {
  stopRingtone();
  const ring = () => {
    if (!on()) return;
    if (kind === "in") {
      tone(784, 0, 0.18, 0.1);
      tone(988, 0.2, 0.18, 0.1);
      tone(784, 0.6, 0.18, 0.1);
      tone(988, 0.8, 0.28, 0.1);
    } else {
      tone(440, 0, 0.9, 0.05);
      tone(480, 0, 0.9, 0.05);
    }
  };
  ring();
  ringTimer = setInterval(ring, kind === "in" ? 2200 : 3000);
}

export function stopRingtone() {
  if (ringTimer) clearInterval(ringTimer);
  ringTimer = null;
}
