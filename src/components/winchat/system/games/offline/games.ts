import type { ChatItem } from "../../../../../lib/supabase";

/**
 * Офлайн-игры WinChat.
 *
 * Локальный чат «Игры» — синтетический, как «Избранное»: в Supabase его нет,
 * он всегда висит в списке чатов у каждого пользователя, а прогресс и
 * рекорды лежат только на этом устройстве (localStorage).
 */

/** Синтетический id локального чата «Игры». */
export const GAMES_CHAT_ID = "local:games";

/** Ключ хранилища: отдельный прогресс для аккаунта / гостя («offline»). */
export const gameStorageKey = (userId: string | null | undefined, game: string) =>
  `winchat_offline_${game}_v1:${userId || "guest"}`;

/** Локальный чат «Игры» для списка чатов. */
export function buildGamesChat(userId: string): ChatItem {
  return {
    id: GAMES_CHAT_ID,
    isGroup: false,
    isChannel: false,
    isOfficial: false,
    verified: false,
    myRole: "owner",
    memberRoles: {},
    title: "Игры",
    description: "Офлайн-игры на этом устройстве — без интернета",
    avatarUrl: null,
    other: null,
    members: [],
    ownerId: userId,
    lastMessage: null,
    updatedAt: "",
    isGames: true,
  };
}

/** Компактный формат больших чисел: 1 234, 12 тыс., 1.2 млн. */
export function formatNumber(n: number): string {
  const v = Math.floor(n);
  if (v >= 1_000_000) return `${trimNum(v / 1_000_000)} млн`;
  if (v >= 10_000) return `${trimNum(v / 1_000)} тыс.`;
  return new Intl.NumberFormat("ru-RU").format(v);
}

function trimNum(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "").replace(".", ",");
}

/** Прочитать JSON-прогресс игры из localStorage (с фолбэком). */
export function loadGameJson<T>(userId: string | null, game: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(gameStorageKey(userId, game));
    return raw ? ({ ...fallback, ...(JSON.parse(raw) as T) } as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Сохранить JSON-прогресс игры в localStorage. */
export function saveGameJson(userId: string | null, game: string, value: unknown): void {
  try {
    localStorage.setItem(gameStorageKey(userId, game), JSON.stringify(value));
  } catch {
    /* нет места */
  }
}
