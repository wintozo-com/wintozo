/**
 * Офлайн-кэш чатов WinChat — файл local_chats_winchat.json.
 *
 * На телефоне (Android) файл всегда лежит в /sdcard/WinChat/data/local_chats_winchat.json
 * и создаётся нативным плагином WinChatStorage при первом запуске (ensureFolders).
 * В браузере/на ПК та же структура хранится в localStorage.
 *
 * В файле: аккаунт (профиль), список чатов, сообщения по чатам и очередь
 * неотправленных сообщений (outbox). Если сервер не отвечает дольше
 * OFFLINE_FALLBACK_MS — мессенджер и окно чата берут данные отсюда, а
 * сообщения уходят в очередь: под ними крутится спиннер «Отправляется…»,
 * и как только появляется сеть, очередь автоматически отправляется.
 */
import { supabase, type ChatItem, type Message, type Profile } from "./supabase";
import { loadLocalChatsNative, saveLocalChatsNative } from "./nativeStorage";

/** Через сколько мс без ответа сервера браться за локальный файл. */
export const OFFLINE_FALLBACK_MS = 10_000;

/** События для открытых окон чатов. */
export const OUTBOX_SENT_EVENT = "winchat:outbox-sent";
export const OUTBOX_CHANGED_EVENT = "winchat:outbox-changed";

export interface PendingMessage {
  clientId: string;
  chatId: string;
  senderId: string;
  content: string | null;
  sticker_url: string | null;
  created_at: string;
}

export interface LocalChatsFile {
  version: number;
  updatedAt: string;
  account: Profile | null;
  chats: ChatItem[];
  messages: Record<string, Message[]>;
  pending: PendingMessage[];
}

const MAX_MESSAGES_PER_CHAT = 300;
const MAX_CACHED_CHATS = 200;

const emptyFile = (): LocalChatsFile => ({
  version: 1,
  updatedAt: "",
  account: null,
  chats: [],
  messages: {},
  pending: [],
});

const storageKey = (userId: string) => `winchat_local_chats_v1:${userId}`;

export const pendingMessageId = (clientId: string) => `pending:${clientId}`;
export const isPendingMessageId = (id: string) => id.startsWith("pending:");

function parseFile(raw: string | null): LocalChatsFile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalChatsFile>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
      account: (parsed.account as Profile | null) ?? null,
      chats: Array.isArray(parsed.chats) ? (parsed.chats as ChatItem[]) : [],
      messages:
        parsed.messages && typeof parsed.messages === "object"
          ? (parsed.messages as Record<string, Message[]>)
          : {},
      pending: Array.isArray(parsed.pending) ? (parsed.pending as PendingMessage[]) : [],
    };
  } catch {
    return null;
  }
}

/** Прочитать локальный файл из localStorage (синхронно, быстро). */
export function loadLocalFile(userId: string): LocalChatsFile {
  try {
    return parseFile(localStorage.getItem(storageKey(userId))) ?? emptyFile();
  } catch {
    return emptyFile();
  }
}

let nativeTimer: number | undefined;
let nativePending: { userId: string; json: string } | null = null;

function scheduleNativeSave(userId: string, json: string): void {
  nativePending = { userId, json };
  window.clearTimeout(nativeTimer);
  nativeTimer = window.setTimeout(() => {
    const p = nativePending;
    nativePending = null;
    if (p) void saveLocalChatsNative(p.json);
  }, 600);
}

/** Сохранить файл в localStorage и (на телефоне) в local_chats_winchat.json. */
export function writeLocalFile(userId: string, file: LocalChatsFile): void {
  const stamped: LocalChatsFile = { ...file, version: 1, updatedAt: new Date().toISOString() };
  const json = JSON.stringify(stamped);
  try {
    localStorage.setItem(storageKey(userId), json);
  } catch {
    // Переполнение localStorage: урезаем сообщения вдвое и пробуем ещё раз.
    try {
      const trimmed = pruneLocalFile(stamped, 0.5);
      localStorage.setItem(storageKey(userId), JSON.stringify(trimmed));
      scheduleNativeSave(userId, JSON.stringify(trimmed));
      return;
    } catch {
      /* хранилище недоступно — файл пишется хотя бы нативно ниже */
    }
  }
  scheduleNativeSave(userId, json);
}

function pruneLocalFile(file: LocalChatsFile, keepRatio: number): LocalChatsFile {
  const messages: Record<string, Message[]> = {};
  for (const [chatId, list] of Object.entries(file.messages)) {
    const keep = Math.max(20, Math.floor(list.length * keepRatio));
    messages[chatId] = list.slice(-keep);
  }
  return { ...file, messages };
}

/**
 * При запуске: подтянуть local_chats_winchat.json с телефона в localStorage,
 * если файл свежее (или localStorage пуст). Заодно гарантирует, что файл
 * существует на диске — сохраняет туда текущее состояние.
 */
