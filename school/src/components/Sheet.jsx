import { useEffect } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icons";

/* Нижняя шторка - основной вид модальных окон */
export default function Sheet({ open, onClose, title, subtitle, children, footer, z = 50 }) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 flex items-end justify-center" style={{ zIndex: z }}>
      <div className="anim-fade absolute inset-0 bg-[#120c33]/55 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="sheet-panel anim-sheet relative flex max-h-[92dvh] w-full max-w-[460px] flex-col rounded-t-[34px] bg-surface sm:mb-6 sm:rounded-b-[34px]"
        style={{ boxShadow: "var(--shadow-pop)" }}
      >
        <div className="flex justify-center pt-3">
          <span className="h-1.5 w-11 rounded-full bg-ink/15" />
        </div>
        <div className="flex items-start gap-3 px-6 pt-3 pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[1.05rem] leading-snug font-bold text-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm font-semibold text-soft">{subtitle}</p> : null}
          </div>
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="tap flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface2 text-soft hover:text-ink"
          >
            <Icon name="x" size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
        {footer ? <div className="safe-bottom border-t border-line px-6 pt-4">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}
