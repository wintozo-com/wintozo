/**
 * Звуки звонков и сообщений (Web Audio API, без внешних ассетов).
 *
 * Браузер разрешает звук только после первого пользовательского жеста —
 * CallsContext зовёт unlockSounds() на первом pointerdown.
 * Все функции безопасны: если AudioContext недоступен — просто тихо делают nothing.
 */

let ctx: AudioContext | null = null;
let ringTimer: number | null = null;

/** Лениво создаёт AudioContext и пытается разбудить его (autoplay-политика). */
function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface BeepOptions {
  /** Задержка старта в секундах (по умолчанию 0). */
  delay?: number;
  /** Громкость 0..1 (по умолчанию 0.22). */
  gain?: number;
  type?: OscillatorType;
}

/** Один короткий тон с плавным затуханием. */
function beep(freq: number, durationMs: number, options: BeepOptions = {}): void {
  const c = audio();
  if (!c) return;
  try {
    const { delay = 0, gain = 0.22, type = "sine" } = options;
    const start = c.currentTime + delay;
    const osc = c.createOscillator();
    const vol = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    vol.gain.setValueAtTime(0, start);
    vol.gain.linearRampToValueAtTime(gain, start + 0.012);
    vol.gain.exponentialRampToValueAtTime(0.0001, start + durationMs / 1000);
    osc.connect(vol);
    vol.connect(c.destination);
    osc.start(start);
    osc.stop(start + durationMs / 1000 + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        vol.disconnect();
      } catch {
        /* уже отключены */
      }
    };
  } catch {
    /* звук не критичен */
  }
}

/** Разблокирует звук после первого касания/клика (autoplay-политика браузера). */
export function unlockSounds(): void {
  audio();
}

/** Прерывистый сигнал входящего звонка. Повтор до stopRingtone(). */
export function startRingtone(): void {
  if (ringTimer !== null) return;
  const ring = () => {
    beep(880, 260, { gain: 0.18 });
    beep(660, 260, { gain: 0.18, delay: 0.32 });
  };
  ring();
  ringTimer = window.setInterval(ring, 2000);
}

/** Останавливает сигнал входящего звонка. */
export function stopRingtone(): void {
  if (ringTimer === null) return;
  window.clearInterval(ringTimer);
  ringTimer = null;
}

/** Короткий «пар пип-пип» в момент соединения звонка. */
export function playCallConnected(): void {
  beep(523.25, 140, { gain: 0.2 });
  beep(783.99, 180, { gain: 0.2, delay: 0.13 });
}

/** Мягкий блип входящего сообщения. */
export function playMessageSound(): void {
  beep(1318.51, 90, { gain: 0.14, type: "triangle" });
  beep(1760, 80, { gain: 0.1, delay: 0.08, type: "triangle" });
}
