import { useState } from "react";
import Icon from "./Icons";
import Calendar from "./Calendar";
import { fullDate } from "../lib/dates";

/* Поле выбора даты, раскрывающее красивый календарь */
export default function DateField({ value, onChange, marks, label = "Дата", defaultOpen = false, closeOnPick = false }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="tap flex w-full items-center gap-3 rounded-[22px] bg-surface2 px-3.5 py-3 text-left"
      >
        <span className="grad-accent flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white">
          <Icon name="calendar" size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-extrabold tracking-wider text-faint uppercase">{label}</span>
          <span className="block truncate font-extrabold text-ink">{fullDate(value)}</span>
        </span>
        <Icon name={open ? "chevU" : "chevD"} size={20} className="text-soft" />
      </button>
      {open ? (
        <div className="anim-fade mt-2">
          <Calendar
            value={value}
            marks={marks}
            onChange={(d) => {
              onChange(d);
              if (closeOnPick) setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
