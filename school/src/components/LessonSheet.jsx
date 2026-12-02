import { useState } from "react";
import { useApp } from "../context/AppContext";
import Sheet from "./Sheet";
import Icon from "./Icons";
import SubjectBadge from "./SubjectBadge";
import HomeworkCard from "./HomeworkCard";
import { EmptyArt } from "./Art";
import { toast } from "./Toast";
import { useConfirm } from "./Confirm";
import { fullDate, plural } from "../lib/dates";
import { lessonTime } from "../lib/bells";

function Inner({ date, subject, no, onClose }) {
  const { homework, subjectOf, addHomework, deleteHomework } = useApp();
  const [task, setTask] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmNode, ask] = useConfirm();

  const s = subjectOf(subject);
  const list = homework.filter((h) => h.lesson_date === date && h.subject === subject);

  const add = async () => {
    if (!task.trim()) return toast.error("Напиши, что задали");
    setBusy(true);
    try {
      await addHomework({ date, subject, task: task.trim() });
      setTask("");
      toast.ok("Домашка добавлена");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (hw) => {
    const ok = await ask({ title: "Удалить задание?", text: "Это действие нельзя отменить.", confirmLabel: "Удалить" });
    if (!ok) return;
    try {
      await deleteHomework(hw.id);
      toast.ok("Задание удалено");
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <>
      <Sheet open onClose={onClose} title={subject} subtitle={[fullDate(date), lessonTime(no)].filter(Boolean).join(" · ")}>
        <div
          className="relative overflow-hidden rounded-[26px] p-4 text-white"
          style={{ backgroundImage: `linear-gradient(135deg, ${s.from}, ${s.to})`, boxShadow: `0 18px 32px -18px ${s.to}` }}
        >
          <div className="absolute -top-8 -right-6 h-32 w-32 rounded-full bg-white/15" />
          <div className="absolute -right-2 -bottom-10 h-24 w-24 rounded-full bg-white/10" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-14 w-14 items-center justify-center rounded-[20px] bg-white/25 backdrop-blur">
              <Icon name={s.icon} size={30} stroke={2} />
            </span>
            <div>
              <div className="text-xs font-extrabold tracking-wider uppercase opacity-80">Домашнее задание</div>
              <div className="font-display text-lg font-bold">
                {list.length} {plural(list.length, "задание", "задания", "заданий")}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {list.length === 0 ? (
            <div className="py-3 text-center">
              <EmptyArt className="mx-auto w-40" />
              <p className="font-extrabold text-ink">Пока ничего не задали</p>
              <p className="text-sm font-semibold text-soft">Узнал задание? Добавь его для всех.</p>
            </div>
          ) : (
            list.map((hw, i) => <HomeworkCard key={hw.id} hw={hw} index={i} onDelete={remove} />)
          )}
        </div>

        <div className="mt-5 rounded-[26px] bg-surface2 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold">
            <SubjectBadge subject={s} size={28} /> Добавить задание
          </div>
          <textarea
            className="field min-h-24 resize-none !bg-surface"
            placeholder="Что задали по этому уроку?"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            maxLength={1000}
          />
          <button onClick={add} disabled={busy} className="btn-primary mt-3 w-full">
            {busy ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name="plus" size={20} />}
            Добавить
          </button>
        </div>
      </Sheet>
      {confirmNode}
    </>
  );
}

export default function LessonSheet({ date, subject, no, onClose }) {
  return subject ? <Inner key={`${date}-${subject}`} date={date} subject={subject} no={no} onClose={onClose} /> : null;
}
