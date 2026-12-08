/**
 * Журнал звонков внутри чата.
 *
 * Отдельной таблицы для истории звонков нет, поэтому событие звонка хранится
 * обычным сообщением со служебной меткой в `content`. Метка невидима в UI:
 * ChatView и список чатов распознают её и рисуют красивую плашку с иконкой.
 */
import { formatDuration } from "./utils";

export type CallLogKind = "voice" | "video";

/** Результат звонка с точки зрения отправителя сообщения (инициатора). */
export type CallLogStatus = "completed" | "missed" | "declined" | "cancelled";

export interface CallLogEntry {
  /** Направление относительно отправителя: out — он звонил, in — ему звонили. */
  dir: "out" | "in";
  kind: CallLogKind;
  status: CallLogStatus;
  /** Длительность разговора в секундах (0 — не соединились). */
  duration: number;
}

const CALL_PREFIX = "\u200b[[wc-call]]";

/** Сериализовать событие звонка в content сообщения. */
export function encodeCallContent(entry: CallLogEntry): string {
  return CALL_PREFIX + JSON.stringify(entry);
}

/** Распознать сообщение-событие звонка. */
export function parseCallContent(content: string | null | undefined): CallLogEntry | null {
  if (!content || !content.startsWith(CALL_PREFIX)) return null;
  try {
    const raw = JSON.parse(content.slice(CALL_PREFIX.length)) as Partial<CallLogEntry>;
    if (raw.dir !== "out" && raw.dir !== "in") return null;
    if (raw.kind !== "voice" && raw.kind !== "video") return null;
    if (
      raw.status !== "completed" &&
      raw.status !== "missed" &&
      raw.status !== "declined" &&
      raw.status !== "cancelled"
    ) {
      return null;
    }
    return {
      dir: raw.dir,
      kind: raw.kind,
      status: raw.status,
      duration: Number.isFinite(raw.duration) ? Math.max(0, Number(raw.duration)) : 0,
    };
  } catch {
    return null;
  }
}

export type CallLogDirection = "out" | "in";

export interface CallLogView {
  direction: CallLogDirection;
  /** Иконка: missed (перечёркнутая трубка), out, in, completed, off. */
  icon: "missed" | "out" | "in" | "completed" | "off";
  title: string;
  duration: number;
  kind: CallLogKind;
}

/** Как событие выглядит для конкретного зрителя (own — сообщение отправлено им). */
export function callLogView(entry: CallLogEntry, own: boolean): CallLogView {
  const direction: CallLogDirection = own
    ? entry.dir
    : entry.dir === "out"
      ? "in"
      : "out";

  let icon: CallLogView["icon"];
  let title: string;

  if (entry.status === "completed") {
    icon = direction === "out" ? "out" : "in";
    title = direction === "out" ? "Исходящий звонок" : "Входящий звонок";
  } else if (entry.status === "missed") {
    if (direction === "in") {
      icon = "missed";
      title = "Пропущенный вызов";
    } else {
      icon = "out";
      title = "Нет ответа";
    }
  } else if (entry.status === "declined") {
    icon = "off";
    title = direction === "out" ? "Вызов отклонён" : "Отклонённый вызов";
  } else {
    icon = "off";
    title = direction === "out" ? "Исходящий вызов отменён" : "Отменённый вызов";
  }

  return {
    direction,
    icon,
    title,
    duration: entry.status === "completed" ? entry.duration : 0,
    kind: entry.kind,
  };
}

/** Короткая строка для списка чатов / уведомления. */
export function callLogPreview(entry: CallLogEntry, own: boolean): string {
  const view = callLogView(entry, own);
  const suffix = view.duration > 0 ? ` · ${formatDuration(view.duration)}` : "";
  return `${view.title}${suffix}`;
}
