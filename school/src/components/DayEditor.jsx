import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import Sheet from "./Sheet";
import Icon from "./Icons";
import DateField from "./DateField";
import SubjectBadge from "./SubjectBadge";
import LessonCreator from "./LessonCreator";
import { toast } from "./Toast";
import { useConfirm } from "./Confirm";
import { addDays, todayISO, weekdayIndex } from "../lib/dates";
import { lessonTime } from "../lib/bells";

const MAX_LESSONS = 12;

function Inner({ initialDate, onClose }) {
  const { scheduleByDate, lessons, subjectOf, saveDay, deleteDay } = useApp();
  const [confirmNode, ask] = useConfirm();

  const startDate = useMemo(() => {
    if (initialDate) return initialDate;
    // первый свободный будний день, начиная с завтра
    let d = addDays(todayISO(), 1);
    for (let i = 0; i < 21; i++) {
      const wd = weekdayIndex(d);
      if (!scheduleByDate[d] && wd !== 0 && wd !== 6) return d;
      d = addDays(d, 1);
    }
    return addDays(todayISO(), 1);
  }, [initialDate, scheduleByDate]);

  const [date, setDate] = useState(startDate);
  const [picked, setPicked] = useState(() => (scheduleByDate[startDate] || []).map((r) => r.subject));
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  const existing = scheduleByDate[date];
  const marks = useMemo(() => new Set(Object.keys(scheduleByDate)), [scheduleByDate]);

  const changeDate = (d) => {
    setDate(d);
    setPicked((scheduleByDate[d] || []).map((r) => r.subject));
  };

  const add = (title) => {
    if (picked.length >= MAX_LESSONS) return toast.error(`Не больше ${MAX_LESSONS} уроков в день`);
    setPicked((p) => [...p, title]);
  };
  const remove = (i) => setPicked((p) => p.filter((_, idx) => idx !== i));
  const move = (i, dir) =>
    setPicked((p) => {
      const j = i + dir;
      if (j < 0 || j >= p.length) return p;
      const copy = [...p];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  const countOf = (t) => picked.filter((x) => x === t).length;

  const willDelete = picked.length === 0 && !!existing;

  const save = async () => {
    if (picked.length === 0 && !existing) return toast.error("Добавь хотя бы один урок");
    setBusy(true);
    try {
      await saveDay(date, picked);
      toast.ok(willDelete ? "День удалён из расписания" : existing ? "Расписание обновлено" : "День добавлен в расписание");
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };

  const removeDay = async () => {
    const ok = await ask({
      title: "Удалить весь день?",
      text: "Уроки этого дня исчезнут из расписания у всех.",
      confirmLabel: "Удалить день",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteDay(date);
      toast.ok("День удалён");
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={existing ? "Редактирование дня" : "Новый день"}
        subtitle="Выбери дату и собери уроки по порядку"
        footer={
          <div className="flex gap-3">
            {existing ? (
              <button onClick={removeDay} disabled={busy} aria-label="Удалить день" className="btn-soft !px-4 !text-danger">
                <Icon name="trash" size={22} />
              </button>
            ) : null}
            <button onClick={save} disabled={busy} className="btn-primary flex-1">
              {busy ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name={willDelete ? "trash" : "check"} size={20} stroke={2.4} />}
              {willDelete ? "Удалить день" : existing ? "Сохранить изменения" : "Создать день"}
            </button>
          </div>
        }
      >
        <div className="space-y-5 pt-1">
          <DateField label="Дата" value={date} onChange={changeDate} marks={marks} defaultOpen={!initialDate} closeOnPick />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-extrabold tracking-wider text-faint uppercase">Уроки дня</span>
              <span className="rounded-full bg-a1/10 px-2.5 py-0.5 text-xs font-extrabold text-a1">
                {picked.length}/{MAX_LESSONS}
              </span>
            </div>
            {picked.length === 0 ? (
              <div className="rounded-[22px] border-2 border-dashed border-line px-4 py-6 text-center text-sm font-bold text-soft">
                Пока пусто. Нажимай на уроки ниже, чтобы добавить их в день.
              </div>
            ) : (
              <ol className="space-y-2">
                {picked.map((t, i) => {
                  const s = subjectOf(t);
                  const time = lessonTime(i + 1);
                  return (
                    <li key={`${t}-${i}`} className="anim-pop flex items-center gap-3 rounded-[22px] bg-surface2 py-2 pr-2 pl-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface font-display text-xs font-bold text-a1">
                        {i + 1}
                      </span>
                      <SubjectBadge subject={s} size={38} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-extrabold">{t}</span>
                        {time ? (
                          <span className="flex items-center gap-1 text-[11px] font-extrabold text-soft">
                            <Icon name="clock" size={12} stroke={2.4} className="shrink-0" />
                            <span className="tabular-nums">{time}</span>
                          </span>
                        ) : (
                          <span className="block text-[11px] font-bold text-faint">звонка нет</span>
                        )}
                      </span>
                      <div className="flex shrink-0 items-center">
                        <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Выше" className="tap flex h-9 w-8 items-center justify-center text-soft disabled:opacity-25">
                          <Icon name="chevU" size={20} />
                        </button>
                        <button onClick={() => move(i, 1)} disabled={i === picked.length - 1} aria-label="Ниже" className="tap flex h-9 w-8 items-center justify-center text-soft disabled:opacity-25">
                          <Icon name="chevD" size={20} />
                        </button>
                        <button onClick={() => remove(i)} aria-label="Убрать урок" className="tap ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-danger/10 text-danger">
                          <Icon name="x" size={18} stroke={2.4} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div>
            <div className="mb-2 text-[11px] font-extrabold tracking-wider text-faint uppercase">Добавить урок</div>
            <div className="flex flex-wrap gap-2">
              {lessons.map((l) => {
                const s = subjectOf(l.title);
                const n = countOf(l.title);
                return (
                  <button
                    type="button"
                    key={l.id}
                    onClick={() => add(l.title)}
                    className="tap relative flex items-center gap-2 rounded-2xl border-2 border-line bg-surface py-1.5 pr-3.5 pl-1.5 text-sm font-extrabold text-ink"
                  >
                    <SubjectBadge subject={s} size={30} />
                    {l.title}
                    {n > 0 ? (
                      <span className="grad-accent absolute -top-2 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-black text-white">
                        {n}
                      </span>
                    ) : null}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="tap flex items-center gap-1.5 rounded-2xl border-2 border-dashed border-a1/50 bg-a1/5 px-3.5 py-2.5 text-sm font-extrabold text-a1"
              >
                <Icon name={creating ? "x" : "plus"} size={18} stroke={2.4} />
                {creating ? "Закрыть" : "Свой урок"}
              </button>
            </div>
          </div>

          {creating ? (
            <div className="anim-fade">
              <LessonCreator
                onCreated={(t) => {
                  add(t);
                  setCreating(false);
                }}
              />
            </div>
          ) : null}
        </div>
      </Sheet>
      {confirmNode}
    </>
  );
}

export default function DayEditor({ open, ...rest }) {
  return open ? <Inner {...rest} /> : null;
}
