/** Операции с чатами, участниками и сообщениями в таблицах обычного WinChat. */
import { randomInt } from "node:crypto";
import { HttpError } from "./core";
import { getTyping, setTyping } from "./state";
import { insertRows, selectRows, type Row } from "./supabase";

export type ChatRow = Row;
export const isStaff = (role: string) => role === "owner" || role === "admin";

/** Тип чата из строки public.chats (в БД это флаги is_group / is_channel / direct_key). */
export function chatKindOf(row: Row): "direct" | "group" | "channel" {
  if (row.direct_key) return "direct";
  return row.is_channel ? "channel" : "group";
}

/** Роль, которую ordinary WinChat ставит при добавлении в канал/группу. */
export const memberRoleFor = (kind: "direct" | "group" | "channel") => (kind === "channel" ? "subscriber" : "member");

/** Код приглашения в формате обычного WinChat (число 10000..330357). */
export const newInviteCode = () => String(randomInt(10_000, 330_358));

export async function getMembership(chatId: string, userId: string, token: string): Promise<{ chat: ChatRow; member: Row }> {
  const [member] = await selectRows<Row>("chat_members", { chat_id: `eq.${chatId}`, user_id: `eq.${userId}`, select: "*", limit: 1 }, token);
  if (!member) throw new HttpError(404, "Чат не найден");
  const [chat] = await selectRows<ChatRow>("chats", { id: `eq.${chatId}`, select: "*", limit: 1 }, token);
  if (!chat) throw new HttpError(404, "Чат не найден");
  return { chat, member };
}

/** Вставить сообщение в messages обычного WinChat (триггер touch_chat обновит chats.updated_at). */
export async function insertMessage(values: Row, token: string): Promise<Row> {
  const [row] = await insertRows<Row>("messages", values, token);
  return row;
}

/** Найти или создать личный чат по direct_key (1-в-1 с Messenger.tsx обычного WinChat). */
export async function findOrCreateDirect(a: string, b: string, token: string): Promise<string> {
  const key = [a, b].sort().join(":");
  const existing = await selectRows<Row>("chats", { direct_key: `eq.${key}`, select: "id", limit: 1 }, token);
  if (existing[0]) return String(existing[0].id);

  const [created] = await insertRows<Row>("chats", {
    direct_key: key,
    is_group: false,
    is_channel: false,
    created_by: a,
  }, token);
  const chatId = String(created.id);
  for (const uid of new Set([a, b])) {
    await insertRows("chat_members", { chat_id: chatId, user_id: uid, role: "member" }, token, { ignoreDuplicates: true });
  }
  return chatId;
}

export { getTyping, setTyping };
