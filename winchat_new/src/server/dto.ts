/** DTO-конвертация строк таблиц обычного WinChat в контракт winchat_new. */
import type { ChatDTO, MeDTO, MessageDTO, MessageKind, UserDTO } from "@/lib/types";
import { seenMap, readMap, prefsMap, reactionsStore, parseCallContent } from "./state";
import { selectRows, type Row } from "./supabase";
import { userPrefs } from "./state";
import { toUserRow, type UserRow } from "./core";

const ONLINE_MS = 45_000;

/** В ordinary WinChat в полях *_url / avatar_url хранятся публичные URL или локальные токены стикеров. */
export const mediaUrl = (v: string | null | undefined): string | null => (v ? String(v) : null);

export function userDTO(u: UserRow): UserDTO {
  return {
    id: u.id,
    username: u.username,
    nickname: u.nickname,
    bio: u.bio,
    avatarUrl: mediaUrl(u.avatar_url),
    verified: u.verified,
    isSystem: u.username.toLowerCase() === "winchat" || u.username.toLowerCase() === "admin",
    online: u.username.toLowerCase() === "winchat" || Date.now() - (seenMap.get(u.id)?.getTime() ?? 0) < ONLINE_MS,
    lastSeenAt: (seenMap.get(u.id) ?? new Date(u.created_at)).toISOString(),
  };
}

export function meDTO(u: UserRow): MeDTO {
  const extra = userPrefs.get(u.id);
  return {
    ...userDTO(u),
    oobeVersion: extra?.oobeVersion ?? null,
    settings: extra?.settings ?? {},
    createdAt: u.created_at,
  };
}

export function previewText(kind: string, content: string | null): string {
  switch (kind as MessageKind) {
    case "image":
      return content ? `Фото · ${content}` : "Фото";
    case "audio":
      return "Голосовое сообщение";
    case "video":
      return content ? `Видео · ${content}` : "Видео";
    case "file":
      return content ? `Файл · ${content}` : "Файл";
    case "sticker":
      return "Стикер";
    case "call":
      return "Звонок";
    default:
      return (content ?? "").slice(0, 140);
  }
}

const mimeOf = (url: string | null): { mime: string | null; name: string | null; size: number | null } => {
  if (!url) return { mime: null, name: null, size: null };
  try {
    const pathname = new URL(url).pathname;
    const name = decodeURIComponent(pathname.split("/").pop() ?? "") || null;
    const ext = (name?.split(".").pop() ?? "").toLowerCase();
    const map: Record<string, string> = {
      jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
      mp3: "audio/mpeg", ogg: "audio/ogg", webm: "video/webm", mp4: "video/mp4",
      pdf: "application/pdf", txt: "text/plain", zip: "application/zip",
    };
    return { mime: map[ext] ?? null, name, size: null };
  } catch {
    return { mime: null, name: null, size: null };
  }
};

