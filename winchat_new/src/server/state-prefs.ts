/** Локальные настройки аккаунта winchat_new (в обычном WinChat колонок для них нет). */
import { scheduleSave } from "./core";
import { toUserRow, type UserRow } from "./profile";
import { userPrefs } from "./state";
import { selectRows, type Row } from "./supabase";

export interface PrefsPatch {
  oobeVersion?: string | undefined;
  settings?: Record<string, unknown> | undefined;
}

/** Обновить и сохранить локальные настройки пользователя. */
export function savePrefs(userId: string, patch: PrefsPatch): void {
  const cur = userPrefs.get(userId) ?? { oobeVersion: null, settings: {} as Record<string, unknown> };
  userPrefs.set(userId, {
    oobeVersion: patch.oobeVersion !== undefined ? patch.oobeVersion : cur.oobeVersion,
    settings: patch.settings ? { ...cur.settings, ...patch.settings } : cur.settings,
  });
  scheduleSave();
}

/** Профиль пользователя по id с сервера данных. */
export async function selectProfile(userId: string, token: string): Promise<UserRow | null> {
  const rows = await selectRows<Row>("profiles", { id: `eq.${userId}`, select: "*", limit: 1 }, token);
  return rows[0] ? toUserRow(rows[0]) : null;
}
