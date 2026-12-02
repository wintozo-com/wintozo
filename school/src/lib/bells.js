// Расписание звонков.
// Время урока определяется его номером по порядку в дне (lesson_no).
// Чтобы поменять звонки — правь только этот массив (время в минутах от полуночи).

import { plural } from "./dates";

const at = (h, m = 0) => h * 60 + m;

export const BELLS = [
  { no: 1, start: at(8, 0), end: at(8, 45), break: 10 },
  { no: 2, start: at(8, 55), end: at(9, 40), break: 20 },
  { no: 3, start: at(10, 0), end: at(10, 45), break: 20 },
  { no: 4, start: at(11, 5), end: at(11, 50), break: 10 },
  { no: 5, start: at(12, 0), end: at(12, 45), break: 10 },
  { no: 6, start: at(12, 55), end: at(13, 40), break: 10 },
  { no: 7, start: at(13, 50), end: at(14, 35), break: 0 },
];

// 8:00
export const fmtBell = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
};

// Звонок по номеру урока (1..7). Для 8+ вернёт null — там время не задано.
export const bellFor = (no) => BELLS[no - 1] || null;

// 8:00 – 8:45 (или пустая строка, если для такого номера звонка нет)
export const lessonTime = (no) => {
  const b = bellFor(no);
  return b ? `${fmtBell(b.start)} – ${fmtBell(b.end)}` : "";
};

// Сколько минут перемена после урока no (0 — перемены нет)
export const breakMinutes = (no) => {
  const b = bellFor(no);
  return b ? b.break : 0;
};

// Перемена 10 минут
export const breakLabel = (no) => {
  const m = breakMinutes(no);
  return m ? `Перемена ${m} ${plural(m, "минута", "минуты", "минут")}` : "";
};

// Общий диапазон дня по количеству уроков: { from: "8:00", to: "14:35" }
export const dayRange = (count) => {
  if (!count) return null;
  const first = BELLS[0];
  const last = BELLS[Math.min(count, BELLS.length) - 1];
  if (!first || !last) return null;
  return { from: fmtBell(first.start), to: fmtBell(last.end) };
};

// Что сейчас по звонкам:
// { kind: "before" | "lesson" | "break" | "after", no?, until? }
// until — время (в минутах), когда закончится текущий урок/перемена.
export const bellStatus = (now = new Date()) => {
  const t = now.getHours() * 60 + now.getMinutes();
  const first = BELLS[0];
  const last = BELLS[BELLS.length - 1];

  if (t < first.start) return { kind: "before", until: first.start };

  for (const b of BELLS) {
    if (t >= b.start && t < b.end) return { kind: "lesson", no: b.no, until: b.end };
    if (b.break > 0 && t >= b.end && t < b.end + b.break) return { kind: "break", no: b.no, until: b.end + b.break };
  }

  return { kind: "after", until: last.end };
};

// Готовая подпись для интерфейса
export const statusText = (status) => {
  if (!status) return "";
  if (status.kind === "before") return `Занятия с ${fmtBell(status.until)}`;
  if (status.kind === "lesson") return `Сейчас ${status.no} урок · до ${fmtBell(status.until)}`;
  if (status.kind === "break") return `Перемена · до ${fmtBell(status.until)}`;
  return "Уроки на сегодня закончились";
};
