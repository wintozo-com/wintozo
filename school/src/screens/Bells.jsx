import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import Icon from "../components/Icons";
import BellStatus from "../components/BellStatus";
import {
  MONTHS_GEN,
  WEEKDAYS_FULL,
  WEEKDAYS_SHORT,
  addDays,
  fromISO,
  prettyDate,
  relativeLabel,
  weekDays,
  weekdayIndex,
} from "../lib/dates";
import { BELL_SECS, getBellState, mskParts, useNowMs } from "../lib/bells";

export default function Bells() {
  const { scheduleByDate } = useApp();
  const [date, setDate] = useState(() => mskParts().iso);

  // Живое состояние на сегодня (МСК) + уроки, реально стоящие сегодня
  const nowMs = useNowMs(1000);
  const mskIso = useMemo(() => mskParts(new Date(nowMs)).iso, [nowMs]);
  const todayLessonNos = useMemo(() => {
    const s = new Set();
    for (const r of scheduleByDate[mskIso] || []) {
      const n = Number(r.lesson_no);
      if (n >= 1 && n <= 7) s.add(n);
    }
    return [...s].sort((a, b) => a - b);
  }, [scheduleByDate, mskIso]);
  const bellState = useMemo(
    () => getBellState(new Date(nowMs), todayLessonNos),
    [nowMs, todayLessonNos]
  );

  // Выбранная дата: прошлое / сегодня / будущее относительно МСК
  const rows = scheduleByDate[date] || [];
  const byNo = useMemo(() => {
    const m = {};
    for (const r of rows) m[r.lesson_no] = r.subject;
    return m;
  }, [rows]);
  const nos = useMemo(
    () =>
      [...new Set(rows.map((r) => Number(r.lesson_no)).filter((n) => n >= 1 && n <= 7))].sort(
        (a, b) => a - b
      ),
    [rows]
  );
  const dayDiff = Math.round((fromISO(date).getTime() - fromISO(mskIso).getTime()) / 86400000);
  const dateMode = dayDiff > 0 ? "future" : dayDiff < 0 ? "past" : "live";
  const wd = weekdayIndex(date);
  // Выходной — только если на эту дату в расписании реально нет уроков.
  // Суббота с уроками (шестидневка) — обычный учебный день.
  const weekend = (wd === 0 || wd === 6) && rows.length === 0;
  const week = weekDays(date);

  const first = fromISO(week[0]);
  const last = fromISO(week[6]);
  const weekLabel =
    first.getMonth() === last.getMonth()
      ? `${first.getDate()} – ${last.getDate()} ${MONTHS_GEN[first.getMonth()]}`
      : `${first.getDate()} ${MONTHS_GEN[first.getMonth()].slice(0, 3)} – ${last.getDate()} ${MONTHS_GEN[last.getMonth()].slice(0, 3)}`;

  const listBells = nos.length ? BELL_SECS.filter((b) => nos.includes(b.n)) : BELL_SECS;

  const lessonState = (b) => {
    if (weekend) return { label: "выходной", cls: "bg-surface2 text-faint" };
    if (dateMode === "past") return { label: "прошёл", cls: "bg-surface2 text-faint" };
    if (dateMode === "future")
      return b.n === listBells[0].n
        ? { label: "первый", cls: "bg-a1/12 text-a1" }
        : { label: "впереди", cls: "bg-surface2 text-soft" };
    if (b.n === bellState.currentLessonNo && bellState.kind === "lesson")
      return { label: "сейчас идёт", cls: "grad-accent text-white" };
    if (b.n === bellState.nextLessonNo) return { label: "следующий", cls: "bg-a1/12 text-a1" };
    if (b.n < bellState.currentLessonNo || (b.n === bellState.currentLessonNo && bellState.kind !== "lesson"))
      return { label: "прошёл", cls: "bg-surface2 text-faint" };
    return { label: "впереди", cls: "bg-surface2 text-soft" };
  };

  return (
    <div className="pb-40">
      <header className="px-5 pt-6">
        <p className="text-sm font-bold text-soft">Время московское · следит за выбранной датой</p>
        <h1 className="font-display text-[1.9rem] leading-tight font-extrabold">
          <span className="text-grad">Звонки</span>
        </h1>
      </header>

      {/* Выбор даты: неделя */}
      <section className="card anim-rise mx-5 mt-4 p-3" style={{ "--d": "40ms" }}>
        <div className="flex items-center justify-between pb-2">
          <button onClick={() => setDate(addDays(date, -7))} aria-label="Предыдущая неделя" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-surface2 text-soft">
            <Icon name="chevL" size={18} />
          </button>
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold">{weekLabel}</span>
            {date !== mskIso ? (
              <button onClick={() => setDate(mskIso)} className="anim-pop rounded-full bg-a1/12 px-2.5 py-1 text-[11px] font-extrabold text-a1">
                Сегодня
              </button>
            ) : null}
          </div>
          <button onClick={() => setDate(addDays(date, 7))} aria-label="Следующая неделя" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-surface2 text-soft">
            <Icon name="chevR" size={18} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {week.map((d) => {
            const selected = d === date;
            const isToday = d === mskIso;
            const has = !!scheduleByDate[d];
            const dow = weekdayIndex(d);
            return (
              <button
                key={d}
                onClick={() => setDate(d)}
                className={`tap relative flex flex-col items-center rounded-2xl py-2 transition-all ${
                  selected ? "grad-accent text-white shadow-md" : isToday ? "bg-a1/10 text-a1" : "text-ink hover:bg-surface2"
                }`}
                style={selected ? { boxShadow: "0 10px 18px -8px color-mix(in srgb, var(--a1) 80%, transparent)" } : undefined}
              >
                <span className={`text-[10px] font-extrabold uppercase ${selected ? "text-white/80" : dow === 0 || dow === 6 ? "text-a2" : "text-faint"}`}>
                  {WEEKDAYS_SHORT[dow]}
                </span>
                <span className="font-display text-base font-bold">{fromISO(d).getDate()}</span>
                <span className={`mt-1 h-1.5 w-1.5 rounded-full ${has ? (selected ? "bg-white" : "bg-a2") : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
      </section>

      {/* Живая плашка выбранной даты */}
      <BellStatus
        state={bellState}
        byNo={byNo}
        dateMode={dateMode}
        daysAhead={dayDiff}
        dateText={relativeLabel(date)}
        selectedWeekend={weekend}
      />

      {/* Полный список звонков выбранного дня */}
      <section className="mt-6 px-5">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-bold">Все звонки</h3>
          <span className="text-xs font-extrabold text-soft">
            {relativeLabel(date)} · {prettyDate(date)}
          </span>
        </div>

        {weekend ? (
          <div className="card anim-rise flex flex-col items-center gap-2 px-6 py-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-a1/12 text-a1">
              <Icon name="sparkles" size={28} />
            </span>
            <h4 className="font-display text-lg font-bold">Выходной день</h4>
            <p className="max-w-xs text-sm font-semibold text-soft">
              {dateMode === "future"
                ? "На эту дату уроков не стоит — звонков нет. Если уроки добавят в расписание, они появятся здесь."
                : dateMode === "past"
                  ? "В этот день уроков не было."
                  : "Сегодня уроков нет — отдыхай и набирайся сил."}
            </p>
          </div>
        ) : (
        <div className="space-y-2">
          {listBells.map((b, i) => {
            const st = lessonState(b);
            const subject = byNo[b.n];
            const mins = Math.round((b.endSec - b.startSec) / 60);
            const breakAfter = listBells[i + 1]
              ? Math.round((listBells[i + 1].startSec - b.endSec) / 60)
              : 0;
            return (
              <div key={b.n}>
                <div className="card anim-rise flex items-center gap-3 p-3" style={{ "--d": `${i * 45}ms` }}>
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-base font-bold ${
                      st.label === "сейчас идёт" ? "bell-chip-now grad-accent text-white" : "bg-surface2 text-a1"
                    }`}
                  >
                    {b.n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[0.95rem] font-bold">
                      {subject || `Урок ${b.n}`}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-bold text-faint tabular-nums">
                      <Icon name="clock" size={12} stroke={2.4} /> {b.start}–{b.end} · {mins} мин
                    </span>
                  </span>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${st.cls}`}>
                    {st.label === "сейчас идёт" ? <span className="bell-live-dot" /> : null}
                    {st.label}
                  </span>
                </div>
                {breakAfter > 0 ? (
                  <div className="flex items-center gap-2 py-1.5 pl-8">
                    <span className="h-3 w-0.5 rounded-full bg-a1/25" />
                    <span className="text-[11px] font-extrabold tracking-wide text-faint uppercase tabular-nums">
                      перемена · {breakAfter} мин
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        )}
        <p className="pt-3 text-center text-xs font-bold text-faint">
          {WEEKDAYS_FULL[wd]} · звонки по московскому времени
        </p>
      </section>
    </div>
  );
}
