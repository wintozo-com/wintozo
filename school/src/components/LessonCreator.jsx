import { useState } from "react";
import { useApp } from "../context/AppContext";
import Icon from "./Icons";
import SubjectBadge from "./SubjectBadge";
import { toast } from "./Toast";
import { PALETTE, PALETTE_KEYS, PICKABLE_ICONS } from "../lib/subjects";

/* Создание собственного урока: название, иконка, цвет */
export default function LessonCreator({ onCreated }) {
  const { addLesson, lessons } = useApp();
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState("star");
  const [color, setColor] = useState("violet");
  const [busy, setBusy] = useState(false);

  const preview = { title, icon, from: PALETTE[color][0], to: PALETTE[color][1] };

  const submit = async (e) => {
    e?.preventDefault();
    const t = title.trim();
    if (t.length < 2) return toast.error("Название урока: минимум 2 буквы");
    if (lessons.some((l) => l.title.toLowerCase() === t.toLowerCase())) return toast.error("Такой урок уже есть");
    setBusy(true);
    try {
      await addLesson({ title: t, color, icon });
      toast.ok(`Урок «${t}» создан`);
      setTitle("");
      onCreated?.(t);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-[26px] bg-surface2 p-4">
      <div className="flex items-center gap-3">
        <SubjectBadge subject={preview} size={54} />
        <input
          className="field !bg-surface"
          placeholder="Название урока"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={30}
        />
      </div>

      <div>
        <div className="mb-2 text-[11px] font-extrabold tracking-wider text-faint uppercase">Иконка</div>
        <div className="grid grid-cols-6 gap-2">
          {PICKABLE_ICONS.map((ic) => (
            <button
              type="button"
              key={ic}
              onClick={() => setIcon(ic)}
              aria-label={ic}
              className={`tap flex aspect-square items-center justify-center rounded-2xl transition-all ${
                icon === ic ? "grad-accent text-white shadow-md" : "bg-surface text-soft"
              }`}
            >
              <Icon name={ic} size={22} />
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-2 text-[11px] font-extrabold tracking-wider text-faint uppercase">Цвет</div>
        <div className="flex flex-wrap gap-2.5">
          {PALETTE_KEYS.map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => setColor(k)}
              aria-label={k}
              className="tap relative flex h-9 w-9 items-center justify-center rounded-full text-white transition-transform"
              style={{
                backgroundImage: `linear-gradient(145deg, ${PALETTE[k][0]}, ${PALETTE[k][1]})`,
                transform: color === k ? "scale(1.15)" : undefined,
                boxShadow: color === k ? `0 0 0 3px var(--surface), 0 0 0 5px ${PALETTE[k][1]}` : undefined,
              }}
            >
              {color === k ? <Icon name="check" size={16} stroke={3} /> : null}
            </button>
          ))}
        </div>
      </div>

      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name="plus" size={20} />}
        Создать урок
      </button>
    </form>
  );
}
