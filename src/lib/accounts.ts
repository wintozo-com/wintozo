/**
 * Управление аккаунтами на этом устройстве.
 *
 * Храним список всех аккаунтов, на которых пользователь заходил на телефон
 * (Supabase Auth сессии + метаданные профиля). Список синхронизируется с
 * нативным файлом /sdcard/WinChat/data/accounts/users.json через WinChatStorage,
 * чтобы по пути был виден «всем аккаунтам зарегистрированным на этом телефоне».
 */
import type { User } from "@supabase/supabase-js";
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
  logged_in_at: string;
}

const ACCOUNTS_KEY = "winchat_device_accounts";

function readAccounts(): DeviceAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((a) => (a && typeof a === "object" ? (a as DeviceAccount) : null))
      .filter((a): a is DeviceAccount => !!a && typeof a.id === "string");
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

/** Запоминаем (или перезапоминаем) аккаунт пользователя. */
export function rememberDeviceAccount(user: User): DeviceAccount {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const username = String(
    metadata.username ?? user.email?.split("@")[0] ?? user.id
  )
    .trim()
    .toLowerCase();
  const accounts = readAccounts().filter((a) => a.id !== user.id);
  const existing = readAccounts().find((a) => a.id === user.id);
  const account: DeviceAccount = {
    id: user.id,
    username,
    nickname: String(metadata.nickname ?? username),
    avatar_url: typeof metadata.avatar_url === "string" ? (metadata.avatar_url as string) : null,
    email: user.email ?? emailFor(username),
    password: existing?.password ?? null,
    winpass: existing?.winpass ?? null,
    logged_in_at: new Date().toISOString(),
  };
  accounts.unshift(account);
  writeAccounts(accounts);
  return account;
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
  if (!target) return;
  if (password) target.password = password;
  if (winpass) target.winpass = winpass;
  writeAccounts(accounts);
}

/**
 * Синхронизировать список аккаунтов на устройстве с /sdcard/WinChat/data/accounts/users.json.
 */
export async function syncDeviceAccounts(account: DeviceAccount): Promise<void> {
  const accounts = [account, ...readAccounts().filter((a) => a.id !== account.id)];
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
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.accounts) ? (parsed.accounts as DeviceAccount[]) : [];
    if (!Array.isArray(list)) return null;
    const accounts = list
      .map((a) => (a && typeof a === "object" ? (a as DeviceAccount) : null))
      .filter((a): a is DeviceAccount => !!a && typeof a.id === "string");
    if (accounts.length) writeAccounts(accounts);
    return accounts;
  } catch {
    return null;
  }
}
