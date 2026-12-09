import { useEffect, useMemo, useRef, useState } from "react";
import { useLiteMotion } from "../lib/devicePerf";
import "./Glass_boot.css";

type Phase = "loading" | "settle" | "reveal" | "exit";

/** Минимум, чтобы стекло успело «ожить» даже при быстрой загрузке. */
const MIN_LOAD_MS = 2400;
/** Первый запуск / запуск после обновления — заставка живёт дольше. */
const LONG_LOAD_MIN_MS = 7600;
const LONG_LOAD_MAX_MS = 9200;
/** На телефонах долгую заставку сокращаем — иначе кажется, что зависло. */
const LITE_LONG_LOAD_MIN_MS = 4800;
const LITE_LONG_LOAD_MAX_MS = 5600;
const SETTLE_MS = 760;
const REVEAL_MS = 2000;
const EXIT_MS = 460;

interface Props {
  /** Приложение загружено — стекло фиксируется и проявляет логотип. */
  ready: boolean;
  /** Первый запуск или обновление: анимация заметно длиннее. */
  long?: boolean;
  onDone: () => void;
}

/**
 * Заставка WinChat Glass.
 *
 * Спокойное светлое стекло: почти белый фон с мягкой авророй,
 * одна стеклянная плитка с логотипом, тонкое сияние и аккуратный
 * градиентный «WinChat Glass». Никакой сетки, лучей и искр —
 * только transform/opacity, чтобы не тормозить в Android WebView.
 */
export default function BootAnimationGlass({
  ready,
  long = false,
  onDone,
}: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const lite = useLiteMotion();

  /* Длительность фиксируем на маунт. */
  const minWaitMs = useMemo(() => {
    if (!long) return MIN_LOAD_MS;
    const min = lite ? LITE_LONG_LOAD_MIN_MS : LONG_LOAD_MIN_MS;
    const max = lite ? LITE_LONG_LOAD_MAX_MS : LONG_LOAD_MAX_MS;
    return min + Math.random() * (max - min);
  }, [long, lite]);

  const startedAt = useRef(Date.now());
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  /* Загрузка: ждём сервер, но не меньше минимума. */
  useEffect(() => {
    if (phase !== "loading" || !ready) return;
    const elapsed = Date.now() - startedAt.current;
    const wait = Math.max(0, minWaitMs - elapsed);
    const timer = window.setTimeout(() => setPhase("settle"), wait);
    return () => window.clearTimeout(timer);
  }, [phase, ready, minWaitMs]);

  /* Дальше фазы идут строго по таймеру. */
  useEffect(() => {
    if (phase === "settle") {
      const timer = window.setTimeout(() => setPhase("reveal"), SETTLE_MS);
      return () => window.clearTimeout(timer);
    }
    if (phase === "reveal") {
      const timer = window.setTimeout(() => setPhase("exit"), REVEAL_MS);
      return () => window.clearTimeout(timer);
    }
    if (phase === "exit") {
      const timer = window.setTimeout(() => doneRef.current(), EXIT_MS);
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  return (
    <div
      className="glassboot"
      data-phase={phase}
      role="status"
      aria-live="polite"
      aria-label="Загрузка WinChat Glass"
    >
      <div className="glassboot__sky" aria-hidden="true">
        <span className="glassboot__wash is-1" />
        <span className="glassboot__wash is-2" />
        <span className="glassboot__wash is-3" />
        <span className="glassboot__wash is-4" />
      </div>

      <div className="glassboot__center">
        <div className="glassboot__stage" aria-hidden="true">
          <span className="glassboot__halo" />
          <span className="glassboot__ring" />

          <div className="glassboot__tile">
            <img src="/logo.jpg" alt="" draggable={false} />
            <span className="glassboot__tile-sheen" />
            <span className="glassboot__tile-edge" />
          </div>

          <span className="glassboot__bloom" />
        </div>

        <div className="glassboot__caption" aria-hidden="true">
          <div className="glassboot__word">
            <span className="glassboot__word-main">WinChat</span>
            <span className="glassboot__word-glass">Glass</span>
          </div>
          <span className="glassboot__bar">
            <i />
          </span>
        </div>
      </div>
    </div>
  );
}
