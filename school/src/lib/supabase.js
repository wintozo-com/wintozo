import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://bjsjvozhkjktowqizidj.supabase.co";
export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_KEY || "sb_publishable_pQsDC-YJAlRMTtK1KrZrfg_mANAtL7B";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const MISSING_CODES = ["PGRST202", "PGRST205", "42P01", "42883", "PGRST200", "PGRST204"];

export function isMissing(error) {
  if (!error) return false;
  if (MISSING_CODES.includes(error.code)) return true;
  const m = String(error.message || "").toLowerCase();
  return m.includes("could not find the") || m.includes("schema cache") || m.includes("does not exist");
}

export function isNetwork(error) {
  if (!error) return false;
  const m = String(error.message || "").toLowerCase();
  return m.includes("failed to fetch") || m.includes("networkerror") || m.includes("network request") || m.includes("load failed");
}

export function humanError(error) {
  if (!error) return "";
  if (isNetwork(error)) return "Нет связи с сервером. Проверь интернет.";
  if (isMissing(error)) return "База данных ещё не настроена. Открой Настройки, раздел «База данных».";
  const msg = String(error.message || error.details || "Что-то пошло не так");
  return msg;
}

export class AppError extends Error {
  constructor(error) {
    super(humanError(error));
    this.name = "AppError";
    this.setup = isMissing(error);
    this.network = isNetwork(error);
  }
}

// Вызов серверной функции с понятной ошибкой
export async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new AppError(error);
  return data;
}

// Проверка, готов ли сервер: ok | setup | offline | error
export async function checkBackend() {
  try {
    const t = await supabase.from("winchat_raspisanie").select("id").limit(1);
    if (t.error) {
      if (isNetwork(t.error)) return "offline";
      return isMissing(t.error) ? "setup" : "error";
    }
    const f = await supabase.rpc("cordy_me", { p_token: "00000000-0000-0000-0000-000000000000" });
    if (f.error) {
      if (isNetwork(f.error)) return "offline";
      return isMissing(f.error) ? "setup" : "error";
    }
    const g = await supabase.from("domaska").select("id").limit(1);
    if (g.error) return isMissing(g.error) ? "setup" : "error";
    const h = await supabase.from("nik_admin").select("id").limit(1);
    if (h.error) return isMissing(h.error) ? "setup" : "error";
    const m = await supabase.from("cordy_messeges").select("id").limit(1);
    if (m.error) return isMissing(m.error) ? "setup" : "error";
    return "ok";
  } catch {
    return "offline";
  }
}
