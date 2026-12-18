import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import Icon from "../components/Icons";
import HomeworkCard from "../components/HomeworkCard";
import HomeworkForm from "../components/HomeworkForm";
import SubjectBadge from "../components/SubjectBadge";
import { EmptyArt } from "../components/Art";
import { toast } from "../components/Toast";
import { useConfirm } from "../components/Confirm";
import { plural, prettyDate, relativeLabel, todayISO, WEEKDAYS_FULL, weekdayIndex } from "../lib/dates";

export default function Homework() {
  const { homework, subjectOf, deleteHomework, loaded, dataError, reload } = useApp();
  const [view, setView] = useState("upcoming");
  const [filter, setFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [confirmNode, ask] = useConfirm();

  const today = todayISO();
  const upcoming = useMemo(() => homework.filter((h) => h.lesson_date >= today), [homework, today]);
  const past = useMemo(() => homework.filter((h) => h.lesson_date < today), [homework, today]);
  const base = view === "upcoming" ? upcoming : past;

  const subjects = useMemo(() => [...new Set(base.map((h) => h.subject))], [base]);
  const activeFilter = filter !== "all" && !subjects.includes(filter) ? "all" : filter;

  const groups = useMemo(() => {
    const list = base.filter((h) => activeFilter === "all" || h.subject === activeFilter);
    const map = new Map();
    for (const h of list) {
      if (!map.has(h.lesson_date)) map.set(h.lesson_date, []);
      map.get(h.lesson_date).push(h);
    }
    const keys = [...map.keys()].sort();
    if (view === "past") keys.reverse();
    return keys.map((k) => ({ date: k, items: map.get(k) }));
  }, [base, activeFilter, view]);

  const remove = async (hw) => {
    const ok = await ask({ title: "Удалить задание?", text: `${hw.subject}: «${hw.task.slice(0, 60)}${hw.task.length > 60 ? "…" : ""}»`, confirmLabel: "Удалить" });
    if (!ok) return;
    try {
      await deleteHomework(hw.id);
      toast.ok("Задание удалено");
    } catch (e) {
      toast.error(e.message);
    }
  };

  let counter = 0;

  return (
    <div className="pb-44">
      <header className="px-5 pt-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-soft">Домашние задания</p>
            <h1 className="font-display text-[1.9rem] leading-tight font-extrabold">
              <span className="text-grad">Домашка</span>
            </h1>
          </div>
          <div className="grad-accent anim-pop flex h-14 min-w-14 flex-col items-center justify-center rounded-[20px] px-3 text-white shadow-lg">
            <span className="font-display text-lg leading-none font-extrabold">{upcoming.length}</span>
            <span className="mt-0.5 text-[10px] font-extrabold tracking-wide uppercase opacity-85">ждут</span>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 rounded-[20px] bg-surface p-1.5" style={{ boxShadow: "var(--shadow-card)" }}>
          <span
            className="grad-accent absolute top-1.5 bottom-1.5 left-1.5 w-[calc(50%-0.375rem)] rounded-2xl transition-transform duration-300 ease-[cubic-bezier(0.3,1.2,0.5,1)]"
            style={{ transform: `translateX(${view === "upcoming" ? 0 : 100}%)` }}
          />
          {[
            ["upcoming", "Предстоящие", upcoming.length],
            ["past", "Прошедшие", past.length],
          ].map(([id, label, n]) => (
            <button
              key={id}
              onClick={() => setView(id)}
              className={`relative z-10 flex items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-extrabold transition-colors ${view === id ? "text-white" : "text-soft"}`}
            >
              {label}
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${view === id ? "bg-white/25" : "bg-surface2"}`}>{n}</span>
            </button>
          ))}
        </div>
      </header>

      {subjects.length > 1 ? (
        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-5 pb-1">
          <button className="chip" data-on={activeFilter === "all"} onClick={() => setFilter("all")}>
            Все
          </button>
          {subjects.map((s) => (
            <button key={s} className="chip" data-on={activeFilter === s} onClick={() => setFilter(s)}>
              <SubjectBadge subject={subjectOf(s)} size={20} />
              {s}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-5 px-5">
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
              <div key={i} className="skeleton h-28" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="card anim-rise px-6 py-8 text-center">
            <EmptyArt className="mx-auto w-44" />
            <h4 className="font-display text-lg font-bold">{view === "upcoming" ? "Домашки нет" : "Здесь пусто"}</h4>
            <p className="mx-auto mt-1 max-w-xs text-sm font-semibold text-soft">
              {view === "upcoming" ? "Пока ничего не задано. Узнал новое задание? Добавь его!" : "Прошедших заданий пока нет."}
            </p>
            {view === "upcoming" ? (
              <button onClick={() => setFormOpen(true)} className="btn-primary mt-5">
                <Icon name="plus" size={20} /> Добавить ДЗ
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((g) => (
              <section key={g.date}>
                <div className="mb-2.5 flex items-baseline justify-between">
                  <h3 className="font-display text-base font-bold">
                    {relativeLabel(g.date)}
                    <span className="ml-2 text-sm font-bold text-soft">
                      {["Сегодня", "Завтра", "Вчера"].includes(relativeLabel(g.date)) ? `${WEEKDAYS_FULL[weekdayIndex(g.date)]}, ` : ""}
                      {prettyDate(g.date)}
                    </span>
                  </h3>
                  <span className="text-xs font-extrabold text-faint">
                    {g.items.length} {plural(g.items.length, "задание", "задания", "заданий")}
                  </span>
                </div>
                <div className="space-y-3">
                  {g.items.map((hw) => (
                    <HomeworkCard key={hw.id} hw={hw} index={counter++} onDelete={remove} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Кнопка добавления */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[104px] z-30 flex justify-center">
        <div className="flex w-full max-w-[460px] justify-end px-5">
          <button
            onClick={() => setFormOpen(true)}
            className="btn-primary tap pointer-events-auto !rounded-[22px] !px-5 !py-4"
            style={{ boxShadow: "0 18px 34px -12px color-mix(in srgb, var(--a1) 90%, transparent)" }}
          >
            <Icon name="plus" size={22} stroke={2.6} /> Добавить
          </button>
        </div>
      </div>

      <HomeworkForm open={formOpen} onClose={() => setFormOpen(false)} />
      {confirmNode}
    </div>
  );
}
