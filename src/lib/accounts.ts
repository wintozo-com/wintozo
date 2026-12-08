/**
 * Управление аккаунтами на этом устройстве.
 *
 * Храним список всех аккаунтов, на которых пользователь заходил на телефон
 * (Supabase Auth сессии + метаданные профиля). Список синхронизируется с
 * нативным файлом /sdcard/WinChat/data/accounts/users.json через WinChatStorage,
 * чтобы по пути был виден «всем аккаунтам зарегистрированным на этом телефоне».
 */
import type { Session, User } from "@supabase/supabase-js";
import { emailFor } from "./supabase";
import { loadAccountsNative, saveAccountsNative } from "./nativeStorage";

/** Один аккаунт, запомненный на устройстве. */
export interface DeviceAccount {
  id: string;
  username: string;
  nickname: string;
  avatar_url: string | null;
  email: string;
  /** Пароль аккаунта (только для входа по username/password). */
  password?: string | null;
  /** WinPass-код аккаунта (вход без знания пароля). */
  winpass?: string | null;
  /** Токены Supabase Auth — позволяют переключаться без повторного ввода пароля. */
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: number | null;
  logged_in_at: string;
}

const ACCOUNTS_KEY = "winchat_device_accounts";
/** Пароль/WinPass, сохранённые до того, как App успел запомнить аккаунт. */
const PENDING_CREDS_KEY = "winchat_pending_account_creds";

type PendingCreds = { password?: string | null; winpass?: string | null };

function readPendingCreds(): Record<string, PendingCreds> {
  try {
    const raw = localStorage.getItem(PENDING_CREDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, PendingCreds>) : {};
  } catch {
    return {};
  }
}

function writePendingCreds(value: Record<string, PendingCreds>): void {
  try {
    if (Object.keys(value).length === 0) localStorage.removeItem(PENDING_CREDS_KEY);
    else localStorage.setItem(PENDING_CREDS_KEY, JSON.stringify(value));
  } catch {
    /* no-op */
  }
}

function normalizeAccount(value: unknown): DeviceAccount | null {
  if (!value || typeof value !== "object") return null;
  const a = value as Partial<DeviceAccount>;
  if (typeof a.id !== "string" || !a.id) return null;
  const username = String(a.username ?? a.email?.split("@")[0] ?? a.id).trim().toLowerCase();
  return {
    id: a.id,
    username,
    nickname: String(a.nickname ?? username),
    avatar_url: typeof a.avatar_url === "string" ? a.avatar_url : null,
    email: String(a.email ?? emailFor(username)),
    password: typeof a.password === "string" && a.password ? a.password : null,
    winpass: typeof a.winpass === "string" && a.winpass ? a.winpass : null,
    access_token: typeof a.access_token === "string" && a.access_token ? a.access_token : null,
    refresh_token: typeof a.refresh_token === "string" && a.refresh_token ? a.refresh_token : null,
    expires_at: typeof a.expires_at === "number" ? a.expires_at : null,
    logged_in_at: typeof a.logged_in_at === "string" ? a.logged_in_at : new Date().toISOString(),
  };
}

function readAccounts(): DeviceAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeAccount)
      .filter((a): a is DeviceAccount => !!a);
  } catch {
    return [];
  }
}

function writeAccounts(accounts: DeviceAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    /* no-op: приватный режим браузера */
  }
}

/** Все аккаунты, запомненные на этом устройстве. */
export function getDeviceAccounts(): DeviceAccount[] {
  return readAccounts();
}

