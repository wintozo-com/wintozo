/**
 * Локальное состояние winchat_new, которому НЕ соответствует колонок/таблиц
 * в обычном WinChat: online-метки, last_read, muted/pinned, реакции,
 * журнал звонков и typing. Всё основное (профили, чаты, участники,
 * сообщения, сигнализация, медиа) хранится в Supabase обычного WinChat.
 */
import type { CallStatus } from "@/lib/types";

export const seenMap = new Map<string, Date>();
export const readMap = new Map<string, Date>();
export const prefsMap = new Map<string, { muted: boolean; pinned: boolean }>();
export const reactionsStore = new Map<string, { messageId: string; userId: string; key: string; createdAt: Date }>();
export const userPrefs = new Map<string, { oobeVersion: string | null; settings: Record<string, unknown> }>();

export interface CallState {
  id: string;
  chatId: string;
  callerId: string;
  calleeId: string;
  video: boolean;
  status: CallStatus;
  messageId: string | null;
  createdAt: Date;
  answeredAt: Date | null;
}
export const callsStore = new Map<string, CallState>();

type TypingMap = Map<string, Map<string, { nickname: string; until: number }>>;
const g = globalThis as typeof globalThis & { __wcTyping?: TypingMap };
export const typing: TypingMap = (g.__wcTyping ??= new Map());

export function setTyping(chatId: string, userId: string, nickname: string) {
  let m = typing.get(chatId);
  if (!m) typing.set(chatId, (m = new Map()));
  m.set(userId, { nickname, until: Date.now() + 4500 });
}

export function getTyping(chatId: string, exceptUserId: string) {
  const m = typing.get(chatId);
  if (!m) return [];
  const now = Date.now();
  const out: { userId: string; nickname: string }[] = [];
  for (const [uid, v] of m) {
    if (v.until < now) m.delete(uid);
    else if (uid !== exceptUserId) out.push({ userId: uid, nickname: v.nickname });
  }
  return out;
}

/* ---------- Сигналы звонков: UUID → числовой id для клиента ---------- */
const signalIds = new Map<string, number>();
let signalSeq = 0;
export function signalNumericId(uuid: string): number {
  let n = signalIds.get(uuid);
  if (!n) signalIds.set(uuid, (n = ++signalSeq));
  return n;
}

/* ---------- Служебная метка звонка в messages.content ---------- */
export const CALL_PREFIX = "\u200b[[wc-call]]";
export interface EncodedCall {
  dir: "out" | "in";
  kind: "voice" | "video";
  status: "completed" | "missed" | "declined" | "cancelled";
  duration: number;
  callId?: string;
  callerId?: string;
  video?: boolean;
}
export function encodeCallContent(e: EncodedCall): string {
  return CALL_PREFIX + JSON.stringify(e);
}
export function parseCallContent(content: string | null | undefined): EncodedCall | null {
  if (!content || !content.startsWith(CALL_PREFIX)) return null;
  try {
    return JSON.parse(content.slice(CALL_PREFIX.length)) as EncodedCall;
  } catch {
    return null;
  }
}
