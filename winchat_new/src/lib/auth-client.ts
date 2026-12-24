/**
 * Клиентская авторизация и доступ к Supabase обычного WinChat из winchat_new.
 * Один общий клиент на всю вкладку — никаких промежуточных API/Node.js.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://iksgubxxxspkjwsazrwq.supabase.co";
export const SUPABASE_KEY = "sb_publishable_uEwTj3pmRCCbVg4HaQFeOg_GFmVoaHl";
export const CALLS_URL = "https://aldaxgqrzargwjmmhfqp.supabase.co";
export const CALLS_KEY = "sb_publishable_UJdsiEttWw7QvoXpwCl-Vw_MIJybEFw";
export const MEDIA1_URL = "https://liprykmtennsmjtfpbuw.supabase.co";
export const MEDIA1_KEY = "sb_publishable_ZYjFzVYy0VkaUTGDW9uHow_-u9HnbFn";
export const MEDIA2_URL = "https://ahikheicrjrocnlpurpw.supabase.co";
export const MEDIA2_KEY = "sb_publishable_9d7c7yQ1BQO_UFVhlEOWJw_RDry7zuu";

export const emailFor = (username: string) => `${username.trim().toLowerCase()}@winchat.app`;

/** Единственный клиент Supabase на вкладку (как в src/lib/supabase.ts обычного WinChat). */
let sbClient: SupabaseClient | null = null;
let callsClient: SupabaseClient | null = null;

export function getSbClient(accessToken?: string | null): SupabaseClient {
  if (!sbClient) {
    sbClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  if (accessToken) sbClient.auth.setSession({ access_token: accessToken, refresh_token: "" });
  return sbClient;
}

export function getCallsClient(): SupabaseClient {
  if (!callsClient) {
    callsClient = createClient(CALLS_URL, CALLS_KEY, { realtime: { params: { eventsPerSecond: 20 } } });
  }
  return callsClient;
}

/** Нормализация WinPass обычного WinChat: 33b42-XXXXXXXXXXXX. */
export function normalizeClassicWinpass(v: string): string {
  let s = v.trim().toLowerCase().replace(/\s+/g, "");
  if (s.startsWith("33b42")) s = s.slice(5).replace(/^-/, "");
  if (!/^[0-9a-f]{12}$/.test(s)) return "";
  return `33b42-${s}`;
}

export interface AccountInfo {
  id: string;
  username: string;
  nickname: string;
  winpass: string | null;
  accessToken: string;
}

export interface ProfileRow {
  id: string;
  username: string;
  nickname: string;
  bio: string | null;
  avatar_url: string | null;
  verified: boolean;
  winpass: string | null;
  created_at: string;
  oobe_version?: string | null;
  settings?: Record<string, unknown> | null;
}

/* ---------- Кэш профиля: интерфейс должен открываться и без сети ---------- */

const PROFILE_CACHE_PREFIX = "winchat_profile_cache:";

export function readCachedProfile(id: string): ProfileRow | null {
  try {
    const raw = localStorage.getItem(`${PROFILE_CACHE_PREFIX}${id}`);
    if (!raw) return null;
    const row = JSON.parse(raw) as Partial<ProfileRow> | null;
    if (!row || typeof row !== "object" || row.id !== id) return null;
    return row as ProfileRow;
  } catch {
    return null;
  }
}

export function saveCachedProfile(profile: ProfileRow): void {
  try {
    localStorage.setItem(`${PROFILE_CACHE_PREFIX}${profile.id}`, JSON.stringify(profile));
  } catch {
    /* no-op: приватный режим / переполнение */
  }
}

export function clearCachedProfile(id: string): void {
  try {
    localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${id}`);
  } catch {
    /* no-op */
  }
}

export interface StoredSession {
  access_token: string;
  refresh_token?: string;
  user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  };
}

/** Прочитать сохранённую сессию из localStorage без сетевых запросов. */
export function readStoredSession(): StoredSession | null {
  try {
    const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession> | null;
    if (!parsed?.access_token || !parsed.user?.id) return null;
    return parsed as StoredSession;
  } catch {
    return null;
  }
}

export async function loginAccount(
  username: string,
  password: string,
): Promise<{ account: AccountInfo | null; error: string | null }> {
  const clean = username.trim().toLowerCase().replace(/^@/, "");
  const email = emailFor(clean);
  const sb = getSbClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data?.session?.access_token || !data.user?.id) {
    return { account: null, error: error?.message || "Неверное имя пользователя или пароль" };
  }
  return {
    account: {
      id: data.user.id,
      username: clean,
      nickname: (data.user.user_metadata?.nickname as string | null) ?? clean,
      winpass: null,
      accessToken: data.session.access_token,
    },
    error: null,
  };
}

export async function registerAccount(params: {
  username: string;
  nickname: string;
  password: string;
}): Promise<{ account: AccountInfo | null; error: string | null; emailNotConfirmed: boolean }> {
  const username = params.username.trim().toLowerCase().replace(/^@/, "");
  const nickname = params.nickname.trim() || username;
  const email = emailFor(username);
  const sb = getSbClient();
  const { data, error } = await sb.auth.signUp({
    email,
    password: params.password,
    options: { data: { username, nickname } },
  });

  if (error && !/already registered|already exists/i.test(error.message)) {
    return { account: null, error: error.message, emailNotConfirmed: false };
  }

  const { data: signed, error: signInError } = await sb.auth.signInWithPassword({
    email,
    password: params.password,
  });
  if (signInError || !signed.session?.access_token || !signed.user?.id) {
    return { account: null, error: signInError?.message || "Не удалось войти после регистрации", emailNotConfirmed: !data?.session };
  }

  return {
    account: {
      id: signed.user.id,
      username,
      nickname,
      winpass: null,
      accessToken: signed.session.access_token,
    },
    error: null,
    emailNotConfirmed: false,
  };
}

export async function loginByWinpass(code: string): Promise<{ account: AccountInfo | null; error: string | null }> {
  const clean = normalizeClassicWinpass(code);
  if (!clean) return { account: null, error: "Неверный формат WinPass. Пример: 33b42-a1b2c3d4e5f6" };

  const sb = getSbClient();
  const { data, error } = await sb.rpc("login_by_winpass", { _winpass: clean });
  if (error || !data?.ok || !data.user_id || !data.username || !data.temp_password) {
    return { account: null, error: data?.error || error?.message || "Неверный WinPass" };
  }

  const email = emailFor(String(data.username));
  const { data: signed, error: signInError } = await sb.auth.signInWithPassword({
    email,
    password: String(data.temp_password),
  });
  if (signInError || !signed.session?.access_token || !signed.user?.id) {
    return { account: null, error: signInError?.message || "Не удалось войти по WinPass" };
  }

  return {
    account: {
      id: signed.user.id,
      username: String(data.username).trim().toLowerCase(),
      nickname: String(data.nickname ?? data.username),
      winpass: null,
      accessToken: signed.session.access_token,
    },
    error: null,
  };
}

export async function fetchProfile(id: string, accessToken: string): Promise<ProfileRow | null> {
  const sb = getSbClient(accessToken);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const { data, error } = await sb
      .from("profiles")
      .select("*")
      .eq("id", id)
      .single()
      /* Без автоповторов: при ERR_CONNECTION_RESET не ждём 1+2+4 секунды. */
      .retry(false)
      .abortSignal(controller.signal);
    if (error || !data) return readCachedProfile(id);
    const row = data as ProfileRow;
    saveCachedProfile(row);
    return row;
  } catch {
    return readCachedProfile(id);
  } finally {
    clearTimeout(timer);
  }
}
