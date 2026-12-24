/** HTTP-утилиты, сессии и авторизация через Supabase обычного WinChat. */
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENV } from "./env";
import { userPrefs } from "./state";
import { DATA_SERVER, emailFor, normalizeClassicWinpass, refreshSession, selectRows, type AuthServerId, type Row, type SupabaseSession } from "./supabase";
import { toUserRow, type UserRow } from "./profile";

export { toUserRow };
export type { UserRow };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA_FILE = join(ROOT, ".data", "state.json");

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Оборачивает route-handler: единый формат ошибок. */
export function handle<C = unknown>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error("[api]", e);
      return Response.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
    }
  };
}

export async function readBody<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Некорректный запрос");
  }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function assertUuid(v: string | null | undefined, msg = "Некорректный идентификатор"): string {
  if (!v || !UUID_RE.test(v)) throw new HttpError(400, msg);
  return v;
}

/** Публичная ссылка Supabase Storage или локальный токен стикера — всё, что хранится в ordinary WinChat. */
export function assertMediaRef(v: unknown): string {
  const s = String(v ?? "").trim();
  if (!s || s.length > 1000) throw new HttpError(400, "Вложение не найдено");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(s)) {
    throw new HttpError(400, "Некорректная ссылка на файл");
  }
  return s;
}

/* ---------- WinPass ---------- */
export { normalizeClassicWinpass as normalizeWinpass };

/* ---------- Сессии (локальные токены winchat_new + JWT Supabase) ---------- */

export const TOKEN_COOKIE = "wc_session";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

interface SessionRecord {
  userId: string;
  tokenHash: string;
  userAgent: string;
  authServer: AuthServerId;
  accessToken: string;
  refreshToken: string | null;
  /** Момент истечения JWT Supabase (ms). */
  expiresAt: number;
  createdAt: number;
}

const sessions = new Map<string, SessionRecord>();
const pendingCookies = new WeakMap<Request, string[]>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let loaded = false;

export function takeCookies(req: Request): string[] {
  return pendingCookies.get(req) ?? [];
}
function pushCookie(req: Request, value: string) {
  const list = pendingCookies.get(req) ?? [];
  list.push(value);
  pendingCookies.set(req, list);
}

export function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void saveState();
  }, 250);
}

async function saveState() {
  try {
    await mkdir(dirname(DATA_FILE), { recursive: true });
    const payload = {
      sessions: [...sessions.values()],
      userPrefs: [...userPrefs.entries()],
    };
    const tmp = DATA_FILE + ".tmp";
    await writeFile(tmp, JSON.stringify(payload), "utf8");
    await rename(tmp, DATA_FILE);
  } catch (e) {
    console.warn("[state] не удалось сохранить:", (e as Error).message);
  }
}

/** Загрузить ранее сохранённые сессии и настройки (вызывается при старте сервера). */
export async function loadState(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const text = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(text) as { sessions?: SessionRecord[]; userPrefs?: [string, { oobeVersion: string | null; settings: Record<string, unknown> }][] };
    for (const s of parsed.sessions ?? []) sessions.set(s.tokenHash, s);
    for (const [k, v] of parsed.userPrefs ?? []) userPrefs.set(k, v);
  } catch {
    /* первого запуска файла ещё нет */
  }
}

export async function createSession(userId: string, req: Request, sbSession: SupabaseSession): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const rec: SessionRecord = {
    userId,
    tokenHash: sha(token),
    userAgent: (req.headers.get("user-agent") ?? "").slice(0, 200),
    authServer: sbSession.server ?? DATA_SERVER,
    accessToken: sbSession.access_token,
    refreshToken: sbSession.refresh_token ?? null,
    expiresAt: sbSession.expires_at ? sbSession.expires_at * 1000 : Date.now() + 3600_000,
    createdAt: Date.now(),
  };
  sessions.set(rec.tokenHash, rec);
  scheduleSave();
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  const secure = proto === "https";
  pushCookie(
    req,
    `${TOKEN_COOKIE}=${token}; HttpOnly; Path=/; Max-Age=${ENV.sessionTtl}; SameSite=${secure ? "None" : "Lax"}${secure ? "; Secure" : ""}`,
  );
  return token;
}

