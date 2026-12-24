/** Профиль пользователя обычного WinChat (таблица public.profiles). */
import type { Row } from "./supabase";

export interface UserRow {
  id: string;
  username: string;
  nickname: string;
  bio: string | null;
  avatar_url: string | null;
  verified: boolean;
  winpass: string | null;
  banned_at: string | null;
  created_at: string;
  winpro_until?: string | null;
}

const ALWAYS_VERIFIED = new Set(["admin", "winchat"]);

/** Строка profiles → типизированный профиль (с учётом verify_status/WinPro). */
export function toUserRow(row: Row): UserRow {
  const username = String(row.username ?? "");
  const verifyStatus = row.verify_status;
  const verified =
    !!row.verified ||
    (verifyStatus !== undefined && verifyStatus !== null && verifyStatus !== "user") ||
    ALWAYS_VERIFIED.has(username.toLowerCase()) ||
    (!!row.winpro_until && new Date(String(row.winpro_until)) > new Date());
  return {
    id: String(row.id),
    username,
    nickname: String(row.nickname ?? username),
    bio: (row.bio as string | null) ?? null,
    avatar_url: (row.avatar_url as string | null) ?? null,
    verified,
    winpass: (row.winpass as string | null) ?? null,
    banned_at: (row.banned_at as string | null) ?? null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    winpro_until: (row.winpro_until as string | null) ?? null,
  };
}
