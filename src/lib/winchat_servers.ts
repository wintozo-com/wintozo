/**
 * WinChat Open — реестр всех серверов (Server Registry).
 *
 * Централизованный источник правды: URL, ключи, бакеты, таблицы и хелперы.
 * Все остальные модули импортируют сюда, а не дублируют константы.
 *
 * Серверы:
 *  1 — CORDY-CORE    (данные, профили, чаты, сообщения, OTA, бета)
 *  2 — CORDY-AUTH    (зеркало аутентификации)
 *  3 — CORDY-CALLS   (WebRTC-сигнализация звонков)
 *  4 — CORDY-MEDIA-1 (основное хранилище файлов)
 *  5 — CORDY-MEDIA-2 (балансировка загрузок файлов)
 *  6 — CORDY-STICKERS (стикеры и GIF)
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/* ============================================================
   Сервер 1 — CORDY-CORE (ядро данных)
   ============================================================ */
export const CORDY_CORE_URL = "https://iksgubxxxspkjwsazrwq.supabase.co";
export const CORDY_CORE_KEY = "sb_publishable_uEwTj3pmRCCbVg4HaQFeOg_GFmVoaHl";

/* ============================================================
   Сервер 2 — CORDY-AUTH (зеркало аутентификации)
   ============================================================ */
export const CORDY_AUTH_URL = "https://bjsjvozhkjktowqizidj.supabase.co";
export const CORDY_AUTH_KEY = "sb_publishable_pQsDC-YJAlRMTtK1KrZrfg_mANAtL7B";

/* ============================================================
   Сервер 3 — CORDY-CALLS (сигнализация WebRTC-звонков)
   ============================================================ */
export const CORDY_CALLS_URL = "https://aldaxgqrzargwjmmhfqp.supabase.co";
export const CORDY_CALLS_KEY = "sb_publishable_UJdsiEttWw7QvoXpwCl-Vw_MIJybEFw";

/* ============================================================
   Сервер 4 — CORDY-MEDIA-1 (основное хранилище)
   ============================================================ */
export const CORDY_MEDIA_1_URL = "https://liprykmtennsmjtfpbuw.supabase.co";
export const CORDY_MEDIA_1_KEY = "sb_publishable_ZYjFzVYy0VkaUTGDW9uHow_-u9HnbFn";
export const CORDY_MEDIA_1_BUCKETS = ["avatars", "attachments", "video-attachments"] as const;

/* ============================================================
   Сервер 5 — CORDY-MEDIA-2 (балансировка загрузок)
   ============================================================ */
export const CORDY_MEDIA_2_URL = "https://ahikheicrjrocnlpurpw.supabase.co";
export const CORDY_MEDIA_2_KEY = "sb_publishable_9d7c7yQ1BQO_UFVhlEOWJw_RDry7zuu";
export const CORDY_MEDIA_2_BUCKETS = ["avatars", "attachments", "video-attachments"] as const;

/* ============================================================
   Сервер 6 — CORDY-STICKERS (стикеры и GIF)
   ============================================================ */
export const CORDY_STICKERS_URL = "https://qscgbkwmbprzbwciyemh.supabase.co";
export const CORDY_STICKERS_KEY = "sb_publishable_aeuwpnO92vU0nzMLFNFpXg__1O_4AX3";
export const CORDY_STICKERS_BUCKETS = ["stickers"] as const;

/* ============================================================
   Типы и интерфейсы
   ============================================================ */

export type ServerId =
  | "core"        // Сервер 1 — ядро данных
  | "auth"        // Сервер 2 — зеркало auth
  | "calls"       // Сервер 3 — сигнализация звонков
  | "media1"      // Сервер 4 — медиа (основной)
  | "media2"      // Сервер 5 — медиа (балансировка)
  | "stickers";   // Сервер 6 — стикеры

export type BucketName =
  | "avatars"
  | "attachments"
  | "video-attachments"
  | "stickers";

export type ServerRole = "core" | "auth" | "calls" | "media" | "stickers";

