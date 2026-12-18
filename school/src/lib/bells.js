import { useEffect, useState } from "react";

/**
 * Расписание звонков (МСК, Europe/Moscow).
 * Время между уроками — перемена; после 7-го урока — уроки закончились.
 */
export const BELLS = [
  { n: 1, start: "08:00", end: "08:45" },
  { n: 2, start: "08:55", end: "09:40" },
  { n: 3, start: "10:00", end: "10:45" },
  { n: 4, start: "11:05", end: "11:50" },
  { n: 5, start: "12:00", end: "12:45" },
  { n: 6, start: "12:55", end: "13:40" },
  { n: 7, start: "13:50", end: "14:30" },
];

const pad = (n) => String(n).padStart(2, "0");
const toSec = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 3600 + m * 60;
};

export const BELL_SECS = BELLS.map((b) => ({ ...b, startSec: toSec(b.start), endSec: toSec(b.end) }));

export function bellOfLesson(no) {
  return BELLS[no - 1] || null;
}

/** Текущее время в Москве независимо от часового пояса устройства. */
export function mskParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || "0";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const second = Number(get("second"));
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    iso: `${year}-${pad(month)}-${pad(day)}`,
    seconds: hour * 3600 + minute * 60 + second,
    clock: `${pad(hour)}:${pad(minute)}:${pad(second)}`,
  };
}

/**
 * Состояние звонков на момент date:
 * kind: "before" | "lesson" | "break" | "after"
 * currentLessonNo — урок сейчас (или только что закончившийся на перемене),
 * nextLessonNo — ближайший следующий урок.
 *
 * lessonNos — номера уроков, которые сегодня реально стоят в расписании.
 * Если переданы, «конец уроков» наступает после последнего из них
 * (например, после 5-го в 12:45), а не после 7-го звонка таблицы.
 * Без lessonNos — fallback на все 7 звонков.
 */
export function getBellState(date = new Date(), lessonNos = null) {
  const p = mskParts(date);
  const t = p.seconds;
  const wanted = new Set((lessonNos || []).map(Number).filter((n) => n >= 1 && n <= BELLS.length));
  const list = wanted.size ? BELL_SECS.filter((b) => wanted.has(b.n)) : BELL_SECS;
  const first = list[0];
  const last = list[list.length - 1];

  let kind;
  let currentLessonNo = null;
  let nextLessonNo = null;
  let segStart;
  let segEnd;

  if (t < first.startSec) {
    kind = "before";
    nextLessonNo = first.n;
    segStart = 7 * 3600; // плашка «разгорается» с семи утра
    segEnd = first.startSec;
  } else if (t >= last.endSec) {
    kind = "after";
    currentLessonNo = last.n;
    segStart = last.endSec;
    segEnd = last.endSec + 3600;
  } else {
    const li = list.findIndex((b) => t >= b.startSec && t < b.endSec);
    if (li >= 0) {
      kind = "lesson";
      currentLessonNo = list[li].n;
      nextLessonNo = list[li + 1]?.n ?? null;
      segStart = list[li].startSec;
      segEnd = list[li].endSec;
    } else {
      const bi = list.findIndex((b, i) => i < list.length - 1 && t >= b.endSec && t < list[i + 1].startSec);
      kind = "break";
      currentLessonNo = list[bi].n;
      nextLessonNo = list[bi + 1].n;
      segStart = list[bi].endSec;
      segEnd = list[bi + 1].startSec;
    }
  }

  const totalSec = Math.max(1, segEnd - segStart);
  const elapsedSec = Math.min(Math.max(0, t - segStart), totalSec);
  const remainSec = Math.max(0, segEnd - t);
  return {
    ...p,
    kind,
    currentLessonNo,
    nextLessonNo,
    lastLessonNo: last.n,
    lessonsCount: list.length,
    hasSchedule: wanted.size > 0,
    segStart,
    segEnd,
    totalSec,
    elapsedSec,
    remainSec,
    sinceSec: kind === "after" ? t - last.endSec : 0,
    progress: kind === "after" ? 1 : Math.min(1, Math.max(0, elapsedSec / totalSec)),
    weekend: p.weekday === 0 || p.weekday === 6,
  };
}

/** 3723 -> "1:02:03", 754 -> "12:34" */
export function formatClockDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}

/** 3723 -> "1 ч 2 мин", 754 -> "13 мин", 40 -> "40 сек" */
export function formatHumanDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `${s} сек`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm ? `${h} ч ${mm} мин` : `${h} ч`;
}

/** Живые «тики» для плашки звонков. */
export function useNowMs(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
