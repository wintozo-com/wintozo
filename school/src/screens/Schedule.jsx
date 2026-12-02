import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import Icon from "../components/Icons";
import SubjectBadge, { Avatar } from "../components/SubjectBadge";
import { EmptyArt, HeroArt } from "../components/Art";
import LessonSheet from "../components/LessonSheet";
import DayEditor from "../components/DayEditor";
import BellSchedule from "../components/BellSchedule";
import { bellStatus, breakLabel, breakMinutes, dayRange, lessonTime, statusText } from "../lib/bells";
import {
  MONTHS_GEN,
  WEEKDAYS_FULL,
  WEEKDAYS_SHORT,
  addDays,
  fromISO,
  plural,
  prettyDate,
  relativeLabel,
  todayISO,
  weekDays,
  weekdayIndex,
} from "../lib/dates";

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Доброе утро";
  if (h >= 12 && h < 18) return "Добрый день";
  if (h >= 18 && h < 23) return "Добрый вечер";
  return "Доброй ночи";
}

export default function Schedule({ onOpenAdmin }) {
  const { session, isAdmin, scheduleByDate, homework, subjectOf, loaded, dataError, reload } = useApp();
  const [date, setDate] = useState(todayISO());
  const [lesson, setLesson] = useState(null);
  const [editor, setEditor] = useState(null);
  const [now, setNow] = useState(() => new Date());

  // Раз в полминуты обновляем «сейчас идёт ...», чтобы подсказка была живой
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const today = todayISO();
  const rows = scheduleByDate[date] || [];
  const week = weekDays(date);
  const wd = weekdayIndex(date);
  const weekend = wd === 0 || wd === 6;
  const range = dayRange(rows.length);

  // Текущий урок/перемена — только для сегодняшнего дня и только если такой урок есть
  const live = useMemo(() => {
    if (!rows.length || date !== today) return null;
    const st = bellStatus(now);
    if (st.kind === "lesson" && st.no > rows.length) return null;
    if (st.kind === "break" && st.no >= rows.length) return null;
    return st;
  }, [rows.length, date, today, now]);

  const hwCount = useMemo(() => {
    const m = {};
    for (const h of homework) {
      const k = `${h.lesson_date}|${h.subject}`;
      m[k] = (m[k] || 0) + 1;
    }
    return m;
  }, [homework]);

  const dayHw = rows.reduce((sum, r) => sum + (hwCount[`${date}|${r.subject}`] || 0), 0);

  const first = fromISO(week[0]);
  const last = fromISO(week[6]);
  const weekLabel =
    first.getMonth() === last.getMonth()
      ? `${first.getDate()} – ${last.getDate()} ${MONTHS_GEN[last.getMonth()]}`
      : `${first.getDate()} ${MONTHS_GEN[first.getMonth()].slice(0, 3)} – ${last.getDate()} ${MONTHS_GEN[last.getMonth()].slice(0, 3)}`;

  return (
    <div className="pb-40">
      {/* Шапка */}
      <header className="flex items-center gap-3 px-5 pt-6">
        <Avatar name={session.name} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-soft">{greeting()}</p>
          <h1 className="truncate font-display text-xl leading-tight font-bold">{session.name}</h1>
        </div>
        {isAdmin ? (
          <button
            onClick={onOpenAdmin}
            aria-label="Меню админа"
            className="tap grad-accent flex h-12 items-center gap-2 rounded-2xl px-4 text-sm font-extrabold text-white shadow-lg"
            style={{ boxShadow: "0 12px 22px -10px color-mix(in srgb, var(--a1) 80%, transparent)" }}
          >
            <Icon name="shield" size={20} /> Админ
          </button>
        ) : null}
      </header>

      {/* Большая карточка дня */}
      <section
        key={date}
        className="grad-accent anim-rise relative mx-5 mt-5 overflow-hidden rounded-[34px] p-5 text-white"
        style={{ boxShadow: "0 28px 50px -24px color-mix(in srgb, var(--a1) 85%, transparent)" }}
      >
        <HeroArt className="anim-float pointer-events-none absolute -top-3 -right-6 w-48" />
        <div className="relative max-w-[62%]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold tracking-wide uppercase backdrop-blur">
            <Icon name="clock" size={14} stroke={2.4} /> {relativeLabel(date)}
          </span>
          <h2 className="mt-3 font-display text-[1.75rem] leading-tight font-extrabold">{prettyDate(date)}</h2>
          <p className="font-bold text-white/80">{WEEKDAYS_FULL[wd]}</p>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-white/20 px-3 py-2 text-sm font-extrabold backdrop-blur">
            <Icon name="book" size={17} /> {rows.length} {plural(rows.length, "урок", "урока", "уроков")}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-white/20 px-3 py-2 text-sm font-extrabold backdrop-blur">
            <Icon name="homework" size={17} /> ДЗ: {dayHw}
          </span>
          {range ? (
            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-white/20 px-3 py-2 text-sm font-extrabold tabular-nums backdrop-blur">
              <Icon name="clock" size={17} /> {range.from}–{range.to}
            </span>
          ) : null}
          {isAdmin ? (
            <button
              onClick={() => setEditor({ date })}
              className="tap ml-auto inline-flex items-center gap-1.5 rounded-2xl bg-white px-3.5 py-2 text-sm font-extrabold text-a1"
            >
              <Icon name={rows.length ? "pencil" : "plus"} size={17} stroke={2.3} />
              {rows.length ? "Править" : "Создать"}
            </button>
          ) : null}
        </div>
      </section>

      {/* Неделя */}
      <section className="card anim-rise mx-5 mt-4 p-3" style={{ "--d": "80ms" }}>
        <div className="flex items-center justify-between pb-2">
          <button onClick={() => setDate(addDays(date, -7))} aria-label="Предыдущая неделя" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-surface2 text-soft">
            <Icon name="chevL" size={18} />
          </button>
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold">{weekLabel}</span>
            {date !== today ? (
              <button onClick={() => setDate(today)} className="anim-pop rounded-full bg-a1/12 px-2.5 py-1 text-[11px] font-extrabold text-a1">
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
            const isToday = d === today;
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

      {/* Уроки */}
      <section className="mt-6 px-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">Уроки</h3>
          {live ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-a1/12 px-2.5 py-1 text-[11px] font-extrabold text-a1">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-a1" />
              {statusText(live)}
            </span>
          ) : rows.length > 0 ? (
            <span className="text-xs font-extrabold text-soft">Нажми на урок, чтобы увидеть ДЗ</span>
          ) : null}
        </div>

        {dataError ? (
          <div className="card flex flex-col items-center gap-3 p-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
              <Icon name="wifiOff" size={28} />
            </span>
            <p className="text-sm font-bold text-soft">{dataError}</p>
            <button onClick={reload} className="btn-soft">
              <Icon name="refresh" size={18} /> Повторить
            </button>
          </div>
        ) : !loaded ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-[88px]" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="card anim-rise px-6 py-7 text-center">
            <EmptyArt className="mx-auto w-44" mood={weekend ? "happy" : "calm"} />
            <h4 className="font-display text-lg font-bold">{weekend ? "Выходной!" : "Уроков нет"}</h4>
            <p className="mx-auto mt-1 max-w-xs text-sm font-semibold text-soft">
              {weekend ? "Отдыхай, гуляй и набирайся сил." : "На этот день расписание ещё не добавлено."}
            </p>
            {isAdmin ? (
              <button onClick={() => setEditor({ date })} className="btn-primary mt-5">
                <Icon name="plus" size={20} /> Составить расписание
              </button>
            ) : null}
          </div>
        ) : (
          <ol>
            {rows.map((r, i) => {
              const s = subjectOf(r.subject);
              const n = hwCount[`${date}|${r.subject}`] || 0;
              const no = i + 1;
              const time = lessonTime(no);
              const isCurrent = live?.kind === "lesson" && live.no === no;
              const onBreak = live?.kind === "break" && live.no === no;
              const hasBreak = no < rows.length && breakMinutes(no) > 0;
              return (
                <li key={r.id} className="anim-rise" style={{ "--d": `${i * 55}ms` }}>
                  <div className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-display text-sm font-bold ${
                          isCurrent ? "border-a1/60 bg-a1/10 text-a1" : "border-line bg-surface text-a1 shadow-sm"
                        }`}
                      >
                        {no}
                      </span>
                      {i < rows.length - 1 ? <span className="mt-1.5 w-0.5 flex-1 rounded-full bg-gradient-to-b from-a1/35 to-a1/5" /> : null}
                    </div>
                    <button
                      onClick={() => setLesson({ date, subject: r.subject, no })}
                      className="card tap flex min-w-0 flex-1 items-center gap-3 p-3 text-left"
                      style={
                        isCurrent
                          ? {
                              borderColor: "color-mix(in srgb, var(--a1) 45%, transparent)",
                              boxShadow: "var(--shadow-card), 0 0 0 2px color-mix(in srgb, var(--a1) 22%, transparent)",
                            }
                          : undefined
                      }
                    >
                      <SubjectBadge subject={s} size={54} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-[0.95rem] font-bold">{r.subject}</span>
                        {time ? (
                          <span className="mt-0.5 flex items-center gap-1 text-xs font-extrabold text-soft">
                            <Icon name="clock" size={13} stroke={2.2} className="shrink-0" />
                            <span className="tabular-nums">{time}</span>
                            {isCurrent ? (
                              <span className="ml-1 rounded-full bg-a1/15 px-1.5 py-px text-[10px] font-black tracking-wide text-a1 uppercase">
                                сейчас
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                        {n > 0 ? (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-a1/12 px-2.5 py-0.5 text-xs font-extrabold text-a1">
                            <Icon name="homework" size={14} stroke={2.2} /> ДЗ: {n}
                          </span>
                        ) : (
                          <span className="mt-1 block text-xs font-bold text-faint">Домашки пока нет</span>
                        )}
                      </span>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface2 text-soft">
                        <Icon name={n > 0 ? "chevR" : "plus"} size={18} stroke={2.2} />
                      </span>
                    </button>
                  </div>
                  {hasBreak ? (
                    <div className="flex items-center gap-2 py-2 pl-12">
                      <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${onBreak ? "text-a1" : "text-faint"}`}>
                        <Icon name="clock" size={12} stroke={2.4} />
                        {breakLabel(no)}
                        {onBreak ? (
                          <span className="rounded-full bg-a1/15 px-1.5 py-px text-[10px] font-black tracking-wide uppercase">
                            сейчас
                          </span>
                        ) : null}
                      </span>
                      <span className={`h-px flex-1 ${onBreak ? "bg-a1/25" : "bg-line"}`} />
                    </div>
                  ) : i < rows.length - 1 ? (
                    <div className="h-3" />
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <BellSchedule live={live} />

      <LessonSheet date={lesson?.date} subject={lesson?.subject} no={lesson?.no} onClose={() => setLesson(null)} />
      <DayEditor open={!!editor} initialDate={editor?.date} onClose={() => setEditor(null)} />
    </div>
  );
}