export interface WinChatServer {
  /** Уникальный идентификатор сервера. */
  id: ServerId;
  /** Короткий slug для импорта: wintozo_server, winchat_media и т.д. */
  slug: string;
  /** Короткое имя. */
  name: string;
  /** Полное название. */
  label: string;
  /** Project URL Supabase-проекта. */
  url: string;
  /** Publishable API-ключ. */
  key: string;
  /** Роль сервера. */
  role: ServerRole;
  /** Storage-бакеты (если есть). */
  buckets: string[];
  /** Основные таблицы (если есть). */
  tables: string[];
  /** Индекс в общей карте (1-based). */
  index: number;
}

export interface ServerClient {
  /** Клиент Supabase для этого сервера. */
  client: SupabaseClient;
  /** Метод для получения URL объекта в bucket. */
  bucketUrl: (bucket: string, path: string) => string;
}

/* ============================================================
   Карта серверов — порядок важен!
   ============================================================ */
export const WINCHAT_SERVERS: WinChatServer[] = [
  {
    id: "core",
    slug: "wintozo_server",
    name: "CORDY-CORE",
    label: "Сервер данных",
    url: CORDY_CORE_URL,
    key: CORDY_CORE_KEY,
    role: "core",
    buckets: [],
    tables: [
      "profiles", "chats", "chat_members", "messages",
      "admin_audit", "app_settings", "winchat_devices",
      "winchat_ota", "winchat_ota_channels", "winchat_beta_requests",
      "winchat_beta_access", "winchat_registration_counter",
      "push_subscriptions", "posts", "post_likes", "post_comments",
      "stories", "story_views", "follows",
    ],
    index: 1,
  },
  {
    id: "auth",
    slug: "winchat_auth",
    name: "CORDY-AUTH",
    label: "Сервер авторизации",
    url: CORDY_AUTH_URL,
    key: CORDY_AUTH_KEY,
    role: "auth",
    buckets: [],
    tables: ["profiles"],
    index: 2,
  },
  {
    id: "calls",
    slug: "winchat_calls",
    name: "CORDY-CALLS",
    label: "Сервер звонков",
    url: CORDY_CALLS_URL,
    key: CORDY_CALLS_KEY,
    role: "calls",
    buckets: [],
    tables: ["call_signals", "profiles"],
    index: 3,
  },
  {
    id: "media1",
    slug: "winchat_media",
    name: "CORDY-MEDIA-1",
    label: "Медиа-1 (основной)",
    url: CORDY_MEDIA_1_URL,
    key: CORDY_MEDIA_1_KEY,
    role: "media",
    buckets: [...CORDY_MEDIA_1_BUCKETS],
    tables: [],
    index: 4,
  },
  {
    id: "media2",
    slug: "winchat_media_2",
    name: "CORDY-MEDIA-2",
    label: "Медиа-2 (балансировка)",
    url: CORDY_MEDIA_2_URL,
    key: CORDY_MEDIA_2_KEY,
    role: "media",
    buckets: [...CORDY_MEDIA_2_BUCKETS],
    tables: [],
    index: 5,
  },
  {
    id: "stickers",
    slug: "winchat_stickers",
    name: "CORDY-STICKERS",
    label: "Стикеры и GIF",
    url: CORDY_STICKERS_URL,
    key: CORDY_STICKERS_KEY,
    role: "stickers",
    buckets: [...CORDY_STICKERS_BUCKETS],
    tables: ["sticker_packs", "sticker_items"],
    index: 6,
  },
];

/* ============================================================
   Хелперы
   ============================================================ */

const clientCache = new Map<ServerId, SupabaseClient>();

/** Получить Supabase-клиент сервера (кэшируется). */
export function getServerClient(id: ServerId): SupabaseClient {
  const cached = clientCache.get(id);
  if (cached) return cached;
  const srv = getServer(id)!;
  const client = createClient(srv.url, srv.key, {
    realtime: { params: { eventsPerSecond: 10 } },
    auth: { persistSession: id === "core", autoRefreshToken: id === "core" },
  });
  clientCache.set(id, client);
  return client;
}

/** Получить сервер по ID. */
export function getServer(id: ServerId): WinChatServer | undefined {
  return WINCHAT_SERVERS.find((s) => s.id === id);
}

