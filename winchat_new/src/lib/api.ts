import type { MediaDTO } from "./types";

const TOKEN_KEY = "wc_token";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const getToken = () => (typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY));
export const setToken = (t: string | null) => {
  if (t) window.localStorage.setItem(TOKEN_KEY, t);
  else window.localStorage.removeItem(TOKEN_KEY);
};

type Opts = { method?: string; body?: unknown; signal?: AbortSignal };

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      cache: "no-store",
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("Нет соединения с сервером", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? "Ошибка запроса", res.status);
  return data;
}

export async function uploadFile(file: Blob, name?: string): Promise<MediaDTO> {
  const token = getToken();
  const fd = new FormData();
  fd.append("file", file, name ?? (file instanceof File ? file.name : "file"));
  let res: Response;
  try {
    res = await fetch("/api/media", { method: "POST", body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError("Нет соединения с сервером", 0);
  }
  const data = (await res.json().catch(() => ({}))) as MediaDTO & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? "Не удалось загрузить файл", res.status);
  return data;
}
