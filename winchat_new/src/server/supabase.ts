/**
 * Серверы, авторизация и REST-клиент обычного WinChat.
 * Никаких локальных БД и новых таблиц: всё живёт в тех же Supabase-проектах,
 * что и обычный WinChat (src/lib/supabase.ts, src/lib/blobStorage*.ts).
 */

export type AuthServerId = "server1" | "server2";
export type ServerKey = AuthServerId | "calls" | "media1" | "media2" | "stickers";

export const SERVERS: Record<ServerKey, { url: string; key: string; label: string }> = {
  /** Основной сервер: профили, чаты, сообщения, OTA, RPC. */
  server1: {
    url: "https://iksgubxxxspkjwsazrwq.supabase.co",
    key: "sb_publishable_uEwTj3pmRCCbVg4HaQFeOg_GFmVoaHl",
    label: "Сервер 1",
  },
  /** Второй endpoint аутентификации (балансировка 5/5, зеркалится на server1). */
  server2: {
    url: "https://bjsjvozhkjktowqizidj.supabase.co",
    key: "sb_publishable_pQsDC-YJAlRMTtK1KrZrfg_mANAtL7B",
    label: "Сервер 2",
  },
  /** Отдельный сервер сигнализации звонков (public.call_signals). */
  calls: {
    url: "https://aldaxgqrzargwjmmhfqp.supabase.co",
    key: "sb_publishable_UJdsiEttWw7QvoXpwCl-Vw_MIJybEFw",
    label: "Cordy Calls",
  },
  /** Файловое хранилище 1 (avatars, attachments, video-attachments). */
  media1: {
    url: "https://liprykmtennsmjtfpbuw.supabase.co",
    key: "sb_publishable_ZYjFzVYy0VkaUTGDW9uHow_-u9HnbFn",
    label: "WinChat Media",
  },
  /** Файловое хранилище 2 (attachments, video-attachments). */
  media2: {
    url: "https://ahikheicrjrocnlpurpw.supabase.co",
    key: "sb_publishable_9d7c7yQ1BQO_UFVhlEOWJw_RDry7zuu",
    label: "Cordy Media 2",
  },
  /** Сервер стикеров. */
  stickers: {
    url: "https://qscgbkwmbprzbwciyemh.supabase.co",
    key: "sb_publishable_qscgbkwmbprzbwciyemh",
    label: "Stickers",
  },
};

export type ServerId = AuthServerId;
export const DATA_SERVER: AuthServerId = "server1";
export const AUTH_SERVERS: AuthServerId[] = ["server1", "server2"];

export const emailFor = (username: string) => `${username.trim().toLowerCase()}@winchat.app`;

export interface SupabaseUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  identities?: unknown[];
}

export interface SupabaseSession {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user: SupabaseUser;
  server: AuthServerId;
}

const REQUEST_TIMEOUT = 30_000;
const REST_RETRIES = 2;

export interface RestResult<T> {
  data: T | null;
  error: string | null;
  status: number;
}

/** Универсальный запрос к любому серверу Supabase обычного WinChat. */
export async function req<T>(
  server: ServerKey,
  path: string,
  init: RequestInit = {},
  accessToken?: string | null,
): Promise<RestResult<T>> {
  const s = SERVERS[server];
  const lastErr = () => new Error(`Supabase ${server} ${path} недоступен`);
  for (let attempt = 0; attempt <= REST_RETRIES; attempt++) {
    const headers = new Headers(init.headers);
    headers.set("apikey", s.key);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    try {
      const res = await fetch(s.url + path, {
        ...init,
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
        cache: "no-store",
      });
      const text = await res.text();
      let data: unknown = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }
      const obj = (data && typeof data === "object" ? data : {}) as {
        msg?: string;
        message?: string;
        error_description?: string;
        error?: string;
      };
      if (!res.ok) {
        if (attempt < REST_RETRIES && res.status >= 500) continue;
        return { data: null, error: obj.msg || obj.message || obj.error_description || `Supabase ${res.status}`, status: res.status };
      }
      return { data: data as T, error: null, status: res.status };
    } catch (e) {
      if (attempt < REST_RETRIES) continue;
      return { data: null, error: (e as Error).message || "Сервер Supabase недоступен", status: 0 };
    }
  }
  return { data: null, error: "Сервер Supabase недоступен", status: 0 };
}

/** Вызов PostgREST /rest/v1/<table>. */
export function rest<T = Record<string, unknown>[]>(
  server: ServerKey,
  table: string,
  query: string,
  init: RequestInit = {},
  accessToken?: string | null,
): Promise<RestResult<T>> {
  return req<T>(
    server,
    `/rest/v1/${encodeURIComponent(table)}${query ? "?" + query : ""}`,
    init,
    accessToken,
  );
}

