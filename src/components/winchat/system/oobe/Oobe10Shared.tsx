import type { ReactNode } from "react";
import { ArrowRight, Crown, Mic, ShieldCheck } from "lucide-react";
import { cn } from "../../../../utils/cn";

/**
 * Сцена WinChat 10: светлая аврора, мягкие цветные поля, тонкая сетка
 * и две световые ленты. Всё декоративное, без текста.
 */
export function Oobe10Aurora() {
  return (
    <div className="wx10-aurora" aria-hidden>
      <span className="wx10-orb is-1" />
      <span className="wx10-orb is-2" />
      <span className="wx10-orb is-3" />
      <span className="wx10-orb is-4" />
      <span className="wx10-grid" />
      <span className="wx10-ribbon is-1" />
      <span className="wx10-ribbon is-2" />
      <span className="wx10-vignette" />
    </div>
  );
}

/** Декоративное окно мессенджера — стеклянная витрина героя. */
function Oobe10Showcase() {
  return (
    <div className="wx10-visual" aria-hidden>
      <span className="wx10-halo" />
      <span className="wx10-ring is-1" />
      <span className="wx10-ring is-2" />

      <div className="wx10-window">
        <span className="wx10-window-shine" />
        <div className="wx10-windowbar">
          <span className="wx10-wdots">
            <i />
            <i />
            <i />
          </span>
          <span className="wx10-wbrand">
            <img src="/logo.jpg" alt="" />
            <b>WinChat</b>
          </span>
          <span className="wx10-wpill">10</span>
        </div>

        <div className="wx10-wbody">
          <aside className="wx10-wrail">
            <span className="wx10-wavatar is-logo">
              <img src="/logo.jpg" alt="" />
            </span>
            <span className="wx10-wavatar is-a" />
            <span className="wx10-wavatar is-b" />
            <span className="wx10-wavatar is-c" />
            <span className="wx10-wavatar is-d" />
          </aside>

          <div className="wx10-wchat">
            <div className="wx10-wchathead">
              <span className="wx10-wavatar is-e" />
              <span className="wx10-wheadlines">
                <i />
                <i />
              </span>
            </div>

            <div className="wx10-wbubbles">
              <span className="wx10-bubble is-other" />
              <span className="wx10-bubble is-own" />
              <span className="wx10-bubble is-other is-mid" />
              <span className="wx10-wphoto" />
              <span className="wx10-bubble is-own is-wide" />
            </div>

            <div className="wx10-wcomposer">
              <span className="wx10-wplus" />
              <span className="wx10-winput" />
              <span className="wx10-wmic">
                <Mic className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
            </div>
          </div>
        </div>
      </div>

      <span className="wx10-float is-crown">
        <Crown className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="wx10-float is-shield">
        <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="wx10-float is-logo">
        <img src="/logo.jpg" alt="" />
      </span>
    </div>
  );
}

/**
 * Новый герой: логотип и заголовок слева, стеклянная витрина справа.
 * Дочерние элементы — текст и кнопка (тексты сохраняются как есть).
 */
export function Oobe10Hero({
  install = false,
  children,
}: {
  install?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="wx10-hero">
      <div className="wx10-hero-head">
        <span className="wx10-kicker">
          <span className="wx10-kicker-logo">
            <img src="/logo.jpg" alt="" />
          </span>
          WinChat <b>10</b>
        </span>
        <h1 className="wx10-display">
          <span className="wx10-wordmark">WinChat</span>
          <em>{install ? "10" : "Glass"}</em>
        </h1>
      </div>

      <Oobe10Showcase />

      <div className="wx10-hero-body">{children}</div>
    </section>
  );
}

/** Крупная стеклянная кнопка со стрелкой. */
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
      className={cn("wx10-btn", className)}
    >
      <span className="wx10-btn-label">{children}</span>
      <span className="wx10-btn-icon" aria-hidden>
        <ArrowRight className="h-5 w-5" strokeWidth={2.8} />
      </span>
    </button>
  );
}

/** Верхний стеклянный индикатор шагов. */
export function Oobe10Steps({ step, total = 2 }: { step: number; total?: number }) {
  return (
    <div className="wx10-steps" aria-hidden>
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        return (
          <span
            key={i}
            className={cn(
              "wx10-step",
              n === step && "is-active",
              n < step && "is-done"
            )}
          >
            <i className="wx10-step-dot" />
            <em>{String(n).padStart(2, "0")}</em>
          </span>
        );
      })}
    </div>
  );
}
