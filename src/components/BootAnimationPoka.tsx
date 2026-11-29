import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "./poka-boot.css";

type Phase = "loading" | "converge" | "winchat" | "shatter" | "cordy" | "exit";

const DOTS = Array.from({ length: 12 }, (_, i) => i);
const SHARDS = [1, 2, 3, 4];
const OLD_LETTERS = "WinChat 7.0".split("");

interface Props {
  /** Приложение загружено — пора свести точки воедино. */
  ready: boolean;
  /** Первый запуск после обновления: точки крутятся чуть дольше. */
  long?: boolean;
  onDone: () => void;
}

/**
 * Заставка перехода WinChat 7.0 → Cordy 8.0.
 * Коротко крутятся точки → соединяются → появляется WinChat 7.0 →
 * всё рассыпается → прилетает логотип Cordy и дописывается Cordy 8.0.
 */
export default function BootAnimationPoka({ ready, long = false, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const minWaitMs = useMemo(() => (long ? 1400 : 500), [long]);
  const startedAt = useRef(Date.now());
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (phase !== "loading" || !ready) return;
    const elapsed = Date.now() - startedAt.current;
    const timer = window.setTimeout(
      () => setPhase("converge"),
      Math.max(0, minWaitMs - elapsed)
    );
    return () => window.clearTimeout(timer);
  }, [phase, ready, minWaitMs]);

  useEffect(() => {
    let timer: number | undefined;
    if (phase === "converge") timer = window.setTimeout(() => setPhase("winchat"), 420);
    if (phase === "winchat") timer = window.setTimeout(() => setPhase("shatter"), 650);
    if (phase === "shatter") timer = window.setTimeout(() => setPhase("cordy"), 560);
    /* Логотип прилетает за 900 мс, слово дописывается к 900 мс,
       мигание каретки заканчивается к 1320 мс — даём ещё небольшую паузу. */
    if (phase === "cordy") timer = window.setTimeout(() => setPhase("exit"), 1600);
    if (phase === "exit") timer = window.setTimeout(() => doneRef.current(), 480);
    return () => window.clearTimeout(timer);
  }, [phase]);

  return (
    <div
      className="poka"
      data-phase={phase}
      role="status"
      aria-live="polite"
      aria-label="WinChat 7.0 становится Cordy 8.0"
    >
      <div className="poka__glow" aria-hidden="true" />

      <div className="poka__dots" aria-hidden="true">
        {DOTS.map((i) => (
          <i key={i} style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <span className="poka__core" aria-hidden="true" />

      <div className="poka__old" aria-hidden="true">
        <div className="poka__logo">
          {SHARDS.map((n) => (
            <span key={n} className={`poka__shard poka__shard--${n}`}>
              <img src="/logo.jpg" alt="" draggable={false} />
            </span>
          ))}
        </div>
        <p className="poka__old-word">
          {OLD_LETTERS.map((ch, i) => (
            <span key={i} style={{ "--n": i } as CSSProperties}>
              {ch}
            </span>
          ))}
        </p>
      </div>

      <div className="poka__new" aria-hidden="true">
        <img className="poka__new-logo" src="/cordy-logo.svg" alt="" draggable={false} />
        <p className="poka__new-word">Cordy 8.0</p>
      </div>
    </div>
  );
}
