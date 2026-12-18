import { useEffect, useState } from "react";
import Icon from "./Icons";

const listeners = new Set();
let counter = 0;

const emit = (msg, type) => {
  const t = { id: ++counter, msg, type };
  listeners.forEach((l) => l(t));
};

export const toast = {
  ok: (m) => emit(m, "ok"),
  error: (m) => emit(m, "error"),
  info: (m) => emit(m, "info"),
};

export function ToastHost() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const l = (t) => {
      setItems((s) => [...s.slice(-2), t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 3400);
    };
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div
          key={t.id}
          className="anim-pop glass pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-2xl border border-line px-4 py-3 text-sm font-bold text-ink"
          style={{ boxShadow: "var(--shadow-pop)" }}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${
              t.type === "error" ? "bg-danger" : t.type === "info" ? "bg-a1" : "bg-ok"
            }`}
          >
            <Icon name={t.type === "error" ? "alert" : t.type === "info" ? "info" : "check"} size={16} stroke={2.4} />
          </span>
          <span className="min-w-0">{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