function cookieValue(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function tokenFrom(req: Request): string | null {
  const h = req.headers.get("authorization");
  if (h?.startsWith("Bearer ")) return h.slice(7).trim() || null;
  return cookieValue(req, TOKEN_COOKIE);
}

async function sessionFrom(req: Request): Promise<SessionRecord | null> {
  const token = tokenFrom(req);
  if (!token) return null;
  const rec = sessions.get(sha(token));
  if (!rec) return null;
  if (Date.now() - rec.createdAt > ENV.sessionTtl * 1000) {
    sessions.delete(rec.tokenHash);
    scheduleSave();
    return null;
  }
  /* Продлеваем JWT Supabase, если он скоро истечёт. */
  if (rec.expiresAt < Date.now() + 60_000 && rec.refreshToken) {
    const refreshed = await refreshSession(rec.authServer, rec.refreshToken);
    if (refreshed.session) {
      rec.accessToken = refreshed.session.access_token;
      rec.refreshToken = refreshed.session.refresh_token ?? rec.refreshToken;
      rec.expiresAt = refreshed.session.expires_at
        ? refreshed.session.expires_at * 1000
        : Date.now() + 3600_000;
      scheduleSave();
    } else if (rec.expiresAt < Date.now()) {
      return null;
    }
  }
  return rec;
}

/** Действующий access-токен Supabase сервера данных для RLS. */
export async function supabaseTokenFrom(req: Request): Promise<string | null> {
  return (await sessionFrom(req))?.accessToken ?? null;
}

export async function getSessionContext(req: Request): Promise<{ user: UserRow; accessToken: string; authServer: AuthServerId } | null> {
  const rec = await sessionFrom(req);
  if (!rec) return null;
  const rows = await selectRows<Row>("profiles", { id: `eq.${rec.userId}`, select: "*", limit: 1 }, rec.accessToken);
  const row = rows[0];
  if (!row) return null;
  const user = toUserRow(row);
  if (user.banned_at) throw new HttpError(403, "Аккаунт заблокирован");
  return { user, accessToken: rec.accessToken, authServer: rec.authServer };
}

export async function getUser(req: Request): Promise<UserRow | null> {
  try {
    return (await getSessionContext(req))?.user ?? null;
  } catch {
    return null;
  }
}

export async function requireUser(req: Request): Promise<UserRow> {
  const u = await getUser(req);
  if (!u) throw new HttpError(401, "Требуется вход в аккаунт");
  return u;
}

/** Требует сессию и возвращает JWT + профиль (для всех RLS-запросов). */
export async function requireContext(req: Request): Promise<{ user: UserRow; token: string }> {
  const ctx = await getSessionContext(req);
  if (!ctx) throw new HttpError(401, "Требуется вход в аккаунт");
  return { user: ctx.user, token: ctx.accessToken };
}

export async function destroySession(req: Request): Promise<void> {
  const token = tokenFrom(req);
  if (token) {
    sessions.delete(sha(token));
    scheduleSave();
  }
  pushCookie(req, `${TOKEN_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
}

/* ---------- Валидация ---------- */

export function cleanUsername(v: unknown): string {
  const s = String(v ?? "").trim().toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9_]{3,24}$/.test(s)) throw new HttpError(400, "Имя пользователя: 3–24 символа, латиница, цифры и _");
  return s;
}

export function cleanNickname(v: unknown): string {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  if (s.length < 1 || s.length > 40) throw new HttpError(400, "Имя должно быть от 1 до 40 символов");
  return s;
}

export function cleanPassword(v: unknown): string {
  const s = String(v ?? "");
  if (s.length < 6) throw new HttpError(400, "Пароль должен быть не короче 6 символов");
  if (s.length > 128) throw new HttpError(400, "Пароль слишком длинный");
  return s;
}

export { emailFor };
