import { useEffect, useState } from "react";
import Icon from "./Icons";
import { MONTHS_NOM, WEEKDAYS_MON_FIRST, fromISO, toISO, todayISO } from "../lib/dates";

/* Красивый календарь на месяц. marks - множество дат (ISO), где есть расписание */
export default function Calendar({ value, onChange, marks }) {
  const base = fromISO(value || todayISO());
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() });

  useEffect(() => {
    const d = fromISO(value || todayISO());
    setView({ y: d.getFullYear(), m: d.getMonth() });
  }, [value]);

  const first = new Date(view.y, view.m, 1);
  const shift = (first.getDay() + 6) % 7;
  const daysIn = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < shift; i++) cells.push(null);
  for (let d = 1; d <= daysIn; d++) cells.push(toISO(new Date(view.y, view.m, d)));

  const move = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  const today = todayISO();

  return (
    <div className="rounded-[26px] bg-surface2 p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <button type="button" onClick={() => move(-1)} aria-label="Предыдущий месяц" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-surface text-soft">
          <Icon name="chevL" size={18} />
        </button>
        <div className="font-display text-sm font-bold text-ink">
          {MONTHS_NOM[view.m]} <span className="text-soft">{view.y}</span>
        </div>
        <button type="button" onClick={() => move(1)} aria-label="Следующий месяц" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-surface text-soft">
          <Icon name="chevR" size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS_MON_FIRST.map((w, i) => (
          <div key={w} className={`pb-1 text-[11px] font-extrabold uppercase ${i > 4 ? "text-a2" : "text-faint"}`}>
            {w}
          </div>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <div key={`e${i}`} />;
          const selected = iso === value;
          const isToday = iso === today;
          const marked = marks?.has?.(iso);
          return (
            <button
              type="button"
              key={iso}
              onClick={() => onChange(iso)}
              className={`tap relative mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-2xl text-sm font-extrabold transition-colors ${
                selected ? "grad-accent text-white shadow-md" : isToday ? "bg-a1/15 text-a1" : "text-ink hover:bg-a1/10"
              }`}
            >
              {fromISO(iso).getDate()}
              {marked ? (
                <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected ? "bg-white" : "bg-a2"}`} />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
