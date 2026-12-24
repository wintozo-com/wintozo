/**
 * Клиент Supabase для Realtime (вебсокеты) в winchat_new.
 * Использует те же серверы, что и обычный WinChat, и access_token сессии
 * для подписки на postgres_changes/broadcast каналы.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://iksgubxxxspkjwsazrwq.supabase.co";
export const SUPABASE_KEY = "sb_publishable_uEwTj3pmRCCbVg4HaQFeOg_GFmVoaHl";

let realtimeClient: SupabaseClient | null = null;

/** Создаёт (или возвращает существующий) Realtime-клиент с токеном сессии. */
export function getRealtimeClient(accessToken: string | null): SupabaseClient {
  if (!realtimeClient || !accessToken) {
    realtimeClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  if (accessToken) {
    realtimeClient.auth.setSession({ access_token: accessToken, refresh_token: "" });
  }
  return realtimeClient;
}

export function setRealtimeToken(accessToken: string | null) {
  if (realtimeClient && accessToken) {
    realtimeClient.auth.setSession({ access_token: accessToken, refresh_token: "" });
  }
}

export type RealtimeMessage = {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string | null;
  image_url: string | null;
  audio_url: string | null;
  audio_duration: number | null;
  video_url: string | null;
  video_duration: number | null;
  sticker_url: string | null;
  edited_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RealtimeChat = {
  id: string;
  direct_key: string | null;
  is_group: boolean;
  is_channel: boolean;
  title: string | null;
  description: string | null;
  avatar_url: string | null;
  created_by: string | null;
  updated_at: string;
  invite_code: string | null;
};