export function rowToMessageDTO(r: Row, userMap: Map<string, UserRow>, meId: string): MessageDTO {
  const content = (r.content as string | null) ?? null;
  const call = parseCallContent(content);
  const stickerUrl = mediaUrl(r.sticker_url as string | null);
  const imageUrl = mediaUrl(r.image_url as string | null);
  const audioUrl = mediaUrl(r.audio_url as string | null);
  const videoUrl = mediaUrl(r.video_url as string | null);
  let kind: MessageKind = "text";
  let media: string | null = null;
  let duration: number | null = null;
  let stickerId: string | null = null;
  let meta: Record<string, unknown> | null = null;

  if (stickerUrl) {
    kind = "sticker";
    stickerId = stickerUrl;
  } else if (imageUrl) {
    kind = "image";
    media = imageUrl;
  } else if (audioUrl) {
    kind = "audio";
    media = audioUrl;
    duration = (r.audio_duration as number | null) ?? null;
  } else if (videoUrl) {
    kind = "video";
    media = videoUrl;
    duration = (r.video_duration as number | null) ?? null;
  } else if (call) {
    kind = "call";
    meta = {
      callId: call.callId ?? "",
      video: !!call.video,
      status: call.status === "completed" ? "ended" : call.status,
      duration: call.duration ?? 0,
      callerId: call.callerId ?? r.sender_id ?? "",
    };
  }

  const senderId = r.sender_id ? String(r.sender_id) : null;
  const s = senderId ? userMap.get(senderId) : undefined;
  const md = mimeOf(media);
  const editedAt = (r.edited_at as string | null) ?? null;
  const createdAt = String(r.created_at ?? new Date().toISOString());

  const reactMap = new Map<string, { count: number; mine: boolean }>();
  for (const react of reactionsStore.values()) {
    if (react.messageId !== String(r.id)) continue;
    const cur = reactMap.get(react.key) ?? { count: 0, mine: false };
    cur.count += 1;
    if (react.userId === meId) cur.mine = true;
    reactMap.set(react.key, cur);
  }

  return {
    id: String(r.id),
    chatId: String(r.chat_id),
    kind,
    content,
    sender: s
      ? { id: s.id, nickname: s.nickname, username: s.username, avatarUrl: mediaUrl(s.avatar_url), verified: s.verified }
      : null,
    mediaUrl: media,
    mediaMime: md.mime,
    mediaName: md.name,
    mediaSize: md.size,
    duration,
    stickerId,
    reply: null,
    forwardedFrom: null,
    meta,
    reactions: [...reactMap.entries()].map(([key, v]) => ({ key, count: v.count, mine: v.mine })),
    editedAt,
    createdAt,
    updatedAt: editedAt ?? createdAt,
    deleted: false,
  };
}

export async function messageDTOs(rows: Row[], meId: string, token: string): Promise<MessageDTO[]> {
  if (!rows.length) return [];
  const senderIds = [...new Set(rows.map((r) => (r.sender_id ? String(r.sender_id) : "")).filter(Boolean))];
  const profiles = senderIds.length
    ? await selectRows<Row>("profiles", `select=*&id=in.(${senderIds.join(",")})`, token)
    : [];
  const userMap = new Map(profiles.map((p) => [String(p.id), toUserRow(p)]));
  return rows.map((r) => rowToMessageDTO(r, userMap, meId));
}

/* ============================================================ */
/*  Список чатов                                                 */
/* ============================================================ */

const chatKind = (row: Row): ChatDTO["kind"] =>
  row.direct_key ? "direct" : row.is_channel ? "channel" : "group";

