import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import Icon from "../components/Icons";
import SubjectBadge from "../components/SubjectBadge";
import HomeworkCard from "../components/HomeworkCard";
import DayEditor from "../components/DayEditor";
import LessonCreator from "../components/LessonCreator";
import { EmptyArt } from "../components/Art";
import { toast } from "../components/Toast";
import { useConfirm } from "../components/Confirm";
import { WEEKDAYS_FULL, WEEKDAYS_SHORT, fromISO, plural, prettyDate, relativeLabel, todayISO, weekdayIndex } from "../lib/dates";

function DayCard({ date, rows, index, onEdit, onDelete }) {
  const { subjectOf } = useApp();
  const rel = relativeLabel(date);
  const dow = weekdayIndex(date);
  return (
    <article className="card anim-rise p-4" style={{ "--d": `${Math.min(index, 8) * 45}ms` }}>
      <div className="flex items-center gap-3">
        <div className="grad-accent flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[20px] text-white">
          <span className="text-[10px] leading-none font-extrabold uppercase opacity-85">{WEEKDAYS_SHORT[dow]}</span>
          <span className="mt-0.5 font-display text-xl leading-none font-extrabold">{fromISO(date).getDate()}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-bold">{["Сегодня", "Завтра", "Вчера"].includes(rel) ? rel : WEEKDAYS_FULL[dow]}</div>
          <div className="text-xs font-bold text-soft">
            {prettyDate(date)} · {rows.length} {plural(rows.length, "урок", "урока", "уроков")}
          </div>
        </div>
        <button onClick={onEdit} aria-label="Редактировать день" className="tap flex h-10 w-10 items-center justify-center rounded-full bg-a1/12 text-a1">
          <Icon name="pencil" size={19} />
        </button>
        <button onClick={onDelete} aria-label="Удалить день" className="tap flex h-10 w-10 items-center justify-center rounded-full bg-danger/10 text-danger">
          <Icon name="trash" size={19} />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {rows.map((r, i) => (
          <span key={r.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface2 py-1 pr-3 pl-1 text-xs font-extrabold">
            <SubjectBadge subject={subjectOf(r.subject)} size={22} />
            <span className="text-faint">{i + 1}</span>
            {r.subject}
          </span>
        ))}
      </div>
    </article>
  );
}

export default function Admin({ onClose }) {
  const { session, scheduleByDate, homework, lessons, customRows, subjectOf, deleteDay, deleteHomework, clearHomework, deleteLesson } = useApp();
  const [tab, setTab] = useState("days");
  const [editor, setEditor] = useState(null);
  const [confirmNode, ask] = useConfirm();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const today = todayISO();
  const dates = useMemo(() => Object.keys(scheduleByDate).sort(), [scheduleByDate]);
  const upcomingDays = dates.filter((d) => d >= today);
  const pastDays = dates.filter((d) => d < today).reverse();

  const hwSorted = useMemo(
    () => [...homework].sort((a, b) => b.lesson_date.localeCompare(a.lesson_date) || new Date(b.created_at) - new Date(a.created_at)),
    [homework]
  );
  const pastHw = homework.filter((h) => h.lesson_date < today);

  const removeDay = async (date) => {
    const ok = await ask({ title: "Удалить день?", text: `${relativeLabel(date)}, ${prettyDate(date)} - все уроки этого дня пропадут из расписания.`, confirmLabel: "Удалить день" });
    if (!ok) return;
    try {
      await deleteDay(date);
      toast.ok("День удалён");
    } catch (e) {
      toast.error(e.message);
    }
  };

  const removeHw = async (hw) => {
    const ok = await ask({ title: "Удалить задание?", text: `${hw.subject}, автор: ${hw.author_name}`, confirmLabel: "Удалить" });
    if (!ok) return;
    try {
      await deleteHomework(hw.id);
      toast.ok("Задание удалено");
    } catch (e) {
      toast.error(e.message);
    }
  };

  const clearPast = async () => {
    const ok = await ask({
      title: "Очистить прошедшее ДЗ?",
      text: `Будет удалено ${pastHw.length} ${plural(pastHw.length, "задание", "задания", "заданий")} за прошедшие дни.`,
      confirmLabel: "Очистить",
    });
    if (!ok) return;
    try {
      await clearHomework(pastHw.map((h) => h.id));
      toast.ok("Старое ДЗ удалено");
    } catch (e) {
      toast.error(e.message);
    }
  };

  const removeLesson = async (l) => {
    const ok = await ask({ title: `Удалить урок «${l.title}»?`, text: "В уже составленных днях он останется, но больше не будет в списке для выбора.", confirmLabel: "Удалить" });
    if (!ok) return;
    try {
      await deleteLesson(l.id);
      toast.ok("Урок удалён");
    } catch (e) {
      toast.error(e.message);
    }
  };

  const TABS = [
    ["days", "Дни", "layers", dates.length],
    ["hw", "ДЗ", "homework", homework.length],
    ["lessons", "Уроки", "book", lessons.length],
  ];

  return (
    <div className="anim-fade fixed inset-0 z-[45] overflow-y-auto bg-bg">
      <div className="app-bg" />
      <div className="mx-auto min-h-full max-w-[460px] pb-16">
        <header className="glass sticky top-0 z-10 px-5 pt-5 pb-3">
          <div className="flex items-center gap-3">
            <button onClick={onClose} aria-label="Назад" className="tap flex h-11 w-11 items-center justify-center rounded-2xl bg-surface text-ink" style={{ boxShadow: "var(--shadow-card)" }}>
              <Icon name="chevL" size={22} />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 font-display text-lg leading-tight font-bold">
                <Icon name="shield" size={22} className="text-a1" /> Меню админа
              </h1>
              <p className="truncate text-xs font-bold text-soft">Привет, {session.name}! Здесь ты управляешь всем.</p>
            </div>
          </div>
          <div className="relative mt-4 grid grid-cols-3 rounded-[20px] bg-surface p-1.5" style={{ boxShadow: "var(--shadow-card)" }}>
            <span
              className="grad-accent absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-0.75rem)/3)] rounded-2xl transition-transform duration-300 ease-[cubic-bezier(0.3,1.2,0.5,1)]"
              style={{ transform: `translateX(${TABS.findIndex((t) => t[0] === tab) * 100}%)` }}
            />
            {TABS.map(([id, label, ic, n]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`relative z-10 flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[13px] font-extrabold transition-colors ${tab === id ? "text-white" : "text-soft"}`}
              >
                <Icon name={ic} size={16} className="shrink-0" /> {label}
                <span className={`rounded-full px-1.5 text-[10px] ${tab === id ? "bg-white/25" : "bg-surface2"}`}>{n}</span>
              </button>
            ))}
          </div>
        </header>

        <main key={tab} className="anim-fade space-y-4 px-5 pt-4">
          {/* ---------- Расписание ---------- */}
          {tab === "days" ? (
            <>
              <button onClick={() => setEditor({})} className="btn-primary w-full">
                <Icon name="plus" size={20} stroke={2.5} /> Создать день расписания
              </button>

              {dates.length === 0 ? (
                <div className="card px-6 py-8 text-center">
                  <EmptyArt className="mx-auto w-40" />
                  <p className="font-extrabold">Расписания пока нет</p>
                  <p className="text-sm font-semibold text-soft">Создай первый день: выбери дату и уроки.</p>
                </div>
              ) : null}

              {upcomingDays.length > 0 ? (
                <section className="space-y-3">
                  <h3 className="px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Предстоящие</h3>
                  {upcomingDays.map((d, i) => (
                    <DayCard key={d} date={d} rows={scheduleByDate[d]} index={i} onEdit={() => setEditor({ date: d })} onDelete={() => removeDay(d)} />
                  ))}
                </section>
              ) : null}

              {pastDays.length > 0 ? (
                <section className="space-y-3">
                  <h3 className="px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Прошедшие</h3>
                  {pastDays.map((d, i) => (
                    <DayCard key={d} date={d} rows={scheduleByDate[d]} index={i} onEdit={() => setEditor({ date: d })} onDelete={() => removeDay(d)} />
                  ))}
                </section>
              ) : null}
            </>
          ) : null}

          {/* ---------- Домашка ---------- */}
          {tab === "hw" ? (
            <>
              {pastHw.length > 0 ? (
                <button onClick={clearPast} className="btn-soft w-full !text-danger">
                  <Icon name="trash" size={19} /> Очистить прошедшее ({pastHw.length})
                </button>
              ) : null}
              {hwSorted.length === 0 ? (
                <div className="card px-6 py-8 text-center">
                  <EmptyArt className="mx-auto w-40" />
                  <p className="font-extrabold">Домашки нет</p>
                  <p className="text-sm font-semibold text-soft">Когда ученики добавят задания, они появятся здесь.</p>
                </div>
              ) : (
                hwSorted.map((hw, i) => <HomeworkCard key={hw.id} hw={hw} showDate index={i} onDelete={removeHw} />)
              )}
            </>
          ) : null}

          {/* ---------- Уроки ---------- */}
          {tab === "lessons" ? (
            <>
              <section>
                <h3 className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Создать свой урок</h3>
                <div className="card p-3">
                  <LessonCreator />
                </div>
              </section>
              <section className="space-y-2">
                <h3 className="px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Все уроки</h3>
                {lessons.map((l, i) => {
                  const custom = customRows.find((r) => r.id === l.id);
                  return (
                    <div key={l.id} className="card anim-rise flex items-center gap-3 p-3" style={{ "--d": `${Math.min(i, 10) * 30}ms` }}>
                      <SubjectBadge subject={subjectOf(l.title)} size={44} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-display text-sm font-bold">{l.title}</div>
                        <div className="text-xs font-bold text-soft">{custom ? "Создан тобой" : "Базовый урок"}</div>
                      </div>
                      {custom ? (
                        <button onClick={() => removeLesson(l)} aria-label="Удалить урок" className="tap flex h-10 w-10 items-center justify-center rounded-full bg-danger/10 text-danger">
                          <Icon name="trash" size={19} />
                        </button>
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center text-faint">
                          <Icon name="lock" size={18} />
                        </span>
                      )}
                    </div>
                  );
                })}
              </section>
            </>
          ) : null}
        </main>
      </div>

      <DayEditor open={!!editor} initialDate={editor?.date} onClose={() => setEditor(null)} />
      {confirmNode}
    </div>
  );
}
