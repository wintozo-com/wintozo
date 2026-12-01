import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import Sheet from "./Sheet";
import Icon from "./Icons";
import DateField from "./DateField";
import SubjectBadge from "./SubjectBadge";
import { toast } from "./Toast";
import { addDays, todayISO } from "../lib/dates";

function Inner({ onClose, initialDate, initialSubject }) {
  const { scheduleByDate, lessons, subjectOf, addHomework } = useApp();

  const startDate = useMemo(() => {
    if (initialDate) return initialDate;
    const today = todayISO();
    const upcoming = Object.keys(scheduleByDate)
      .filter((d) => d >= today)
      .sort();
    return upcoming[0] || addDays(today, 1);
  }, [initialDate, scheduleByDate]);

  const [date, setDate] = useState(startDate);
  const [subject, setSubject] = useState(initialSubject || "");
  const [task, setTask] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const marks = useMemo(() => new Set(Object.keys(scheduleByDate)), [scheduleByDate]);

  const dayTitles = useMemo(() => {
    const seen = new Set();
    return (scheduleByDate[date] || []).map((r) => r.subject).filter((t) => (seen.has(t) ? false : seen.add(t)));
  }, [scheduleByDate, date]);

  const hasDay = dayTitles.length > 0;
  const options = hasDay && !showAll ? dayTitles : lessons.map((l) => l.title);

  const submit = async () => {
    if (!subject) return toast.error("Выбери урок");
    if (!task.trim()) return toast.error("Напиши, что задали");
    setBusy(true);
    try {
      await addHomework({ date, subject, task: task.trim() });
      toast.ok("Домашка добавлена");
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Новое домашнее задание"
      subtitle="Выбери урок и напиши, что задали"
      footer={
        <button onClick={submit} disabled={busy} className="btn-primary w-full">
          {busy ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name="check" size={20} stroke={2.4} />}
          Добавить ДЗ
        </button>
      }
    >
      <div className="space-y-5 pt-1">
        <DateField label="К уроку на дату" value={date} onChange={setDate} marks={marks} closeOnPick />

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-extrabold tracking-wider text-faint uppercase">Урок</span>
            {hasDay ? (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs font-extrabold text-a1">
                {showAll ? "Только из расписания" : "Показать все уроки"}
              </button>
            ) : (
              <span className="text-xs font-bold text-soft">На эту дату нет расписания</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {options.map((t) => {
              const s = subjectOf(t);
              const on = subject === t;
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => setSubject(t)}
                  className={`tap flex items-center gap-2 rounded-2xl border-2 py-1.5 pr-3.5 pl-1.5 text-sm font-extrabold transition-all ${
                    on ? "border-transparent bg-surface2 text-ink" : "border-line bg-surface text-soft"
                  }`}
                  style={on ? { boxShadow: `0 0 0 2.5px ${s.to}` } : undefined}
                >
                  <SubjectBadge subject={s} size={30} />
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <span className="mb-2 block text-[11px] font-extrabold tracking-wider text-faint uppercase">Что задали</span>
          <textarea
            className="field min-h-28 resize-none"
            placeholder="Например: параграф 12, упражнения 3 и 4"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            maxLength={1000}
          />
          <span className="mt-1 block text-right text-xs font-bold text-faint">{task.length}/1000</span>
        </label>
      </div>
    </Sheet>
  );
}

export default function HomeworkForm({ open, ...rest }) {
  return open ? <Inner {...rest} /> : null;
}