/** Получить сервер по индексу (1-based). */
export function getServerByIndex(n: number): WinChatServer | undefined {
  return WINCHAT_SERVERS.find((s) => s.index === n);
}

/** Получить сервер по имени. */
export function getServerByName(name: string): WinChatServer | undefined {
  return WINCHAT_SERVERS.find(
    (s) => s.name.toLowerCase() === name.toLowerCase()
  );
}

/** URL для доступа к файлу в storage Supabase. */
export function bucketPublicUrl(
  serverId: ServerId,
  bucket: string,
  path: string
): string {
  const srv = getServer(serverId);
  if (!srv) return `/${bucket}/${path}`;
  return `${srv.url}/storage/v1/object/public/${bucket}/${path}`;
}

/** Сгенерировать URL файла в bucket для данного сервера. */
export function getBucketUrl(
  serverId: ServerId,
  bucket: string,
  path: string
): string {
  return bucketPublicUrl(serverId, bucket, path);
}

/** Получить ID медиа-сервера для загрузки файла (чередование 1/2). */
export function pickMediaServer(): ServerId {
  return Math.random() < 0.5 ? "media1" : "media2";
}

/** Получить все медиа-серверы. */
export function getMediaServers(): WinChatServer[] {
  return WINCHAT_SERVERS.filter((s) => s.role === "media");
}

/** Получить сервер данных (core) — основной. */
export function getCoreServer(): WinChatServer {
  return WINCHAT_SERVERS.find((s) => s.role === "core")!;
}

/** Все сервера с бакетами. */
export function getAllBuckets(): { server: ServerId; bucket: string }[] {
  const result: { server: ServerId; bucket: string }[] = [];
  for (const srv of WINCHAT_SERVERS) {
    for (const b of srv.buckets) {
      result.push({ server: srv.id, bucket: b });
    }
  }
  return result;
}

/** Все таблицы ядра (core). */
export function getCoreTables(): string[] {
  return getCoreServer().tables;
}

/** Номер сервера по ID (1–6). */
export function serverNumber(id: ServerId): number {
  return getServer(id)?.index ?? 0;
}

/** Короткое имя сервера для отображения. */
export function serverShortLabel(id: ServerId): string {
  const srv = getServer(id);
  return srv ? srv.name.replace("CORDY-", "") : id;
}

/* ============================================================
   Экспорт констант для обратной совместимости
   (чтобы supabase.ts и другие файлы продолжали работать)
   ============================================================ */
export {
  CORDY_CORE_URL as SUPABASE_URL,
  CORDY_CORE_KEY as SUPABASE_KEY,
  CORDY_AUTH_URL as SUPABASE_URL_2,
  CORDY_AUTH_KEY as SUPABASE_KEY_2,
  CORDY_CALLS_URL as CALLS_SUPABASE_URL,
  CORDY_CALLS_KEY as CALLS_SUPABASE_KEY,
};

/* ============================================================
   Красивые именованные экспорты — «имя сервера как объект».
   Позволяет писать:  import { wintozo_server, winchat_media } from «./winchat_servers»
   ============================================================ */

/** Сервер 1 — wintozo_server (ядро данных). */
export const wintozo_server = WINCHAT_SERVERS[0];
/** Сервер 2 — winchat_auth (авторизация). */
export const winchat_auth = WINCHAT_SERVERS[1];
/** Сервер 3 — winchat_calls (звонки). */
export const winchat_calls = WINCHAT_SERVERS[2];
/** Сервер 4 — winchat_media (основной медиа). */
export const winchat_media = WINCHAT_SERVERS[3];
/** Сервер 5 — winchat_media_2 (второй медиа). */
export const winchat_media_2 = WINCHAT_SERVERS[4];
/** Сервер 6 — winchat_stickers (стикеры). */
export const winchat_stickers = WINCHAT_SERVERS[5];

/** Все серверы по slug — удобный доступ по строковому имени. */
export const SERVERS_BY_SLUG: Record<string, WinChatServer> = Object.fromEntries(
  WINCHAT_SERVERS.map((s) => [s.slug, s])
);

export default WINCHAT_SERVERS;
