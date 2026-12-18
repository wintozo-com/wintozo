import Icon from "./Icons";
import { BELL_SECS as BELLS, formatClockDuration, formatHumanDuration } from "../lib/bells";

/**
 * Анимированная плашка звонков (время — Москва):
 * следит за ВЫБРАННОЙ датой в расписании.
 *  - сегодня: какой урок/перемена идёт сейчас, сколько осталось;
 *  - завтра/позже: «уроки ещё не начались», отсчёт до первого урока той даты;
 *  - прошлое: «уроки уже прошли».
 * + полоска звонков выбранного дня с состояниями уроков.
 *
 * byNo — предметы выбранной даты по номерам уроков ({1: "Математика", ...}).
 * dateMode: "live" | "future" | "past"; daysAhead — разница с сегодня (МСК).
 */
export default function BellStatus({
  state,
  byNo = {},
  dateMode = "live",
  daysAhead = 0,
  dateText = "",
  selectedWeekend = false,
}) {
  const {
    kind, clock, currentLessonNo, nextLessonNo,
    remainSec, totalSec, sinceSec, progress, seconds,
  } = state;

  const nos = Object.keys(byNo).map(Number).filter((n) => n >= 1 && n <= BELLS.length).sort((a, b) => a - b);
  const count = nos.length || state.lessonsCount || 0;
  const firstNo = nos[0] ?? nextLessonNo ?? 1;
  const lastNo = nos[nos.length - 1] ?? state.lastLessonNo ?? BELLS[BELLS.length - 1].n;
  const firstBell = BELLS[firstNo - 1];
  const lastBell = BELLS[lastNo - 1];
  const firstSubject = byNo[firstNo] || null;
  const lastSubject = byNo[lastNo] || null;

  // Выходной признаём только если на выбранную дату нет уроков:
  // суббота с уроками в расписании — обычный учебный день.
  const isWeekend = selectedWeekend && !nos.length;

  const curBell = currentLessonNo ? BELLS[currentLessonNo - 1] : null;
  const nextBell = nextLessonNo ? BELLS[nextLessonNo - 1] : null;
  const curSubject = currentLessonNo ? byNo[currentLessonNo] : null;
  const nextSubject = nextLessonNo ? byNo[nextLessonNo] : null;

  const whenText =
    daysAhead === 1 ? "Завтра" : daysAhead === 2 ? "Послезавтра" : daysAhead > 2 ? `Через ${daysAhead} дн.` : dateText;
  const agoText =
    daysAhead === -1 ? "Вчера" : daysAhead < -1 ? `${-daysAhead} дн. назад` : dateText;

  let view;
  let viewProgress = progress;

  if (isWeekend) {
    view = {
      icon: "sparkles",
      kicker: dateMode === "live" ? "Выходной" : `Выходной · ${dateMode === "future" ? whenText : agoText}`,
      title:
        dateMode === "live"
          ? "Сегодня без звонков"
          : dateMode === "future"
            ? `${whenText} без звонков`
            : "В тот день без звонков",
      detail:
        dateMode === "future"
          ? "На эту дату уроков не стоит — отдыхай."
          : dateMode === "past"
            ? "В этот день уроков не было."
            : "Уроков нет — отдыхай и набирайся сил.",
      big: null,
    };
    viewProgress = 0;
  } else if (dateMode === "future") {
    viewProgress = 0;
    if (!nos.length) {
      view = {
        icon: "calendar",
        kicker: `Уроки ещё не начались · ${whenText}`,
        title: "Расписания на эту дату пока нет",
        detail: "Когда добавят уроки — здесь появится первый звонок.",
        big: null,
        bigLabel: "",
      };
    } else {
      const untilFirst = Math.max(0, daysAhead * 86400 + firstBell.startSec - seconds);
      view = {
        icon: "sun",
        kicker: `Уроки ещё не начались · ${whenText}`,
        title: firstSubject ? `Первый урок — ${firstSubject}` : `Первый звонок в ${firstBell.start}`,
        detail: `До первого урока ${formatHumanDuration(untilFirst)} · урок №${firstNo} в ${firstBell.start} · уроков в этот день: ${count}`,
        big: formatClockDuration(untilFirst),
        bigLabel: "до первого урока",
      };
    }
  } else if (dateMode === "past") {
    viewProgress = 1;
    view = nos.length
      ? {
          icon: "check",
          kicker: `Уроки уже прошли · ${agoText}`,
          title: lastSubject ? `${lastSubject} — последний урок` : "Уроки на эту дату прошли",
          detail: `Урок №${lastNo} закончился в ${lastBell.end} · уроков было: ${count}`,
          big: null,
          bigLabel: "",
        }
      : {
          icon: "calendar",
          kicker: `Уроки уже прошли · ${agoText}`,
          title: "На эту дату уроков не было",
          detail: "Расписание на этот день отсутствует.",
          big: null,
          bigLabel: "",
        };
  } else if (kind === "lesson") {
    view = {
      icon: "bookopen",
      kicker: `Сейчас идёт урок ${currentLessonNo}`,
      title: curSubject || `Урок ${currentLessonNo}`,
      detail: `Осталось ${formatHumanDuration(remainSec)} · звонок в ${curBell.end} · урок длится ${Math.round(totalSec / 60)} мин`,
      big: formatClockDuration(remainSec),
      bigLabel: "до звонка",
    };
  } else if (kind === "break") {
    view = {
      icon: "clock",
      kicker: `Перемена после урока ${currentLessonNo}`,
      title: nextSubject ? `Дальше — ${nextSubject}` : `Дальше урок ${nextLessonNo}`,
      detail: `Следующий звонок в ${nextBell.start} · перемена ${Math.round(totalSec / 60)} мин`,
      big: formatClockDuration(remainSec),
      bigLabel: "до урока",
    };
  } else if (kind === "before") {
    view = {
      icon: "sun",
      kicker: "До уроков",
      title: nextSubject ? `Первый урок — ${nextSubject}` : `Первый звонок в ${nextBell.start}`,
      detail: "Уроки начнутся совсем скоро.",
      big: formatClockDuration(remainSec),
      bigLabel: "до урока",
    };
  } else {
    view = {
      icon: "check",
      kicker: "Уроки закончились",
      title: curSubject ? `${curSubject} — последний` : "Все звонки на сегодня прозвенели",
      detail: `Урок №${currentLessonNo} закончился в ${curBell.end} · уроков сегодня: ${count} · прошло ${formatHumanDuration(sinceSec)}`,
      big: null,
      bigLabel: "",
    };
  }

  // Показываем только уроки выбранной даты (если расписание загружено);
  // на выходном без уроков полоска звонков не нужна.
  const chipBells = isWeekend ? [] : nos.length ? BELLS.filter((b) => nos.includes(b.n)) : BELLS;

  const chipState = (b) => {
    if (isWeekend) return "todo";
    if (dateMode === "future") return b.n === firstNo && nos.length ? "next" : "todo";
    if (dateMode === "past") return "done";
    if (b.n === currentLessonNo && kind === "lesson") return "now";
    if (b.n < currentLessonNo || (b.n === currentLessonNo && kind !== "lesson")) return "done";
    if (b.n === nextLessonNo) return "next";
    return "todo";
  };

  return (
    <section className="card anim-rise mx-5 mt-4 p-4" aria-label="Расписание звонков">
      <div className="flex items-start gap-3">
        <span className="grad-accent relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
          <Icon name={view.icon} size={24} stroke={2.1} />
          {dateMode === "live" && !isWeekend && kind !== "after" ? (
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-a2 opacity-70" />
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-surface bg-a1" />
            </span>
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-[11px] font-extrabold tracking-wider text-a1 uppercase">{view.kicker}</p>
            <p className="shrink-0 text-[11px] font-bold text-faint tabular-nums">{clock} МСК</p>
          </div>
          <h3 className="mt-0.5 truncate font-display text-lg leading-tight font-extrabold">{view.title}</h3>
          <p className="mt-0.5 text-xs font-bold text-soft">{view.detail}</p>
        </div>
        {view.big ? (
          <div className="shrink-0 text-right">
            <div className="font-display text-[1.35rem] leading-none font-extrabold tabular-nums">{view.big}</div>
            <div className="mt-1 text-[10px] font-extrabold tracking-wide text-faint uppercase">{view.bigLabel}</div>
          </div>
        ) : null}
      </div>

      {/* Прогресс сегмента: урока / перемены; у будущих дат — пустой, у прошлых — полный */}
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface2">
        <div
          className="bell-progress grad-accent h-full rounded-full"
          style={{ width: `${Math.round(viewProgress * 100)}%`, transition: "width 1s linear" }}
        />
      </div>

      {/* Полоска звонков выбранного дня (на выходном без уроков не показываем) */}
      {chipBells.length ? (
      <div className="no-scrollbar -mx-1 mt-3 overflow-x-auto px-1 pt-0.5 pb-1">
        <div className="flex gap-2">
          {chipBells.map((b) => {
            const st = chipState(b);
            const subject = byNo[b.n];
            return (
              <div
                key={b.n}
                className={`relative w-[76px] shrink-0 rounded-2xl px-2 py-2 text-center ${
                  st === "now"
                    ? "bell-chip-now grad-accent text-white"
                    : st === "next"
                      ? "bg-a1/12 text-a1"
                      : st === "done"
                        ? "bg-surface2 text-faint"
                        : "bg-surface2 text-soft"
                }`}
                style={st === "now" ? { boxShadow: "0 12px 22px -12px color-mix(in srgb, var(--a1) 85%, transparent)" } : undefined}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className="font-display text-[13px] leading-none font-extrabold">
                    {st === "done" ? <Icon name="check" size={13} stroke={3} /> : b.n}
                  </span>
                  {st === "now" ? <span className="bell-live-dot" aria-label="сейчас" /> : null}
                </div>
                <div className="mt-1 text-[10px] leading-tight font-extrabold tabular-nums">
                  {b.start}–{b.end}
                </div>
                {subject ? (
                  <div className={`mt-0.5 truncate text-[9px] leading-tight font-bold ${st === "now" ? "text-white/85" : "text-faint"}`}>
                    {subject}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      ) : null}
    </section>
  );
}
