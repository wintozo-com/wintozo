/**
 * Журнал звонков winchat_new.
 *
 * Сигнализация WebRTC и события звонков идут через сервер звонков обычного
 * WinChat (public.call_signals), а событие в чат пишется обычным сообщением
 * со служебной меткой (src/lib/callMessages.ts обычного WinChat).
 */
import type { CallDTO, CallStatus, SignalDTO } from "@/lib/types";
import { toUserRow } from "./core";
import { userDTO } from "./dto";
import { callsStore, encodeCallContent, signalNumericId, type CallState } from "./state";
export { callsStore } from "./state";
import {
  deleteCallSignals,
  insertCallSignal,
  selectCallSignals,
  selectRows,
  updateRows,
  type CallSignalRow,
  type Row,
} from "./supabase";

const EVENT_TO_KIND: Record<string, SignalDTO["kind"]> = {
  call_offer: "offer",
  call_answer: "answer",
  call_candidate: "ice",
};

/** Строка call_signals → сигнал WebRTC для клиента. */
export function signalRowToDTO(row: CallSignalRow): SignalDTO | null {
  const kind = EVENT_TO_KIND[row.event];
  if (!kind) return null;
  const payload = kind === "ice" ? JSON.stringify(row.candidate ?? {}) : String(row.sdp ?? "");
  if (!payload || payload === "{}") return null;
  return { id: signalNumericId(row.id), callId: String(row.call_id), kind, payload };
}

const FALLBACK_PEER = {
  id: "",
  username: "unknown",
  nickname: "Удалённый аккаунт",
  bio: null,
  avatar_url: null,
  verified: false,
  winpass: null,
  banned_at: null,
  created_at: new Date().toISOString(),
};

export async function callDTO(c: CallState, meId: string, token: string): Promise<CallDTO> {
  const peerId = c.callerId === meId ? c.calleeId : c.callerId;
  const [peer] = await selectRows<Row>("profiles", { id: `eq.${peerId}`, select: "*", limit: 1 }, token);
  return {
    id: c.id,
    chatId: c.chatId,
    callerId: c.callerId,
    calleeId: c.calleeId,
    video: c.video,
    status: c.status,
    peer: userDTO(peer ? toUserRow(peer) : { ...FALLBACK_PEER, id: peerId }),
    createdAt: c.createdAt.toISOString(),
    answeredAt: c.answeredAt?.toISOString() ?? null,
  };
}

/** Обновить служебное сообщение-плашку звонка в messages. */
export async function setCallMessage(c: CallState, status: CallStatus, duration = 0, token?: string) {
  if (!c.messageId || !token) return;
  const [m] = await selectRows<Row>("messages", { id: `eq.${c.messageId}`, select: "*", limit: 1 }, token);
  if (!m) return;
  const content = encodeCallContent({
    dir: "out",
    kind: c.video ? "video" : "voice",
    status: status === "ended" ? "completed" : (status as "missed" | "declined" | "cancelled"),
    duration,
    callId: c.id,
    callerId: c.callerId,
    video: c.video,
  });
  try {
    await updateRows("messages", { content }, `id=eq.${c.messageId}`, token);
  } catch {
    /* RLS не разрешает менять чужое сообщение — плашка останется в исходном состоянии */
  }
}

export async function finishCall(c: CallState, status: "ended" | "missed" | "declined", token?: string) {
  if (c.status === "ended" || c.status === "missed" || c.status === "declined") return;
  const duration = c.answeredAt ? Math.max(0, Math.round((Date.now() - c.answeredAt.getTime()) / 1000)) : 0;
  c.status = status;
  await setCallMessage(c, status, duration, token);
  void insertCallSignal({
    chat_id: c.chatId,
    event: "call_end",
    call_id: c.id,
    from_user: c.calleeId,
    to_user: c.callerId,
    reason: status === "declined" ? "decline" : "end",
  }).catch(() => undefined);
}

/** Звонки без ответа дольше 60 секунд считаются пропущенными. */
export async function expireStaleCalls(userId: string, token: string) {
  const cutoff = Date.now() - 60_000;
  for (const c of callsOfUser(userId)) {
    if (c.status === "ringing" && c.createdAt.getTime() < cutoff) await finishCall(c, "missed", token);
  }
}

export function callsOfUser(userId: string): CallState[] {
  return [...callsStore.values()].filter((c) => c.callerId === userId || c.calleeId === userId);
}

export function activeCallsOf(userIds: string[]): CallState[] {
  const set = new Set(userIds);
  return [...callsStore.values()].filter(
    (c) => (c.status === "ringing" || c.status === "active") && (set.has(c.callerId) || set.has(c.calleeId)),
  );
}

/** Сигналы звонка, адресованные пользователю после курсора. */
export async function readCallSignals(callId: string, toUser: string, afterId: number): Promise<SignalDTO[]> {
  const rows = await selectCallSignals({
    select: "*",
    call_id: `eq.${callId}`,
    to_user: `eq.${toUser}`,
    order: "created_at.asc",
    limit: 100,
  });
  return rows.map(signalRowToDTO).filter((s): s is SignalDTO => !!s && s.id > afterId);
}

/** Очистить сигналы звонка (после завершения). */
export async function purgeCallSignals(callId: string) {
  try {
    await deleteCallSignals({ call_id: `eq.${callId}` });
  } catch {
    /* мусор не критичен */
  }
}
