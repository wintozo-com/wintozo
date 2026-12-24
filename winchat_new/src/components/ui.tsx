import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------- Toasts ---------- */
type ToastKind = "info" | "success" | "error";
type ToastItem = { id: number; msg: string; kind: ToastKind };
const ToastCtx = createContext<(msg: string, kind?: ToastKind) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const push = useCallback((msg: string, kind: ToastKind = "info") => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-3), { id, msg, kind }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="wc-toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cn("wc-toast wc-glass", t.kind)}>
            {t.kind === "success" ? <CheckCircle2 size={18} /> : t.kind === "error" ? <AlertCircle size={18} /> : <Info size={18} />}
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Portal ---------- */
export function Portal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  width = 480,
  className,
  sheet = false,
  hideHeader = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  width?: number;
  className?: string;
  sheet?: boolean;
  hideHeader?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <Portal>
      <div className="wc-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className={cn("wc-modal wc-glass", sheet && "sheet", className)} style={{ maxWidth: width }} role="dialog" aria-modal="true">
          {!hideHeader && (
            <div className="wc-modal-head">
              <h3>{title}</h3>
              <button className="wc-btn icon ghost sm" onClick={onClose} aria-label="Закрыть">
                <X size={18} />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </Portal>
  );
}

/* ---------- Switch ---------- */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={cn("wc-switch", checked && "on")} onClick={() => onChange(!checked)}>
      <i />
    </button>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="wc-spinner" style={{ width: size, height: size }} />;
}

/* ---------- Context menu ---------- */
export type MenuItem = { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; hidden?: boolean };

export function ContextMenu({
  x,
  y,
  items,
  onClose,
  top,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
  top?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y, ready: false });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 10;
    setPos({
      left: Math.max(pad, Math.min(x, window.innerWidth - r.width - pad)),
      top: Math.max(pad, Math.min(y, window.innerHeight - r.height - pad)),
      ready: true,
    });
  }, [x, y]);

  useEffect(() => {
    const close = () => onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [onClose]);

  return (
    <Portal>
      <div
        className="wc-menu-overlay"
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      >
        <div ref={ref} className="wc-menu wc-glass" style={{ left: pos.left, top: pos.top, opacity: pos.ready ? 1 : 0 }}>
          {top}
          {items
            .filter((i) => !i.hidden)
            .map((i) => (
              <button
                key={i.label}
                className={cn("wc-menu-item", i.danger && "danger")}
                onClick={() => {
                  onClose();
                  i.onClick();
                }}
              >
                {i.icon}
                <span>{i.label}</span>
              </button>
            ))}
        </div>
      </div>
    </Portal>
  );
}

/* ---------- Сегментный переключатель ---------- */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: ReactNode }[];
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="wc-seg" style={{ ["--n" as string]: options.length, ["--i" as string]: idx }}>
      <span className="wc-seg-thumb" />
      {options.map((o) => (
        <button key={o.value} type="button" className={cn(o.value === value && "on")} onClick={() => onChange(o.value)}>
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