export async function initLocalChatsFromFile(userId: string): Promise<LocalChatsFile> {
  const local = loadLocalFile(userId);
  try {
    const res = await loadLocalChatsNative();
    const fromFile = parseFile(res?.data ?? null);
    if (fromFile && fromFile.updatedAt > local.updatedAt) {
      try {
        localStorage.setItem(storageKey(userId), JSON.stringify(fromFile));
      } catch {
        /* no-op */
      }
      return fromFile;
    }
    // Файла нет или он не свежее: пишем текущее состояние, чтобы файл на
    // телефоне всегда существовал и соответствовал localStorage.
    void saveLocalChatsNative(JSON.stringify(local.updatedAt ? local : { ...emptyFile(), updatedAt: new Date().toISOString() }));
    return local;
  } catch {
    return local;
  }
}

/* ================= аккаунт ================= */

/** Сохранить профиль аккаунта в локальный файл (для офлайн-входа). */
export function saveLocalAccount(profile: Profile): void {
  const file = loadLocalFile(profile.id);
  writeLocalFile(profile.id, { ...file, account: profile });
}

/** Достать кэшированный профиль этого аккаунта (для офлайн-запуска). */
export function getLocalAccount(userId: string): Profile | null {
  const { account } = loadLocalFile(userId);
  return account && account.id === userId ? account : null;
}

/* ================= кэш чатов и сообщений ================= */

/** Сохранить список серверных чатов (синтетические «Избранное»/«Игры» не пишем). */
export function saveChatsCache(userId: string, chats: ChatItem[]): void {
  const file = loadLocalFile(userId);
  const serverChats = chats
    .filter((c) => !c.isSaved && !c.isGames)
    .slice(0, MAX_CACHED_CHATS);
  writeLocalFile(userId, { ...file, chats: serverChats });
}

export function getChatsCache(userId: string): ChatItem[] {
  return loadLocalFile(userId).chats;
}

/** Кэшировать сообщения одного чата (неотправленные pending не пишем — они в очереди). */
export function cacheMessages(userId: string, chatId: string, messages: Message[]): void {
  const clean = messages
    .filter((m) => !isPendingMessageId(m.id))
    .slice(-MAX_MESSAGES_PER_CHAT);
  const file = loadLocalFile(userId);
  writeLocalFile(userId, {
    ...file,
    messages: { ...file.messages, [chatId]: clean },
  });
}

export function getCachedMessages(userId: string, chatId: string): Message[] {
  return loadLocalFile(userId).messages[chatId] ?? [];
}

/* ================= очередь неотправленных (outbox) ================= */

export function getPending(userId: string, chatId?: string): PendingMessage[] {
  const { pending } = loadLocalFile(userId);
  return chatId ? pending.filter((p) => p.chatId === chatId) : pending;
}

export function queuePending(userId: string, entry: PendingMessage): void {
  const file = loadLocalFile(userId);
  if (file.pending.some((p) => p.clientId === entry.clientId)) return;
  writeLocalFile(userId, { ...file, pending: [...file.pending, entry] });
  notifyOutboxChanged(userId);
}

export function removePending(userId: string, clientId: string): void {
  const file = loadLocalFile(userId);
  writeLocalFile(userId, {
    ...file,
    pending: file.pending.filter((p) => p.clientId !== clientId),
  });
  notifyOutboxChanged(userId);
}

/** Неотправленное сообщение как Message для ленты. */
export function pendingToMessage(p: PendingMessage): Message {
  return {
    id: pendingMessageId(p.clientId),
    chat_id: p.chatId,
    sender_id: p.senderId,
    content: p.content,
    image_url: null,
    sticker_url: p.sticker_url,
    audio_url: null,
    audio_duration: null,
    video_url: null,
    video_duration: null,
    created_at: p.created_at,
  };
}

function notifyOutboxChanged(userId: string): void {
  try {
    window.dispatchEvent(new CustomEvent(OUTBOX_CHANGED_EVENT, { detail: { userId } }));
  } catch {
    /* no-op */
  }
}

let flushing = false;

/**
 * Отправить все сообщения из очереди. Вызывать при появлении сети,
 * при открытии мессенджера и периодически, пока очередь не пуста.
 * Успешно отправленное заменяется в открытой ленте через OUTBOX_SENT_EVENT.
 */
export async function flushOutbox(userId: string): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (;;) {
      const [next] = getPending(userId);
      if (!next) break;
      const { data, error } = await supabase
        .from("messages")
        .insert({
          chat_id: next.chatId,
          sender_id: next.senderId,
          content: next.content,
          sticker_url: next.sticker_url,
        })
        .select()
        .single();
      if (error || !data) break; // сеть ещё не вернулась — попробуем позже
      removePending(userId, next.clientId);
      const m = data as Message;
      // сразу кладём в кэш сообщений чата
      const cached = getCachedMessages(userId, next.chatId);
      if (!cached.some((x) => x.id === m.id)) {
        cacheMessages(userId, next.chatId, [...cached, m]);
      }
      try {
        window.dispatchEvent(
          new CustomEvent(OUTBOX_SENT_EVENT, { detail: { userId, clientId: next.clientId, message: m } }),
        );
      } catch {
        /* no-op */
      }
    }
  } catch {
    /* сеть недоступна — очередь останется до следующего флуша */
  } finally {
    flushing = false;
  }
}
