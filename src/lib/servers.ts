/**
 * Идентификаторы серверов WinChat.
 *
 * Единый источник правды: в остальном коде не должно быть «магических»
 * строк с названиями серверов — импортируйте их отсюда.
 *
 *   import { SERVERS } from "../lib/servers";
 *   // или конкретный сервер:
 *   import { WINTOZO_SERVER, WINCHAT_MEDIA, CORDY_CALLS } from "../lib/servers";
 */

export const SERVERS = {
  /** Основной сервер WinChat. */
  main: "wintozo_server",
  /** Хранилище медиа. */
  media: "winchat_media",
  /** Второе хранилище медиа. */
  media2: "cordy_media2",
  /** Хранилище стикеров. */
  stickers: "stickers_wnchat",
  /** Сервер звонков. */
  calls: "cordy_calls",
} as const;

export type ServerKey = keyof typeof SERVERS;
export type ServerId = (typeof SERVERS)[ServerKey];

/** Именованные константы — для точечного импорта. */
export const WINTOZO_SERVER: ServerId = SERVERS.main;
export const WINCHAT_MEDIA: ServerId = SERVERS.media;
export const CORDY_MEDIA2: ServerId = SERVERS.media2;
export const STICKERS_WNCHAT: ServerId = SERVERS.stickers;
export const CORDY_CALLS: ServerId = SERVERS.calls;

/**
 * Имена в нижнем регистре — совместимость с прежними обращениями
 * к серверам по их «сырому» id.
 */
export const wintozo_server = SERVERS.main;
export const winchat_media = SERVERS.media;
export const cordy_media2 = SERVERS.media2;
export const stickers_wnchat = SERVERS.stickers;
export const cordy_calls = SERVERS.calls;

/** Получить id сервера по ключу. */
export function getServer(key: ServerKey): ServerId {
  return SERVERS[key];
}

/** Проверить, что строка — известный id сервера. */
export function isServerId(value: string): value is ServerId {
  return (Object.values(SERVERS) as string[]).includes(value);
}
