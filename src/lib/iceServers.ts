/**
 * ICE-серверы для звонков.
 *
 * Один STUN не помогает, когда оба устройства за NAT/мобильным оператором —
 * тогда медиа идёт только через VPN. TURN-релей позволяет соединиться
 * без VPN: трафик идёт через сервер, но остаётся зашифрованным.
 *
 * Рабочий TURN можно задать в настройках:
 * `https://<appname>.metered.live/api/v1/turn/credentials?apiKey=<API_KEY>`.
 * Без него используются встроенные резервы Open Relay (могут быть недоступны
 * из закрытых сетей).
 */

const TURN_URL_KEY = "cordy_turn_credentials_url";
const TURN_SECRET = "openrelayprojectsecret";
const TURN_USER = "cordy";

export function getTurnCredentialsUrl(): string {
  try {
    return localStorage.getItem(TURN_URL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveTurnCredentialsUrl(value: string): void {
  try {
    const url = value.trim();
    if (url) localStorage.setItem(TURN_URL_KEY, url);
    else localStorage.removeItem(TURN_URL_KEY);
  } catch {
    /* приватный режим — просто не сохраняем */
  }
}

function toBase64(buffer: ArrayBuffer): string {
  let binary = "";
  new Uint8Array(buffer).forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

async function staticAuth(): Promise<{ username: string; credential: string } | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const expires = Math.floor(Date.now() / 1000) + 3600;
    const username = `${expires}:${TURN_USER}`;
    const encoder = new TextEncoder();
    const key = await globalThis.crypto.subtle.importKey(
      "raw",
      encoder.encode(TURN_SECRET),
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"]
    );
    const signature = await globalThis.crypto.subtle.sign("HMAC", key, encoder.encode(username));
    return { username, credential: toBase64(signature) };
  } catch {
    return null;
  }
}

function validServer(value: unknown): value is RTCIceServer {
  if (!value || typeof value !== "object") return false;
  const s = value as { urls?: unknown; username?: unknown; credential?: unknown };
  return (
    (typeof s.urls === "string" ||
      (Array.isArray(s.urls) && s.urls.every((u) => typeof u === "string"))) &&
    typeof s.username === "string" &&
    typeof s.credential === "string"
  );
}

/** Проверить сохранённый/указанный URL и вернуть количество ICE-серверов. */
export async function testTurnCredentialsUrl(url: string): Promise<number> {
  const value = url.trim();
  if (!value) throw new Error("Введите ссылку на TURN-ключи");
  if (!/^https?:\/\//i.test(value)) throw new Error("Ссылка должна начинаться с http:// или https://");
  const response = await fetch(value, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Сервер вернул не список ICE-серверов");
  const count = data.filter(validServer).length;
  if (!count) throw new Error("В ответе нет подходящих TURN-серверов");
  return count;
}

async function dynamicServers(): Promise<RTCIceServer[]> {
  const url = getTurnCredentialsUrl();
  if (!url || !/^https?:\/\//i.test(url)) return [];
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return [];
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return [];
    return data.filter(validServer).slice(0, 16);
  } catch {
    return [];
  }
}

/** Актуальные ICE-серверы. Вызывать перед созданием RTCPeerConnection. */
export async function getIceServers(): Promise<RTCIceServer[]> {
  const dynamic = await dynamicServers();
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: "stun:global.stun.twilio.com:3478" },
    ...dynamic,
  ];

  const auth = await staticAuth();
  if (auth) {
    servers.push(
      {
        urls: "turn:staticauth.openrelay.metered.ca:3478?transport=udp",
        username: auth.username,
        credential: auth.credential,
      },
      {
        urls: "turn:staticauth.openrelay.metered.ca:80?transport=udp",
        username: auth.username,
        credential: auth.credential,
      },
      {
        urls: "turn:staticauth.openrelay.metered.ca:443?transport=udp",
        username: auth.username,
        credential: auth.credential,
      },
      {
        urls: "turn:staticauth.openrelay.metered.ca:80?transport=tcp",
        username: auth.username,
        credential: auth.credential,
      },
      {
        urls: "turn:staticauth.openrelay.metered.ca:443?transport=tcp",
        username: auth.username,
        credential: auth.credential,
      },
      {
        urls: "turns:staticauth.openrelay.metered.ca:443?transport=tcp",
        username: auth.username,
        credential: auth.credential,
      }
    );
  }

  // Старые адреса Open Relay — на случай, если рабочая сеть пускает только их.
  servers.push(
    {
      urls: "turn:openrelay.metered.ca:80?transport=udp",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443?transport=udp",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:80",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turns:openrelay.metered.ca:443?transport=tcp",
      username: "openrelayproject",
      credential: "openrelayproject",
    }
  );

  return servers;
}