export async function chatDTOs(meId: string, token: string, onlyIds?: string[]): Promise<ChatDTO[]> {
  const memQuery: Record<string, string> = { select: "chat_id,user_id,role,joined_at", user_id: `eq.${meId}` };
  if (onlyIds?.length) memQuery.chat_id = `in.(${onlyIds.join(",")})`;
  const mem = await selectRows<Row>("chat_members", memQuery, token);
  if (!mem.length) return [];
  const ids = [...new Set(mem.map((m) => String(m.chat_id)))];
  const inIds = `in.(${ids.join(",")})`;

  const [chatRows, allMembers, recent] = await Promise.all([
    selectRows<Row>("chats", { select: "*", id: inIds }, token),
    selectRows<Row>("chat_members", { select: "chat_id,user_id,role,joined_at", chat_id: inIds, limit: 3000 }, token),
    selectRows<Row>("messages", { select: "*", chat_id: inIds, order: "created_at.desc", limit: 1000 }, token),
  ]);

  const chatMap = new Map(chatRows.map((c) => [String(c.id), c]));
  const myMembership = new Map(mem.map((m) => [String(m.chat_id), m]));
  const memberCounts = new Map<string, number>();
  for (const m of allMembers) {
    const k = String(m.chat_id);
    memberCounts.set(k, (memberCounts.get(k) ?? 0) + 1);
  }

  const lastMap = new Map<string, Row>();
  const unreadMap = new Map<string, number>();
  const lastRead = new Map<string, Date>();
  for (const m of mem) {
    const k = `${m.chat_id}:${m.user_id}`;
    lastRead.set(String(m.chat_id), readMap.get(k) ?? new Date(0));
  }
  for (const msg of recent) {
    const cid = String(msg.chat_id);
    if (!lastMap.has(cid)) lastMap.set(cid, msg);
    const readAt = lastRead.get(cid) ?? new Date(0);
    if (new Date(String(msg.created_at)) > readAt && msg.sender_id !== meId) {
      unreadMap.set(cid, (unreadMap.get(cid) ?? 0) + 1);
    }
  }

  /* Для чатов, где за последние 1000 сообщений не нашлось ни одного (или всё прочитано), добираем точечно. */
  const needLast = ids.filter((id) => !lastMap.has(id));
  if (needLast.length) {
    await Promise.all(needLast.map(async (id) => {
      const rows = await selectRows<Row>("messages", { select: "*", chat_id: `eq.${id}`, order: "created_at.desc", limit: 1 }, token);
      if (rows[0]) lastMap.set(id, rows[0]);
    }));
  }

  /* Собеседники в личных чатах */
  const directIds = ids.filter((id) => chatKind(chatMap.get(id) ?? {}) === "direct");
  const peerByChat = new Map<string, string>();
  for (const m of allMembers) {
    const cid = String(m.chat_id);
    if (directIds.includes(cid) && m.user_id !== meId && !peerByChat.has(cid)) {
      peerByChat.set(cid, String(m.user_id));
    }
  }
  const peerIds = [...new Set(peerByChat.values())];
  const peerRows = peerIds.length
    ? await selectRows<Row>("profiles", `select=*&id=in.(${peerIds.join(",")})`, token)
    : [];
  const peerUsers = new Map(peerRows.map((p) => [String(p.id), toUserRow(p)]));

  const lastDtos = await messageDTOs([...lastMap.values()], meId, token);
  const lastDtoMap = new Map(lastDtos.map((m) => [m.chatId, m]));

  const out: ChatDTO[] = ids.map((id) => {
    const chat = chatMap.get(id);
    if (!chat) return null;
    const member = myMembership.get(id);
    const kind = chatKind(chat);
    const peerId = peerByChat.get(id);
    const peer = peerId ? peerUsers.get(peerId) : undefined;
    const isDirect = kind === "direct";
    const staff = member?.role === "owner" || member?.role === "admin";
    const prefs = prefsMap.get(`${id}:${meId}`);
    const updatedAt = String(chat.updated_at ?? chat.created_at ?? lastMap.get(id)?.created_at ?? new Date().toISOString());
    return {
      id,
      kind,
      title: isDirect ? (peer?.nickname ?? "Удалённый аккаунт") : (chat.title as string | null) ?? "Без названия",
      description: (chat.description as string | null) ?? null,
      avatarUrl: isDirect ? mediaUrl(peer?.avatar_url ?? null) : mediaUrl(chat.avatar_url as string | null),
      isOfficial: !!chat.is_official,
      verified: isDirect ? !!peer?.verified : !!chat.verified,
      memberCount: memberCounts.get(id) ?? 1,
      role: String(member?.role ?? "member"),
      muted: prefs?.muted ?? false,
      pinned: prefs?.pinned ?? false,
      unread: unreadMap.get(id) ?? 0,
      canPost: kind === "channel" ? staff : true,
      lastMessage: lastDtoMap.get(id) ?? null,
      peer: peer ? userDTO(peer) : null,
      peerReadAt: peerId ? (readMap.get(`${id}:${peerId}`)?.toISOString() ?? null) : null,
      createdAt: String(chat.created_at ?? updatedAt),
      updatedAt,
    };
  }).filter((x): x is ChatDTO => !!x);

  return out.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
}
