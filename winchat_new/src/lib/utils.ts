import type { ChatDTO, MessageDTO, UserDTO } from "./types";

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

const pad = (n: number) => String(n).padStart(2, "0");

export function formatTime(iso: string) {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function isSameDay(a: string, b: string) {
  return sameDay(new Date(a), new Date(b));
}

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WEEK = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return "Сегодня";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return "Вчера";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : ""}`;
}

export function chatTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return formatTime(iso);
  const diff = (+now - +d) / 86400000;
  if (diff < 6) return WEEK[d.getDay()];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
}

export function lastSeenLabel(u: Pick<UserDTO, "online" | "lastSeenAt" | "isSystem">) {
  if (u.isSystem) return "официальный аккаунт";
  if (u.online) return "в сети";
  const d = new Date(u.lastSeenAt);
  const mins = Math.floor((Date.now() - +d) / 60000);
  if (mins < 1) return "был(а) только что";
  if (mins < 60) return `был(а) ${mins} мин. назад`;
  const now = new Date();
  if (sameDay(d, now)) return `был(а) сегодня в ${formatTime(u.lastSeenAt)}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return `был(а) вчера в ${formatTime(u.lastSeenAt)}`;
  return `был(а) ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function plural(n: number, forms: [string, string, string]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = [...parts[0]][0] ?? "?";
  const second = parts.length > 1 ? ([...parts[1]][0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function avatarGradient(seed: string) {
  const h = hashStr(seed) % 360;
  return `linear-gradient(135deg, hsl(${h} 82% 62%), hsl(${(h + 55) % 360} 78% 46%))`;
}

export function formatDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} КБ`;
  return `${(n / 1024 / 1024).toFixed(1)} МБ`;
}

export function messagePreview(m: MessageDTO | null, chat?: Pick<ChatDTO, "kind">, meId?: string): string {
  if (!m) return "Нет сообщений";
  if (m.deleted) return "Сообщение удалено";
  let t: string;
  switch (m.kind) {
    case "image":
      t = m.content ? `Фото · ${m.content}` : "Фото";
      break;
    case "video":
      t = m.content ? `Видео · ${m.content}` : "Видео";
      break;
    case "audio":
      t = `Голосовое · ${formatDuration(m.duration ?? 0)}`;
      break;
    case "file":
      t = m.mediaName ? `Файл · ${m.mediaName}` : "Файл";
      break;
    case "sticker":
      t = "Стикер";
      break;
    case "call": {
      const meta = m.meta as { video?: boolean; status?: string } | null;
      t = `${meta?.video ? "Видеозвонок" : "Аудиозвонок"}${meta?.status === "missed" ? " · пропущен" : meta?.status === "declined" ? " · отклонён" : ""}`;
      break;
    }
    default:
      t = (m.content ?? "").replace(/\s+/g, " ");
  }
  if (chat && (chat.kind === "group") && m.sender && m.sender.id !== meId) return `${m.sender.nickname.split(" ")[0]}: ${t}`;
  if (m.sender && m.sender.id === meId && chat?.kind !== "saved") return `Вы: ${t}`;
  return t;
}

export function sortChats(chats: ChatDTO[]) {
  return [...chats].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return +new Date(b.updatedAt) - +new Date(a.updatedAt);
  });
}

export function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function copyText(text: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const ta = document.createElement("textarea");
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
  return Promise.resolve();
}
