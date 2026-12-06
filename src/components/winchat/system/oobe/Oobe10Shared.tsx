import type { CSSProperties, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "../../../../utils/cn";

/** Живая стеклянная дымка под OOBE 10. */
export function Oobe10Aurora() {
  return <div className="oob10-aurora" aria-hidden />;
}

/**
 * Капли, из которых медленно собирается «10».
 * x/y — откуда капля прилетает, s — размер, d — задержка, o — яркость.
 */
const WATER_DROPS: { x: number; y: number; s: number; d: number; o: number }[] = [
  { x: -158, y: 88, s: 18, d: 0.1, o: 0.9 },
  { x: -106, y: 134, s: 11, d: 0.36, o: 0.7 },
  { x: -44, y: 104, s: 24, d: 0.02, o: 0.86 },
  { x: 32, y: 142, s: 14, d: 0.28, o: 0.8 },
  { x: 106, y: 100, s: 20, d: 0.08, o: 0.88 },
  { x: 154, y: 42, s: 9, d: 0.5, o: 0.66 },
  { x: -140, y: -32, s: 12, d: 0.44, o: 0.7 },
  { x: 122, y: -64, s: 16, d: 0.2, o: 0.78 },
  { x: -62, y: -92, s: 7, d: 0.56, o: 0.6 },
  { x: 60, y: -98, s: 9, d: 0.34, o: 0.64 },
];

/** Большая прозрачная десятка + «WinChat Glass» + логотип. */
export function Oobe10Hero({ install = false }: { install?: boolean }) {
  return (
    <div className="oob10-hero">
      <div className="oob10-ten-wrap">
        {/* Вода: капли слетаются к цифре, по низу расходятся круги. */}
        <div className="oob10-water-scene" aria-hidden>
          <span className="oob10-ripple is-1" />
          <span className="oob10-ripple is-2" />
          <span className="oob10-ripple is-3" />
          {WATER_DROPS.map((drop, i) => (
            <span
              key={i}
              className="oob10-drop"
              style={
                {
                  "--oob-dx": `${drop.x}px`,
                  "--oob-dy": `${drop.y}px`,
                  "--oob-size": `${drop.s}px`,
                  "--oob-delay": `${drop.d}s`,
                  "--oob-opacity": drop.o,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <span className="oob10-ten-glow" aria-hidden />
        <div className="oob10-ten-mask">
          <p className="oob10-ten" aria-label="10">
            10
          </p>
        </div>
        <span className="oob10-water-edge" aria-hidden />
      </div>

      <h1 className="oob10-title">
        WinChat <em>{install ? "10" : "Glass"}</em>
      </h1>

      <div className="oob10-logo-stage">
        <span className="oob10-logo-ripple is-1" aria-hidden />
        <span className="oob10-logo-ripple is-2" aria-hidden />
        <div className="oob10-logo">
          <img src="/logo.jpg" alt={install ? "WinChat 10" : "WinChat Glass"} />
        </div>
      </div>
    </div>
  );
}

/** Прозрачная кнопка со стрелкой (не звезда). */
export function Oobe10Button({
  children,
  onClick,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-disabled={disabled}
      className={cn("oob10-btn", className)}
    >
      {children}
      <span className="oob10-btn-icon" aria-hidden>
        <ArrowRight className="h-4 w-4" strokeWidth={3} />
      </span>
    </button>
  );
}

/** Точки шагов сверху. */
export function Oobe10Steps({ step, total = 2 }: { step: number; total?: number }) {
  return (
    <div className="oob10-steps" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("oob10-step", i + 1 === step && "is-active")} />
      ))}
    </div>
  );
}