/** Вызов RPC-функции Supabase. */
export function rpc<T = unknown>(
  server: ServerKey,
  fn: string,
  args: Record<string, unknown> = {},
  accessToken?: string | null,
): Promise<RestResult<T>> {
  return req<T>(
    server,
    `/rest/v1/rpc/${encodeURIComponent(fn)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    },
    accessToken,
  );
}

/* ============================================================ */
/*  Работа с РЕАЛЬНЫМИ таблицами обычного WinChat (PostgREST)     */
/* ============================================================ */

export type Row = Record<string, unknown>;
export type FilterMap = Record<string, string | number | boolean | null | undefined>;

/** Построение query-строки PostgREST. */
export function queryString(params: FilterMap & { select?: string; order?: string; limit?: number; on_conflict?: string }): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  return sp.toString();
}

/** SELECT из таблицы сервера данных (или сервера звонков). */
export async function selectRows<T = Row>(
  table: string,
  query: string | FilterMap = { select: "*" },
  token?: string | null,
  server: ServerKey = DATA_SERVER,
): Promise<T[]> {
  const qs = typeof query === "string" ? query : queryString({ select: "*", ...query });
  const { data, error } = await rest<T[]>(server, table, qs, {}, token);
  if (error) throw new Error(`Supabase ${table}: ${error}`);
  return data ?? [];
}

/** INSERT строк в таблицу. */
export async function insertRows<T = Row>(
  table: string,
  values: Row | Row[],
  token?: string | null,
  options: { server?: ServerKey; query?: string; ignoreDuplicates?: boolean } = {},
): Promise<T[]> {
  const params = options.query || (options.ignoreDuplicates ? "select=*" : "select=*");
  const prefer = "return=representation" + (options.ignoreDuplicates ? ",resolution=ignore-duplicates" : "");
  const { data, error } = await rest<T[]>(options.server ?? DATA_SERVER, table, params, {
    method: "POST",
    headers: { "Content-Type": "application/json", Prefer: prefer },
    body: JSON.stringify(Array.isArray(values) ? values : [values]),
  }, token);
  if (error) throw new Error(`Supabase ${table}: ${error}`);
  return data ?? [];
}

/** UPDATE строк таблицы по фильтру. */
export async function updateRows<T = Row>(
  table: string,
  patch: Row,
  query: string | FilterMap,
  token?: string | null,
  server: ServerKey = DATA_SERVER,
): Promise<T[]> {
  if (!Object.keys(patch).length) return [];
  const qs = typeof query === "string" ? query : queryString(query);
  const { data, error } = await rest<T[]>(server, table, `${qs ? qs + "&" : ""}select=*`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(patch),
  }, token);
  if (error) throw new Error(`Supabase ${table}: ${error}`);
  return data ?? [];
}

/** DELETE строк таблицы по фильтру. */
export async function deleteRows(
  table: string,
  query: string | FilterMap,
  token?: string | null,
  server: ServerKey = DATA_SERVER,
): Promise<void> {
  const qs = typeof query === "string" ? query : queryString(query);
  const { error } = await rest<unknown>(server, table, qs, { method: "DELETE" }, token);
  if (error) throw new Error(`Supabase ${table}: ${error}`);
}

/* ---------- call_signals (отдельный сервер звонков) ---------- */

export interface CallSignalRow {
  id: string;
  created_at: string;
  chat_id: string;
  event: string;
  call_id: string;
  from_user: string;
  to_user: string;
  device_id?: string | null;
  kind?: string | null;
  role?: string | null;
  source?: string | null;
  sdp?: string | null;
  candidate?: unknown;
  reason?: string | null;
}

export const selectCallSignals = (query: string | FilterMap) => selectRows<CallSignalRow>("call_signals", query, null, "calls");
export const insertCallSignal = (row: Partial<CallSignalRow>) => insertRows<CallSignalRow>("call_signals", row, null, { server: "calls" });
export const deleteCallSignals = (query: string | FilterMap) => deleteRows("call_signals", query, null, "calls");

/* ---------- Storage обычного WinChat ---------- */

export type FilesBucket = "avatars" | "attachments" | "video-attachments";

let uploadCounter = 0;

export interface UploadResult {
  id: string;
  url: string;
  mime: string;
  size: number;
  name: string;
}

/** Загрузка файла в avatars / attachments / video-attachments (балансировка media1 ↔ media2). */
export async function uploadStorageFile(
  bucket: FilesBucket,
  path: string,
  data: Buffer | Uint8Array,
  contentType: string,
  name: string,
): Promise<UploadResult> {
  const server: "media1" | "media2" = bucket === "avatars" || ++uploadCounter % 2 === 1 ? "media1" : "media2";
  const s = SERVERS[server];
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const url = `${s.url}/storage/v1/object/${bucket}/${encoded}`;
  const { error } = await req<unknown>(server, `/storage/v1/object/${bucket}/${encoded}`, {
    method: "POST",
    headers: {
      "Content-Type": contentType,
      "x-upsert": "true",
      "cache-control": "31536000",
    },
    body: new Uint8Array(data),
  });
  if (error) throw new Error(`Загрузка файла не удалась: ${error}`);
  const publicUrl = `${s.url}/storage/v1/object/public/${bucket}/${encoded}`;
  return { id: publicUrl, url: publicUrl, mime: contentType, size: data.length, name };
}

/** Скачивание.public-файла (для /api/media/:id). */
export async function downloadPublicMedia(url: string): Promise<{ buffer: Buffer; mime: string } | null> {
  try {
    const u = new URL(url);
    if (!/^[a-z0-9-]+\.supabase\.co$/i.test(u.hostname)) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
    if (!res.ok) return null;
    return { buffer: Buffer.from(await res.arrayBuffer()), mime: res.headers.get("content-type") || "application/octet-stream" };
  } catch {
    return null;
  }
}

/* ============================================================ */
/*  Авторизация (1-в-1 с src/lib/supabase.ts обычного WinChat)    */
/* ============================================================ */

export async function signInWithPassword(
  server: AuthServerId,
  email: string,
  password: string,
): Promise<{ session: SupabaseSession | null; error: string | null; emailNotConfirmed: boolean }> {
  const { data, error } = await req<Omit<SupabaseSession, "server">>(
    server,
    "/auth/v1/token?grant_type=password",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  );
  if (error || !data?.access_token || !data.user?.id) {
    return {
      session: null,
      error: error || "Неверное имя пользователя или пароль",
      emailNotConfirmed: /email not confirmed/i.test(error || ""),
    };
  }
  return {
    session: { ...data, server },
    error: null,
    emailNotConfirmed: false,
  };
}

export async function refreshSession(
  server: AuthServerId,
  refreshToken: string,
): Promise<{ session: SupabaseSession | null; error: string | null }> {
  const { data, error } = await req<Omit<SupabaseSession, "server">>(
    server,
    "/auth/v1/token?grant_type=refresh_token",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    },
  );
  if (error || !data?.access_token) return { session: null, error: error || "Сессия истекла" };
  return { session: { ...data, server }, error: null };
}

/** signUp с обработкой скрытого «уже зарегистрирован» от GoTrue. */
export async function upsertAuthAccount(
  server: AuthServerId,
  email: string,
  password: string,
  username: string,
  nickname: string,
): Promise<{
  session: SupabaseSession | null;
  error: string | null;
  emailNotConfirmed: boolean;
}> {
  const { data, error } = await req<{
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: SupabaseUser;
  }>(server, "/auth/v1/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, options: { data: { username, nickname } } }),
  });

  const identities = data?.user?.identities;
  const hiddenExisting =
    !error && !!data?.user && !data.access_token && Array.isArray(identities) && identities.length === 0;
  const knownExisting = !!error && /already registered|user_already_exists|already exists/i.test(error);

  if (!error && !hiddenExisting) {
    return {
      session:
        data?.access_token && data.user?.id
          ? { ...(data as SupabaseSession), server }
          : null,
      error: null,
      emailNotConfirmed: !data?.access_token,
    };
  }
  if (error && !knownExisting) {
    return { session: null, error, emailNotConfirmed: false };
  }

  const signed = await signInWithPassword(server, email, password);
  return { session: signed.session, error: signed.error, emailNotConfirmed: signed.emailNotConfirmed };
}

export async function updatePassword(token: string, password: string): Promise<string | null> {
  const { error } = await req(DATA_SERVER, "/auth/v1/user", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  }, token);
  return error;
}

export async function getProfile(
  server: AuthServerId,
  field: string,
  value: string,
  accessToken?: string | null,
): Promise<Record<string, unknown> | null> {
  const q = new URLSearchParams({ select: "*", [field]: `eq.${value}`, limit: "1" });
  const { data, error } = await rest<Record<string, unknown>[]>(server, "profiles", q.toString(), {}, accessToken);
  if (error) return null;
  return data?.[0] ?? null;
}

/** Имя занято, если есть хоть в одном из двух проектов. */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const clean = username.trim().toLowerCase();
  for (const server of AUTH_SERVERS) {
    const prof = await getProfile(server, "username", clean);
    if (prof) return true;
  }
  return false;
}

/** Чередование 5/5 между серверами через RPC сервера данных. */
export async function nextRegistrationServer(): Promise<AuthServerId> {
  const { data } = await rpc<string>(DATA_SERVER, "winchat_next_registration_server");
  return data === "server2" ? "server2" : "server1";
}

export interface AccountInfo {
  id: string;
  username: string;
  nickname: string;
  winpass: string | null;
  /** Строка public.profiles (может отсутствовать, если триггер ещё не отработал). */
  profile: Record<string, unknown> | null;
  /** Сессия всегда с DATA_SERVER (нужна для RLS общих таблиц). */
  session: SupabaseSession;
  /** Сервер, где физически авторизован аккаунт. */
  authServer: AuthServerId;
}

/** Вход по username + паролю по логике обычного WinChat. */
export async function loginAccount(
  username: string,
  password: string,
  preferredServer?: AuthServerId,
): Promise<{ account: AccountInfo | null; error: string | null; emailNotConfirmed: boolean }> {
  const clean = username.trim().toLowerCase().replace(/^@/, "");
  const email = emailFor(clean);
  const order: AuthServerId[] = preferredServer === "server2" ? ["server2", "server1"] : ["server1", "server2"];
  let lastError = "Неверное имя пользователя или пароль";
  let emailNotConfirmed = false;

  for (const server of order) {
    const signed = await signInWithPassword(server, email, password);
    if (!signed.session) {
      lastError = signed.error || lastError;
      emailNotConfirmed = emailNotConfirmed || signed.emailNotConfirmed;
      continue;
    }

    /* Сессия приложения всегда на сервере данных (иначе чаты не общие). */
    let dataSession = await signInWithPassword(DATA_SERVER, email, password);
    if (!dataSession.session) {
      emailNotConfirmed = dataSession.emailNotConfirmed;
      const mirror = await upsertAuthAccount(DATA_SERVER, email, password, clean, clean);
      if (mirror.error) {
        lastError = mirror.error;
        continue;
      }
      dataSession = { session: mirror.session, error: mirror.error, emailNotConfirmed: mirror.emailNotConfirmed };
    }
    const session = dataSession.session;
    if (!session) {
      lastError = dataSession.error || "Не удалось получить сессию на сервере данных";
      continue;
    }

    const prof = (await getProfile(DATA_SERVER, "id", session.user.id)) ?? (await getProfile(server, "username", clean));
    const meta = session.user.user_metadata ?? {};
    const dbUsername = String(prof?.username ?? meta.username ?? clean).trim().toLowerCase();
    const nickname = String(prof?.nickname ?? meta.nickname ?? dbUsername).trim();
    const winpass = prof?.winpass ? String(prof.winpass) : null;
    return {
      account: {
        id: session.user.id,
        username: dbUsername,
        nickname,
        winpass,
        profile: prof,
        session,
        authServer: server,
      },
      error: null,
      emailNotConfirmed: false,
    };
  }
  return { account: null, error: lastError, emailNotConfirmed };
}

/** Регистрация с чередованием 5/5 и зеркалированием на сервер данных. */
export async function registerAccount(params: {
  username: string;
  nickname: string;
  password: string;
}): Promise<{ account: AccountInfo | null; error: string | null; emailNotConfirmed: boolean }> {
  const username = params.username.trim().toLowerCase().replace(/^@/, "");
  const nickname = params.nickname.trim() || username;
  const email = emailFor(username);

  if (await isUsernameTaken(username)) {
    return { account: null, error: "Это имя пользователя уже занято", emailNotConfirmed: false };
  }

  const authServer = await nextRegistrationServer();
  const primary = await upsertAuthAccount(authServer, email, params.password, username, nickname);
  if (primary.emailNotConfirmed) {
    return { account: null, error: null, emailNotConfirmed: true };
  }
  if (primary.error) return { account: null, error: primary.error, emailNotConfirmed: false };

  let dataSession = primary.session;
  if (authServer !== DATA_SERVER) {
    const mirror = await upsertAuthAccount(DATA_SERVER, email, params.password, username, nickname);
    if (mirror.emailNotConfirmed) return { account: null, error: null, emailNotConfirmed: true };
    if (mirror.error) return { account: null, error: mirror.error, emailNotConfirmed: false };
    dataSession = mirror.session;
  }
  if (!dataSession) {
    const signed = await signInWithPassword(DATA_SERVER, email, params.password);
    dataSession = signed.session;
    if (signed.emailNotConfirmed) return { account: null, error: null, emailNotConfirmed: true };
  }
  if (!dataSession) return { account: null, error: "Не удалось получить сессию", emailNotConfirmed: false };

  /* Триггер handle_new_user создаёт профиль и WinPass на сервере данных. */
  let prof: Record<string, unknown> | null = null;
  for (let i = 0; i < 6 && !prof; i++) {
    prof = await getProfile(DATA_SERVER, "id", dataSession.user.id);
    if (!prof) await new Promise((r) => setTimeout(r, 350));
  }
  let winpass = prof?.winpass ? String(prof.winpass) : null;
  for (let i = 0; i < 5 && !winpass; i++) {
    const res = await rpc<string>(DATA_SERVER, "get_my_winpass", { _user_id: dataSession.user.id }, dataSession.access_token);
    winpass = res.data || null;
    if (!winpass) await new Promise((r) => setTimeout(r, 350));
  }

  return {
    account: {
      id: dataSession.user.id,
      username: String(prof?.username ?? username),
      nickname: String(prof?.nickname ?? nickname),
      winpass,
      profile: prof,
      session: dataSession,
      authServer,
    },
    error: null,
    emailNotConfirmed: false,
  };
}

/** Нормализация WinPass обычного WinChat: 33b42-XXXXXXXXXXXX. */
export function normalizeClassicWinpass(v: string): string {
  let s = v.trim().toLowerCase().replace(/\s+/g, "");
  if (s.startsWith("33b42")) s = s.slice(5).replace(/^-/, "");
  if (!/^[0-9a-f]{12}$/.test(s)) return "";
  return `33b42-${s}`;
}

export interface WinpassInfo {
  userId: string;
  username: string;
  nickname: string;
  tempPassword: string;
  /** Строка public.profiles с сервера данных. */
  profile: Record<string, unknown> | null;
  authServer: AuthServerId;
  session: SupabaseSession;
}

/** Вход по WinPass через RPC login_by_winpass на обоих серверах. */
export async function loginByWinpass(code: string): Promise<{ info: WinpassInfo | null; error: string | null }> {
  const clean = normalizeClassicWinpass(code);
  if (!clean) return { info: null, error: "Неверный формат WinPass. Пример: 33b42-a1b2c3d4e5f6" };

  let lastError = "Неверный WinPass";
  for (const server of AUTH_SERVERS) {
    const { data, error } = await rpc<{
      ok?: boolean;
      user_id?: string;
      username?: string;
      nickname?: string;
      temp_password?: string;
      error?: string;
    }>(server, "login_by_winpass", { _winpass: clean });
    if (error || !data?.ok || !data.user_id || !data.username || !data.temp_password) {
      lastError = data?.error || error || lastError;
      continue;
    }
    const username = data.username.trim().toLowerCase();
    const email = emailFor(username);
    const tempPassword = data.temp_password;

    if (server !== DATA_SERVER) {
      const mirror = await upsertAuthAccount(DATA_SERVER, email, tempPassword, username, username);
      if (mirror.error) {
        lastError = mirror.error;
        continue;
      }
    }
    const signed = await signInWithPassword(DATA_SERVER, email, tempPassword);
    if (!signed.session) {
      lastError = signed.error || lastError;
      continue;
    }
    const prof = await getProfile(DATA_SERVER, "id", data.user_id);
    return {
      info: {
        userId: data.user_id,
        username,
        nickname: String(prof?.nickname ?? data.nickname ?? username),
        tempPassword,
        profile: prof,
        authServer: server,
        session: signed.session,
      },
      error: null,
    };
  }
  return { info: null, error: lastError };
}

export async function regenerateWinpass(userId: string, accessToken?: string): Promise<string | null> {
  const { data } = await rpc<string>(DATA_SERVER, "regenerate_winpass", { _user_id: userId }, accessToken);
  return data || null;
}

export async function getMyWinpass(userId: string, accessToken?: string): Promise<string | null> {
  const { data } = await rpc<string>(DATA_SERVER, "get_my_winpass", { _user_id: userId }, accessToken);
  return data || null;
}

/** Публичный URL файла в storage обычного WinChat. */
export function storagePublicUrl(bucket: "avatars" | "attachments" | "video-attachments", path: string, server: "media1" | "media2" = "media1") {
  return `${SERVERS[server].url}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
