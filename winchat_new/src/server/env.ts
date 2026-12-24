/** Конфигурация Node-сервера winchat_new (данные — только Supabase обычного WinChat). */

const port = Number(process.env.PORT || 3001);
if (!Number.isFinite(port) || port <= 0) throw new Error("Invalid PORT");

export const ENV = {
  port,
  /** JWT-секрет для подписи собственных сессионных токенов winchat_new. */
  sessionSecret: process.env.SESSION_SECRET || "winchat-new-local-session-secret-v1",
  /** Сколько живёт сессия winchat_new (сек). */
  sessionTtl: 60 * 60 * 24 * 30,
} as const;

process.env.TZ ||= "UTC";
