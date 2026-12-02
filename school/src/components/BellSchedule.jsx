import { useState } from "react";
import Icon from "./Icons";
import { BELLS, breakLabel, dayRange, fmtBell, statusText } from "../lib/bells";

export default function BellSchedule({ live = null }) {
  const [open, setOpen] = useState(true);
  const full = dayRange(BELLS.length);

  return (
    <section className="card anim-rise mx-5 mt-4 overflow-hidden" style={{ "--d": "120ms" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="tap flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-a1/12 text-a1">
          <Icon name="clock" size={20} stroke={2.1} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-sm font-bold">Расписание звонков</span>
          <span className="block truncate text-xs font-bold text-soft">
            {live ? statusText(live) : `С ${full.from} до ${full.to}`}
          </span>
        </span>
        <span className={`text-soft transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
          <Icon name="chevD" size={18} />
        </span>
      </button>

      {open ? (
        <ol className="anim-fade px-3 pb-3">
          {BELLS.map((b) => {
            const isLesson = live?.kind === "lesson" && live.no === b.no;
            const isBreak = live?.kind === "break" && live.no === b.no;
            return (
              <li key={b.no}>
                <div className={`flex items-center gap-3 rounded-2xl px-3 py-1.5 ${isLesson ? "bg-a1/10" : ""}`}>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold ${
                      isLesson ? "bg-a1 text-white" : "bg-surface2 text-soft"
                    }`}
                  >
                    {b.no}
                  </span>
                  <span className={`font-display text-sm font-bold tabular-nums ${isLesson ? "text-a1" : "text-ink"}`}>
                    {fmtBell(b.start)} – {fmtBell(b.end)}
                  </span>
                  {isLesson ? (
                    <span className="ml-auto rounded-full bg-a1/15 px-2 py-0.5 text-[10px] font-black tracking-wide text-a1 uppercase">
                      сейчас
                    </span>
                  ) : null}
                </div>
                {b.break > 0 ? (
                  <div
                    className={`flex items-center gap-2 py-0.5 pl-12 text-[11px] font-extrabold ${
                      isBreak ? "text-a1" : "text-faint"
                    }`}
                  >
                    <span className={`h-px w-4 rounded ${isBreak ? "bg-a1/40" : "bg-line"}`} />
                    {breakLabel(b.no)}
                    {isBreak ? (
                      <span className="rounded-full bg-a1/15 px-1.5 py-px text-[10px] font-black tracking-wide uppercase">
                        сейчас
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
