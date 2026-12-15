import { useEffect, useMemo, useState } from "react";
import { getCurrentTheme, isNewYearTheme } from "../lib/themes";
import "./newyear.css";

/* ================= SVG-снежинки (без эмодзи) ================= */

export function Snowflake({
  variant = 0,
  size = 16,
  className,
  style,
}: {
  variant?: number;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const arm = (rotate: number, extra?: string) => (
    <g key={rotate} transform={`rotate(${rotate} 12 12)`}>
      <path d="M12 2.5 V21.5 M12 5 L9.2 7.8 M12 5 L14.8 7.8 M12 19 L9.2 16.2 M12 19 L14.8 16.2" />
      {extra}
    </g>
  );
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      aria-hidden
    >
      {variant === 1 ? (
        <>
          <circle cx="12" cy="12" r="3.2" />
          {[0, 60, 120, 180, 240, 300].map((r) => (
            <g key={r} transform={`rotate(${r} 12 12)`}>
              <path d="M12 12 V4.5" />
              <circle cx="12" cy="3.4" r="1" fill="currentColor" stroke="none" />
            </g>
          ))}
        </>
      ) : variant === 2 ? (
        <>
          {[0, 60, 120, 180, 240, 300].map((r) => (
            <g key={r} transform={`rotate(${r} 12 12)`}>
              <path d="M12 12 V6.5 M12 8.5 L9.8 6.8 M12 8.5 L14.2 6.8" />
              <path d="M12 6.5 L10.4 4.6 M12 6.5 L13.6 4.6" />
            </g>
          ))}
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </>
      ) : (
        [0, 60, 120].map((r) => arm(r))
      )}
    </svg>
  );
}

/* ================= снегопад поверх интерфейса ================= */

interface Flake {
  left: number;
  size: number;
  duration: number;
  delay: number;
  sway: number;
  variant: number;
  opacity: number;
}

/**
 * Оверлей активной новогодней темы: плотный снегопад двумя слоями
 * (SVG-снежинки + мелкие точки) и лёгкая морозная рамка.
 * Гирлянды здесь нет: поверх живого интерфейса она резала панели и логотип —
 * гирлянда осталась только в презентации. Виден только с новогодней темой.
 */
export function NewYearSnow() {
  const [active, setActive] = useState(() => isNewYearTheme(getCurrentTheme().id));

  useEffect(() => {
    const sync = () => setActive(isNewYearTheme(getCurrentTheme().id));
    window.addEventListener("winchat-theme-change", sync);
    return () => window.removeEventListener("winchat-theme-change", sync);
  }, []);

  const flakes = useMemo<Flake[]>(
    () =>
      Array.from({ length: 72 }, () => {
        const duration = 7 + Math.random() * 9;
        return {
          left: Math.random() * 100,
          size: 6 + Math.random() * 15,
          duration,
          delay: -Math.random() * duration,
          sway: -50 + Math.random() * 120,
          variant: Math.floor(Math.random() * 3),
          opacity: 0.35 + Math.random() * 0.5,
        };
      }),
    [],
  );

  const dots = useMemo(
    () =>
      Array.from({ length: 46 }, () => {
        const duration = 6 + Math.random() * 7;
        return {
          left: Math.random() * 100,
          size: 2 + Math.random() * 2.5,
          duration,
          delay: -Math.random() * duration,
          sway: -40 + Math.random() * 90,
          opacity: 0.45 + Math.random() * 0.45,
        };
      }),
    [],
  );

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden>
      <div className="newyear-theme-frost" />
      {flakes.map((f, i) => (
        <span
          key={`f${i}`}
          className="newyear-flake"
          style={
            {
              left: `${f.left}%`,
              color: "#ffffff",
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--sway": `${f.sway}px`,
              "--flake-opacity": f.opacity,
              filter: "drop-shadow(0 1px 4px rgba(30,110,190,0.55))",
            } as React.CSSProperties
          }
        >
          <Snowflake variant={f.variant} size={f.size} />
        </span>
      ))}
      {dots.map((d, i) => (
        <span
          key={`d${i}`}
          className="newyear-snow-dot"
          style={
            {
              left: `${d.left}%`,
              width: d.size,
              height: d.size,
              animationDuration: `${d.duration}s`,
              animationDelay: `${d.delay}s`,
              "--sway": `${d.sway}px`,
              "--flake-opacity": d.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