/** Запоминаем (или перезапоминаем) аккаунт пользователя + его сессию. */
export function rememberDeviceAccount(user: User, session?: Session | null): DeviceAccount {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const username = String(
    metadata.username ?? user.email?.split("@")[0] ?? user.id
  )
    .trim()
    .toLowerCase();
  const accounts = readAccounts();
  const existing = accounts.find((a) => a.id === user.id);
  const pending = readPendingCreds();
  const pendingCreds = pending[username];

  const account: DeviceAccount = {
    id: user.id,
    username,
    nickname: String(metadata.nickname ?? existing?.nickname ?? username),
    avatar_url:
      typeof metadata.avatar_url === "string"
        ? (metadata.avatar_url as string)
        : existing?.avatar_url ?? null,
    email: user.email ?? existing?.email ?? emailFor(username),
    password: existing?.password ?? pendingCreds?.password ?? null,
    winpass: existing?.winpass ?? pendingCreds?.winpass ?? null,
    access_token: session?.access_token ?? existing?.access_token ?? null,
    refresh_token: session?.refresh_token ?? existing?.refresh_token ?? null,
    expires_at: session?.expires_at ?? existing?.expires_at ?? null,
    logged_in_at: new Date().toISOString(),
  };

  if (pendingCreds) {
    delete pending[username];
    writePendingCreds(pending);
  }

  writeAccounts([account, ...accounts.filter((a) => a.id !== account.id)]);
  return account;
}

/** Обновить токены уже запомненного аккаунта (после refreshSession / TOKEN_REFRESHED). */
export function updateDeviceAccountSession(session: Session | null | undefined): void {
  if (!session?.user) return;
  const accounts = readAccounts();
  const target = accounts.find((a) => a.id === session.user.id);
  if (!target) return;
  target.access_token = session.access_token;
  target.refresh_token = session.refresh_token;
  target.expires_at = session.expires_at ?? null;
  writeAccounts(accounts);
}

/** Сохраняем (или обновляем) пароль / WinPass для аккаунта на устройстве. */
export function saveDeviceAccountCreds(
  username: string,
  password: string | null,
  winpass: string | null
): void {
  const clean = username.trim().toLowerCase();
  const accounts = readAccounts();
  const target = accounts.find((a) => a.username === clean || a.id === clean);
  if (target) {
    if (password) target.password = password;
    if (winpass) target.winpass = winpass;
    writeAccounts(accounts);
    return;
  }
  // Аккаунт ещё не попал в список (Auth успел сохранить пароль раньше, чем
  // App получил сессию) — придержим данные до первого rememberDeviceAccount.
  const pending = readPendingCreds();
  pending[clean] = {
    password: password ?? pending[clean]?.password ?? null,
    winpass: winpass ?? pending[clean]?.winpass ?? null,
  };
  writePendingCreds(pending);
}

/**
 * Синхронизировать список аккаунтов на устройстве с /sdcard/WinChat/data/accounts/users.json.
 */
export async function syncDeviceAccounts(account?: DeviceAccount): Promise<void> {
  const accounts = account
    ? [account, ...readAccounts().filter((a) => a.id !== account.id)]
    : readAccounts();
  writeAccounts(accounts);
  try {
    await saveAccountsNative(JSON.stringify(accounts));
  } catch {
    /* no-op: нативный слой недоступен (веб-режим) */
  }
}

/** Загрузить список аккаунтов из /sdcard/WinChat/data/accounts/users.json (Android). */
export async function loadDeviceAccounts(): Promise<DeviceAccount[] | null> {
  try {
    const res = await loadAccountsNative();
    if (!res?.data) return null;
    const parsed = JSON.parse(res.data);
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.accounts)
        ? (parsed.accounts as unknown[])
        : [];
    if (!Array.isArray(rawList)) return null;

    const fileAccounts = rawList
      .map(normalizeAccount)
      .filter((a): a is DeviceAccount => !!a);

    // Файл может быть старше localStorage — сохраняем свежие токены/пароли.
    const local = readAccounts();
    const merged = new Map<string, DeviceAccount>();
    for (const a of fileAccounts) merged.set(a.id, a);
    for (const a of local) {
      const fromFile = merged.get(a.id);
      merged.set(
        a.id,
        fromFile
          ? {
              ...fromFile,
              ...a,
              password: a.password ?? fromFile.password ?? null,
              winpass: a.winpass ?? fromFile.winpass ?? null,
              access_token: a.access_token ?? fromFile.access_token ?? null,
              refresh_token: a.refresh_token ?? fromFile.refresh_token ?? null,
              expires_at: a.expires_at ?? fromFile.expires_at ?? null,
            }
          : a
      );
    }

    const accounts = [...merged.values()];
    if (accounts.length) writeAccounts(accounts);
    return accounts;
  } catch {
    return null;
  }
}
