import { useApp } from "../context/AppContext";
import Icon from "./Icons";
import SubjectBadge, { Avatar } from "./SubjectBadge";
import { prettyDate, timeAgo } from "../lib/dates";

/* Карточка домашнего задания */
export default function HomeworkCard({ hw, showDate = false, onDelete, index = 0 }) {
  const { subjectOf, session, isAdmin } = useApp();
  const subject = subjectOf(hw.subject);
  const canDelete = isAdmin || (session && hw.author_id === session.id);

  return (
    <article className="card anim-rise p-4" style={{ "--d": `${Math.min(index, 8) * 45}ms` }}>
      <div className="flex items-start gap-3">
        <SubjectBadge subject={subject} size={46} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate font-display text-[0.88rem] font-bold text-ink">{hw.subject}</h3>
            {showDate ? (
              <span className="shrink-0 rounded-full bg-a1/10 px-2.5 py-1 text-[11px] font-extrabold text-a1">
                {prettyDate(hw.lesson_date)}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-[0.95rem] font-semibold break-words whitespace-pre-wrap text-ink/90">{hw.task}</p>
          <div className="mt-3 flex items-center gap-2 text-xs font-bold text-soft">
            <Avatar name={hw.author_name || "?"} size={22} />
            <span className="truncate">{hw.author_name}</span>
            <span className="text-faint">·</span>
            <span className="shrink-0">{timeAgo(hw.created_at)}</span>
            {canDelete ? (
              <button
                onClick={() => onDelete?.(hw)}
                aria-label="Удалить домашнее задание"
                className="tap ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger"
              >
                <Icon name="trash" size={18} />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
