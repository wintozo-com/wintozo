import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { callSupabase, supabase, type ChatItem, type Profile } from "../lib/supabase";
import { uuid } from "../lib/utils";
import { devLog } from "../lib/devLogs";
import { pushCallLog } from "../lib/callLogs";
import { getSelectedAudioInput } from "../lib/audioDevices";
import { getIceServers } from "../lib/iceServers";
import { CordyRelay, type RelayPacket } from "../lib/cordyRelay";
import { encodeCallContent, type CallLogStatus } from "../lib/callMessages";

/** Вид звонка: голосовой или с камерой. */
export type CallKind = "voice" | "video";

/** Состояния звонка. */
export type CallStatus = "idle" | "outgoing" | "incoming" | "connecting" | "active";

export interface IncomingCall {
  callId: string;
  from: Profile;
  kind: CallKind;
}

/** Роль в звонке: инициатор или принимающий. Обе стороны говорят одновременно. */
export type CallRole = "caller" | "otveter";

/** Сигнал через отдельный сервер звонков. */
export interface CallSignal {
  type:
    | "call_offer"
    | "call_answer"
    | "call_candidate"
    | "call_end"
    | "call_accepted"
    | "call_relay_start";
  id?: string;
  callId: string;
  chatId?: string;
  from: string;
  to: string;
  kind?: CallKind;
  /** Кто отправил сигнал: caller (звонит) или otveter (отвечает). */
  role?: CallRole;
  /** web — вкладка/приложение, native — Android-сервис входящего звонка. */
  source?: "web" | "native";
  sdp?: string;
  candidate?: RTCIceCandidateInit;
  /** Устройство/вкладка, отправившая сигнал: аккаунт может быть в нескольких сессиях. */
  deviceId?: string;
  /** Причина завершения: таймаут другой сессии не должен рвать принятый звонок. */
  reason?: "decline" | "timeout" | "end" | "error";
}

/** Длительность «дозвона» до автоотмены/автоотка. */
const CALL_TIMEOUT_MS = 43_000;

/** Подсказка для мобильного Chrome при открытии сайта по http://192.168.x.x. */
const INSECURE_CALL_HINT =
  "Звонки по http://192.168.x.x не работают: в Chrome откройте chrome://flags/#unsafely-treat-insecure-origin-as-secure, добавьте адрес сайта вместе с http:// и портом, перезапустите браузер и разрешите микрофон.";

/** Строка таблицы call_signals → внутренний сигнал звонка. */
function rowToSignal(row: Record<string, unknown>): CallSignal {
  let candidate: RTCIceCandidateInit | undefined;
  const rawCandidate = row.candidate;
  if (typeof rawCandidate === "string") {
    try {
      candidate = JSON.parse(rawCandidate) as RTCIceCandidateInit;
    } catch {
      candidate = undefined;
    }
  } else if (rawCandidate && typeof rawCandidate === "object") {
    candidate = rawCandidate as RTCIceCandidateInit;
  }
  return {
    type: (row.event as CallSignal["type"]) ?? "call_end",
    id: row.id ? String(row.id) : undefined,
    callId: String(row.call_id ?? ""),
    chatId: row.chat_id ? String(row.chat_id) : undefined,
    from: String(row.from_user ?? ""),
    to: String(row.to_user ?? ""),
    kind: (row.kind as CallKind) ?? undefined,
    role: (row.role as CallRole) ?? undefined,
    source: row.source === "native" ? "native" : "web",
    sdp: typeof row.sdp === "string" ? row.sdp : undefined,
    candidate,
    deviceId: typeof row.device_id === "string" ? row.device_id : undefined,
    reason: (row.reason as CallSignal["reason"]) ?? undefined,
  };
}

const recentCallLogs = new Map<string, number>();

function callLog(message: string, level: "log" | "warn" | "error" | "debug" = "log") {
  // Одинаковые строки (например, повторяющиеся 401 от TURN) не должны
  // заливать консоль/лог-панель каждые пару секунд.
  const now = Date.now();
  const previous = recentCallLogs.get(message) ?? 0;
  if (now - previous < 5_000) return;
  recentCallLogs.set(message, now);
  if (recentCallLogs.size > 300) {
    for (const [key, at] of recentCallLogs) {
      if (now - at > 60_000) recentCallLogs.delete(key);
    }
  }
  const line = `[CordyCall] ${message}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else if (level === "debug") console.debug(line);
  else console.log(line);
  devLog(message, level === "log" ? "info" : level);
  pushCallLog(message);
}

/** Чистка call_signals: звонок не должен оставлять мусор в Supabase. */
const CALL_PURGE_DELAY_MS = 15_000;
const CALL_PURGE_RETRY_MS = 30_000;
const STALE_CALL_SIGNAL_MS = 10 * 60_000;
let staleCallSignalsPurged = false;

async function purgeCallSignals(callId: string, attempt = 0): Promise<void> {
  if (!callId) return;
  try {
    const { error } = await callSupabase.from("call_signals").delete().eq("call_id", callId);
    if (!error) return;
  } catch {
    /* сеть недоступна — попробуем ещё раз */
  }
  if (attempt < 2) {
    window.setTimeout(() => void purgeCallSignals(callId, attempt + 1), 5_000);
  }
}

/** Удалить сигналы завершённого звонка с сервера (с задержкой, чтобы call_end дошёл). */
function scheduleCallSignalsPurge(callId: string | null): void {
  if (!callId || typeof window === "undefined") return;
  window.setTimeout(() => void purgeCallSignals(callId), CALL_PURGE_DELAY_MS);
  window.setTimeout(() => void purgeCallSignals(callId), CALL_PURGE_RETRY_MS);
}

/** При запуске приложения убрать сигналы давно завершённых звонков. */
async function purgeStaleCallSignals(): Promise<void> {
  if (staleCallSignalsPurged || typeof window === "undefined") return;
  staleCallSignalsPurged = true;
  const cutoff = new Date(Date.now() - STALE_CALL_SIGNAL_MS).toISOString();
  try {
    await callSupabase.from("call_signals").delete().lt("created_at", cutoff);
  } catch {
    /* no-op */
  }
}

/** Стабильный id вкладки/устройства: отличает сессии одного аккаунта. */
const CALL_DEVICE_KEY = "cordy_call_device_id";
let cachedCallDeviceId: string | null = null;
function callDeviceId(): string {
  if (cachedCallDeviceId) return cachedCallDeviceId;
  let id = "";
  if (typeof window !== "undefined") {
    try {
      id = window.sessionStorage.getItem(CALL_DEVICE_KEY) ?? "";
    } catch {
      /* приватный режим — работаем без сохранения */
    }
  }
  if (!id) {
    id = uuid();
    try {
      window.sessionStorage.setItem(CALL_DEVICE_KEY, id);
    } catch {
      /* no-op */
    }
  }
  cachedCallDeviceId = id;
  return id;
}

/** Получить медиаstream нужного вида (микрофон / микрофон + камера). */
async function acquireMedia(kind: CallKind): Promise<MediaStream> {
  // Браузер разрешает микрофон/камеру только в безопасном контексте:
  // https:// или localhost. Обычный http://192.168.x.x не подходит.
  if (typeof window !== "undefined" && !window.isSecureContext) {
    const err = new Error("insecure-context");
    err.name = "InsecureContext";
    throw err;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    const err = new Error("media-unavailable");
    err.name = "MediaUnavailable";
    throw err;
  }
  const selectedMic = getSelectedAudioInput();
  const audio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    // Раньше стоял `ideal`: Chrome молча подменял выбранный микрофон
    // системным по умолчанию, из-за чего с ПК шла тишина.
    ...(selectedMic ? { deviceId: { exact: selectedMic } } : {}),
  };
  let stream: MediaStream;
  try {
    stream =
      kind === "video"
        ? await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
            audio,
          })
        : await navigator.mediaDevices.getUserMedia({ audio });
  } catch (e) {
    if (selectedMic && e instanceof DOMException && e.name === "OverconstrainedError") {
      callLog(
        `selected microphone unavailable (${e.message}), falling back to default`,
        "warn"
      );
      stream =
        kind === "video"
          ? await navigator.mediaDevices.getUserMedia({
              video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: { echoCancellation: true, noiseSuppression: true },
            })
          : await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true },
            });
    } else {
      throw e;
    }
  }
  const track = stream.getAudioTracks()[0];
  if (!track) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error("no-audio");
  }
  const settings = track.getSettings();
  callLog(
    `local audio: label="${track.label || "—"}" deviceId=${settings.deviceId ?? "—"} enabled=${track.enabled} muted=${track.muted} ready=${track.readyState} selected=${selectedMic || "auto"}`
  );
  if (selectedMic && settings.deviceId && settings.deviceId !== selectedMic) {
    callLog(
      `browser ignored selected microphone: wanted=${selectedMic} got=${settings.deviceId}`,
      "warn"
    );
  }
  if (track.muted || track.readyState !== "live") {
    callLog("local microphone is muted or not live — other side will hear silence", "warn");
  }
  return stream;
}

/** Минимальный чат для звонка, когда приложение открыто не в этом диалоге. */
function syntheticChat(chatId: string, peer: Profile): ChatItem {
  return {
    id: chatId,
    isGroup: false,
    title: peer.nickname || `@${peer.username}`,
    description: null,
    avatarUrl: peer.avatar_url,
    other: peer,
    members: [peer],
    ownerId: null,
    lastMessage: null,
    updatedAt: "",
  };
}

/**
 * Глобальная сессия звонка: не привязана к открытому чату.
 *
 * Сигнализация — через отдельный Supabase-сервер и таблицу `call_signals`,
 * медиа — через WebRTC (RTCPeerConnection). Оверлей рендерится на уровне
 * всего приложения, поэтому звонок видно из любого чата/экрана.
 */
export function useCalls(me: Profile | null) {
  const [status, setStatusState] = useState<CallStatus>("idle");
  const statusRef = useRef<CallStatus>("idle");
  const setStatus = useCallback((s: CallStatus) => {
    if (s === "active" && statusRef.current !== "active") {
      connectedAtRef.current = Date.now();
    }
    statusRef.current = s;
    setStatusState(s);
    callLog(`status: ${s}`);
  }, []);

  const [kind, setKindState] = useState<CallKind>("voice");
  const kindRef = useRef<CallKind>("voice");
  const setKind = useCallback((k: CallKind) => {
    kindRef.current = k;
    setKindState(k);
  }, []);

  const [role, setRoleState] = useState<CallRole | null>(null);
  const roleRef = useRef<CallRole | null>(null);
  const setRole = useCallback((r: CallRole | null) => {
    roleRef.current = r;
    setRoleState(r);
  }, []);

  const [activeChat, setActiveChat] = useState<ChatItem | null>(null);
  const [incoming, setIncomingState] = useState<IncomingCall | null>(null);
  const incomingRef = useRef<IncomingCall | null>(null);
  const setIncoming = useCallback((v: IncomingCall | null) => {
    incomingRef.current = v;
    setIncomingState(v);
  }, []);

  const [peerStream, setPeerStreamState] = useState<MediaStream | null>(null);
  const peerStreamRef = useRef<MediaStream | null>(null);
  const setPeerStream = useCallback((s: MediaStream | null) => {
    peerStreamRef.current = s;
    setPeerStreamState(s);
  }, []);

  const [localStream, setLocalStreamState] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const setLocalStream = useCallback((s: MediaStream | null) => {
    localStreamRef.current = s;
    setLocalStreamState(s);
  }, []);

  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [iceState, setIceState] = useState("");
  const [callStats, setCallStats] = useState({ outbound: 0, inbound: 0, pair: "" });

  const callIdRef = useRef<string | null>(null);
  const chatIdRef = useRef<string | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingOfferRef = useRef<{ sdp: string; callId: string; kind: CallKind } | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const channelRef = useRef<RealtimeChannel[]>([]);
  const broadcastChannelRef = useRef<RealtimeChannel | null>(null);
  const broadcastReadyRef = useRef(false);
  const mainBroadcastRef = useRef<RealtimeChannel | null>(null);
  const mainBroadcastReadyRef = useRef(false);
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const iceErrorsRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<number[]>([]);
  const acceptCallRef = useRef<(() => void) | null>(null);
  const relayRef = useRef<CordyRelay | null>(null);
  const relayStartedRef = useRef(false);
  const zeroRtpTicksRef = useRef(0);
  /** Когда звонок реально соединился — для длительности в журнале чата. */
  const connectedAtRef = useRef<number | null>(null);
  /** Один звонок = одна запись в чате (защита от дублей). */
  const callLogWrittenRef = useRef<Set<string>>(new Set());
  /** Оффер реально ушёл собеседнику — только тогда пишем запись в чат. */
  const offerSentRef = useRef(false);

  const meRef = useRef<Profile | null>(me);
  meRef.current = me;
  const chatRef = useRef<ChatItem | null>(activeChat);
  chatRef.current = activeChat;
  const peerIdRef = useRef<string>("");

  const rememberChat = useCallback((chat: ChatItem) => {
    chatRef.current = chat;
    chatIdRef.current = chat.id;
    peerIdRef.current = chat.other?.id ?? "";
    setActiveChat(chat);
  }, []);

  /**
   * Записать событие звонка в чат. Пишет только инициатор — так у обоих
   * участников появляется ровно одна запись (собеседник видит её как входящую).
   */
  const writeCallLog = useCallback((outcome: CallLogStatus) => {
    if (roleRef.current !== "caller" || !offerSentRef.current) return;
    const callId = callIdRef.current;
    const chatId = chatIdRef.current;
    const meId = meRef.current?.id;
    if (!callId || !chatId || !meId) return;
    if (callLogWrittenRef.current.has(callId)) return;
    callLogWrittenRef.current.add(callId);

    const duration = connectedAtRef.current
      ? Math.max(0, Math.round((Date.now() - connectedAtRef.current) / 1000))
      : 0;
    const content = encodeCallContent({
      dir: "out",
      kind: kindRef.current,
      status: outcome,
      duration,
    });
    callLog(`call log: ${outcome}, ${duration}s`, "debug");
    void supabase
      .from("messages")
      .insert({ chat_id: chatId, sender_id: meId, content })
      .then(({ error }) => {
        if (error) callLog(`call log insert failed: ${error.message}`, "warn");
      });
  }, []);

  /** Завершить медиа/сигнализацию текущей сессии. */
  const cleanup = useCallback(() => {
    const endedCallId = callIdRef.current;
    callIdRef.current = null;
    pendingOfferRef.current = null;
    pendingCandidatesRef.current = [];
    iceErrorsRef.current.clear();
    peerStreamRef.current = null;
    setPeerStream(null);
    const pc = pcRef.current;
    pcRef.current = null;
    pc?.close();
    const stream = localStreamRef.current;
    localStreamRef.current = null;
    setLocalStream(null);
    stream?.getTracks().forEach((t) => t.stop());
    relayRef.current?.stop();
    relayRef.current = null;
    relayStartedRef.current = false;
    zeroRtpTicksRef.current = 0;
    connectedAtRef.current = null;
    offerSentRef.current = false;
    setStatus("idle");
    setElapsed(0);
    setIceState("");
    setCallStats({ outbound: 0, inbound: 0, pair: "" });
    setRole(null);
    scheduleCallSignalsPurge(endedCallId);
  }, [setLocalStream, setPeerStream, setRole, setStatus]);

  const sendSignal = useCallback((sig: CallSignal) => {
    callLog(
      `signal out: ${sig.type} callId=${sig.callId} role=${sig.role ?? "none"}`,
      "debug"
    );
    const payload: CallSignal = {
      ...sig,
      id: sig.id ?? uuid(),
      chatId: sig.chatId ?? chatIdRef.current ?? undefined,
      role: sig.role ?? roleRef.current ?? undefined,
      deviceId: sig.deviceId ?? callDeviceId(),
      source: sig.source ?? "web",
    };

    // Три канала доставки одного и того же сигнала (дубли отсекаются по id):
    //   1. REST → call_signals на сервере звонков;
    //   2. broadcast через сервер звонков;
    //   3. broadcast через основной сервер (резерв, если RTP снова 0/0).
    const sendVia = (
      getChannel: () => RealtimeChannel | null,
      isReady: () => boolean,
      label: string,
      onGiveUp: () => void,
      attempt = 0
    ): void => {
      const channel = getChannel();
      if (!channel || !isReady()) {
        if (attempt < 6) {
          window.setTimeout(() => sendVia(getChannel, isReady, label, onGiveUp, attempt + 1), 250);
        } else {
          callLog(`${label} unavailable: ${payload.type}`, "error");
          onGiveUp();
        }
        return;
      }
      void channel
        .send({ type: "broadcast", event: "signal", payload })
        .then((result) => {
          if (result === "ok") {
            callLog(`signal sent via ${label}: ${payload.type}`, "debug");
          } else if (attempt < 3) {
            window.setTimeout(() => sendVia(getChannel, isReady, label, onGiveUp, attempt + 1), 300);
          } else {
            callLog(`${label} send failed: ${payload.type} result=${result}`, "error");
            onGiveUp();
          }
        });
    };

    const sendViaMain = () =>
      sendVia(
        () => mainBroadcastRef.current,
        () => mainBroadcastReadyRef.current,
        "main broadcast (backup 3)",
        () => callLog(`all signal channels failed: ${payload.type}`, "error")
      );

    const sendViaBroadcast = () =>
      sendVia(
        () => broadcastChannelRef.current,
        () => broadcastReadyRef.current,
        "calls broadcast (backup 2)",
        sendViaMain
      );

    void (async () => {
      try {
        const { error } = await callSupabase.from("call_signals").insert({
          id: payload.id,
          chat_id: payload.chatId ?? "",
          event: payload.type,
          call_id: payload.callId,
          from_user: payload.from,
          to_user: payload.to,
          device_id: payload.deviceId ?? null,
          kind: payload.kind ?? "voice",
          role: payload.role ?? null,
          source: payload.source ?? "web",
          sdp: payload.sdp ?? null,
          candidate: payload.candidate ?? null,
          reason: payload.reason ?? null,
        });
        if (error) {
          callLog(`REST signal failed: ${payload.type} error=${error.message}`, "warn");
          sendViaBroadcast();
        }
      } catch {
        // supabase-js иногда выбрасывает TypeError вместо error-объекта.
        callLog(`REST signal failed: ${payload.type} — using broadcast`, "warn");
        sendViaBroadcast();
      }
    })();
  }, []);

  /**
   * Резервный аудиоканал: PCM через Supabase Realtime.
   * Включается, когда WebRTC не дал ни одного RTP-байта (например, в РФ без VPN),
   * а сигналинг через Supabase при этом работает.
   */
  const startRelay = useCallback(() => {
    if (relayStartedRef.current) return;
    const track = localStreamRef.current?.getAudioTracks()[0];
    const channel = mainBroadcastRef.current;
    if (!track || !channel || !mainBroadcastReadyRef.current) {
      callLog("audio relay skipped: no local track or realtime channel", "warn");
      return;
    }
    if (!relayRef.current) {
      relayRef.current = new CordyRelay({
        getChannel: () => mainBroadcastRef.current,
        getCallId: () => callIdRef.current ?? "",
        getFrom: () => meRef.current?.id ?? "",
        getTo: () => peerIdRef.current,
        onRemoteStream: (stream) => setPeerStream(stream),
      });
    }
    if (!relayRef.current.start(track)) {
      callLog("audio relay start failed", "error");
      return;
    }
    relayStartedRef.current = true;
    relayRef.current.markPlaying();
    callLog("connecting in server 1 : error", "warn");
    callLog("truing connect in server 2 . Connected.");
    sendSignal({
      type: "call_relay_start",
      callId: callIdRef.current ?? "",
      chatId: chatIdRef.current ?? undefined,
      from: meRef.current?.id ?? "",
      to: peerIdRef.current,
      kind: kindRef.current,
      role: roleRef.current ?? undefined,
    });
  }, [sendSignal, setPeerStream]);

  /* ---------- сигналы звонка с отдельного сервера ---------- */
  useEffect(() => {
    const userId = me?.id;
    if (!userId) return;

    const handleSignal = async (sig: CallSignal) => {
      // Realtime и резервный опрос могут принести одну и ту же запись.
      if (sig.id) {
        if (seenSignalsRef.current.has(sig.id)) return;
        seenSignalsRef.current.add(sig.id);
      }
      // Таблица отдаёт свои же строки всем подписчикам, включая отправителя.
      if (sig.from === userId && sig.deviceId === callDeviceId()) return;
      callLog(
        `signal received: ${sig.type} callId=${sig.callId} role=${sig.role ?? "none"} source=${sig.source ?? "web"} from=${sig.from} device=${sig.deviceId ?? "none"}`,
        "debug"
      );

      if (sig.type === "call_offer") {
        if (sig.from === userId) return;
        if (callIdRef.current && sig.callId !== callIdRef.current) return;
        callIdRef.current = sig.callId;
        chatIdRef.current = sig.chatId ?? null;
        peerIdRef.current = sig.from;
        setRole("otveter");
        const fallback: Profile = {
          id: sig.from,
          username: sig.from,
          nickname: "Звонок",
          avatar_url: null,
          bio: null,
          created_at: "",
        };
        const inc: IncomingCall = { callId: sig.callId, from: fallback, kind: sig.kind ?? "voice" };
        setIncoming(inc);
        pendingOfferRef.current = { sdp: sig.sdp ?? "", callId: sig.callId, kind: inc.kind };
        setKind(inc.kind);
        // Статус выставляем синхронно: native-ответ может прийти следующим
        // сигналом из той же пачки и должен сразу начать соединение.
        setStatus("incoming");
        if (sig.chatId) {
          const { data } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", sig.from)
            .maybeSingle();
          const peer = (data as Profile | null) ?? fallback;
          const next: IncomingCall = { ...inc, from: peer };
          if (incomingRef.current?.callId !== sig.callId) return;
          setIncoming(next);
          rememberChat(syntheticChat(sig.chatId, peer));
        }
        return;
      }

      if (sig.type === "call_relay_start") {
        if (sig.from === userId || sig.callId !== callIdRef.current) return;
        callLog("relay start requested by peer", "warn");
        startRelay();
        return;
      }

      if (sig.type === "call_accepted") {
        if (sig.from !== userId) return;
        // Ответил Android-сервис, когда приложение было свёрнуто: здесь нужно
        // не снимать входящий экран, а реально установить соединение.
        if (sig.source === "native" && statusRef.current === "incoming") {
          callLog("native answer detected — accepting in WebView", "warn");
          acceptCallRef.current?.();
          return;
        }
        if (sig.deviceId === callDeviceId()) return;
        if (statusRef.current !== "incoming") return;
        cleanup();
        setIncoming(null);
        return;
      }

      const callId = callIdRef.current;
      if (!callId || sig.callId !== callId) return;

      if (sig.type === "call_answer") {
        if (statusRef.current !== "outgoing" && statusRef.current !== "connecting") return;
        const pc = pcRef.current;
        if (!pc) return;
        try {
          await pc.setRemoteDescription({ type: "answer", sdp: sig.sdp ?? "" });
        } catch {
          return;
        }
        setStatus("active");
        return;
      }

      if (sig.type === "call_candidate") {
        const pc = pcRef.current;
        const candidate = sig.candidate;
        if (!pc || !candidate?.candidate) return;
        try {
          if (pc.remoteDescription) await pc.addIceCandidate(candidate);
          else pendingCandidatesRef.current.push(candidate);
          callLog(`ice candidate added from ${sig.role ?? "unknown"}`, "debug");
        } catch (e) {
          callLog(`ice candidate failed: ${e instanceof Error ? e.message : String(e)}`, "warn");
        }
        return;
      }

      if (sig.type === "call_end") {
        if (
          (sig.reason === "timeout" || sig.reason === "error") &&
          statusRef.current === "active"
        ) return;
        callLog(
          `call end received: callId=${sig.callId} reason=${sig.reason ?? "none"} status=${statusRef.current} from=${sig.from} device=${sig.deviceId ?? "none"}`,
          "warn"
        );
        // Запись в чат делает инициатор: у собеседника она появится как входящая.
        const wasActive = statusRef.current === "active";
        writeCallLog(
          wasActive
            ? "completed"
            : sig.reason === "decline"
              ? "declined"
              : sig.reason === "timeout"
                ? "missed"
                : "cancelled"
        );
        cleanup();
        setIncoming(null);
      }
    };

    const subscribe = (filter: string) => {
      const channel = callSupabase.channel(`call:${userId}:${filter}`);
      channelRef.current.push(channel);
      channel
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "call_signals", filter },
          (p) => void handleSignal(rowToSignal(p.new as Record<string, unknown>))
        )
        .subscribe((state) => {
          callLog(`call server ${filter}: ${state}`, state === "SUBSCRIBED" ? "log" : "debug");
        });
    };
    subscribe(`to_user=eq.${userId}`);
    subscribe(`from_user=eq.${userId}`);

    // Резервная отправка через broadcast: REST может падать с connection reset,
    // а WebSocket в этом же браузере работает.
    const broadcast = callSupabase.channel("cordy-call-signal");
    broadcastChannelRef.current = broadcast;
    broadcastReadyRef.current = false;
    channelRef.current.push(broadcast);
    broadcast
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        const sig = payload as CallSignal;
        if (!sig?.callId) return;
        if (sig.to !== userId && sig.from !== userId) return;
        void handleSignal(sig);
      })
      .subscribe((state) => {
        broadcastReadyRef.current = state === "SUBSCRIBED";
        callLog(`call broadcast channel: ${state}`, state === "SUBSCRIBED" ? "log" : "debug");
      });

    // Резерв 3: тот же сигнал через основной сервер. Он уже используется
    // чатами, поэтому его WebSocket почти всегда доступен.
    const mainBroadcast = supabase.channel("cordy-call-signal-main");
    mainBroadcastRef.current = mainBroadcast;
    mainBroadcastReadyRef.current = false;
    mainBroadcast
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        const sig = payload as CallSignal;
        if (!sig?.callId) return;
        if (sig.to !== userId && sig.from !== userId) return;
        void handleSignal(sig);
      })
      .on("broadcast", { event: "relay" }, ({ payload }) => {
        const packet = payload as RelayPacket;
        if (!packet?.callId || packet.to !== userId) return;
        if (packet.callId !== callIdRef.current) return;
        relayRef.current?.play(packet);
      })
      .subscribe((state) => {
        mainBroadcastReadyRef.current = state === "SUBSCRIBED";
        callLog(`main broadcast channel: ${state}`, state === "SUBSCRIBED" ? "log" : "debug");
      });

    // Резервный канал: если WebSocket Realtime не доставляет события
    // (Capacitor WebView, мобильный браузер), читаем новые строки через REST.
    // Смотрим чуть назад, чтобы подхватить звонок, пришедший до открытия чата.
    let since = new Date(Date.now() - CALL_TIMEOUT_MS).toISOString();
    const pollSignals = async () => {
      const { data, error } = await callSupabase
        .from("call_signals")
        .select("*")
        .or(`to_user.eq.${userId},from_user.eq.${userId}`)
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .limit(100);
      if (error) {
        callLog(`call server poll failed: ${error.message}`, "warn");
        return;
      }
      for (const row of data ?? []) {
        const created = typeof row.created_at === "string" ? row.created_at : "";
        if (created && created > since) since = created;
        void handleSignal(rowToSignal(row as Record<string, unknown>));
      }
    };
    void pollSignals();
    const pollTimer = window.setInterval(() => void pollSignals(), 1500);

    return () => {
      window.clearInterval(pollTimer);
      channelRef.current.forEach((ch) => void callSupabase.removeChannel(ch));
      channelRef.current = [];
      broadcastChannelRef.current = null;
      broadcastReadyRef.current = false;
      if (mainBroadcastRef.current) void supabase.removeChannel(mainBroadcastRef.current);
      mainBroadcastRef.current = null;
      mainBroadcastReadyRef.current = false;
    };
  }, [me?.id, cleanup, rememberChat, setIncoming, setKind, setRole, setStatus, startRelay, writeCallLog]);

  /* ---------- уборка старых сигналов звонков ---------- */
  useEffect(() => {
    if (!me?.id) return;
    void purgeStaleCallSignals();
  }, [me?.id]);

  /* ---------- таймауты звонка ---------- */
  useEffect(() => {
    const timers: number[] = [];
    timersRef.current = timers;
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    if (status === "incoming") {
      later(() => {
        sendSignal({
          type: "call_end",
          callId: callIdRef.current ?? "",
          from: meRef.current?.id ?? "",
          to: peerIdRef.current,
          chatId: chatIdRef.current ?? undefined,
          kind: kindRef.current,
          reason: "timeout",
        });
        cleanup();
        setIncoming(null);
      }, CALL_TIMEOUT_MS);
    }
    if (status === "outgoing") {
      later(() => {
        writeCallLog("missed");
        // Сообщаем собеседнику, что дозвон не удался, иначе он будет звонить
        // до собственного таймаута.
        sendSignal({
          type: "call_end",
          callId: callIdRef.current ?? "",
          from: meRef.current?.id ?? "",
          to: peerIdRef.current,
          chatId: chatIdRef.current ?? undefined,
          kind: kindRef.current,
          reason: "timeout",
        });
        cleanup();
        setIncoming(null);
      }, CALL_TIMEOUT_MS);
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [status, cleanup, sendSignal, setIncoming, writeCallLog]);

  /* ---------- таймер длительности звонка ---------- */
  useEffect(() => {
    if (status !== "active") return;
    setElapsed(0);
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [status]);

  /* ---------- статистика RTP: кто реально шлёт/принимает звук ---------- */
  useEffect(() => {
    if (status !== "active") {
      zeroRtpTicksRef.current = 0;
      return;
    }
    const t = window.setInterval(() => {
      const pc = pcRef.current;
      if (!pc) return;
      void pc.getStats().then((report) => {
        let outbound = 0;
        let inbound = 0;
        let pair = "";
        const candidates = new Map<string, string>();
        const stats: Array<{
          type: string;
          id: string;
          kind?: string;
          mediaType?: string;
          bytesSent?: number;
          bytesReceived?: number;
          state?: string;
          nominated?: boolean;
          localCandidateId?: string;
          remoteCandidateId?: string;
        }> = [];
        report.forEach((raw) => {
          const s = raw as RTCStats & {
            kind?: string;
            mediaType?: string;
            bytesSent?: number;
            bytesReceived?: number;
            state?: string;
            nominated?: boolean;
            candidateType?: string;
            protocol?: string;
            localCandidateId?: string;
            remoteCandidateId?: string;
          };
          stats.push({
            type: s.type,
            id: s.id,
            kind: s.kind,
            mediaType: s.mediaType,
            bytesSent: s.bytesSent,
            bytesReceived: s.bytesReceived,
            state: s.state,
            nominated: s.nominated,
            localCandidateId: s.localCandidateId,
            remoteCandidateId: s.remoteCandidateId,
          });
          if (s.type === "local-candidate" || s.type === "remote-candidate") {
            candidates.set(s.id, `${s.candidateType ?? "?"}/${s.protocol ?? "?"}`);
          }
        });
        stats.forEach((s) => {
          const isAudio = s.kind === "audio" || s.mediaType === "audio";
          if (s.type === "outbound-rtp" && isAudio) outbound += Number(s.bytesSent ?? 0);
          if (s.type === "inbound-rtp" && isAudio) inbound += Number(s.bytesReceived ?? 0);
          if (s.type === "candidate-pair" && s.state === "succeeded") {
            const local = candidates.get(s.localCandidateId ?? "") ?? "?";
            const remote = candidates.get(s.remoteCandidateId ?? "") ?? "?";
            pair = `${local} -> ${remote}${s.nominated ? " selected" : ""}`;
          }
        });
        setCallStats({ outbound, inbound, pair: pair.trim() });
        if (inbound > 0) {
          // Входящий RTP идёт — слышимость есть, релей не нужен.
          zeroRtpTicksRef.current = 0;
          callLog(`rtp up ${outbound} down ${inbound} ${pair}`, "debug");
        } else if (relayStartedRef.current === false) {
          // Три проверки подряд (≈6 сек) без входящего RTP — WebRTC не проходит,
          // переключаем голос на бесплатный релей через Supabase Realtime.
          zeroRtpTicksRef.current += 1;
          if (zeroRtpTicksRef.current >= 3) startRelay();
        }
      });
    }, 2000);
    return () => window.clearInterval(t);
  }, [status, startRelay]);

  /* ---------- выход из сессии при размонтировании ---------- */
  useEffect(
    () => () => {
      channelRef.current.forEach((ch) => void callSupabase.removeChannel(ch));
      channelRef.current = [];
      broadcastChannelRef.current = null;
      broadcastReadyRef.current = false;
      if (mainBroadcastRef.current) void supabase.removeChannel(mainBroadcastRef.current);
      mainBroadcastRef.current = null;
      mainBroadcastReadyRef.current = false;
      cleanup();
    },
    [cleanup]
  );

  /* ---------- начать исходящий звонок ---------- */
  const startCall = useCallback(
    async (chat: ChatItem, k: CallKind) => {
      if (statusRef.current !== "idle") return;
      const peer = chat.other;
      if (!peer || chat.isGroup || chat.isSaved || !meRef.current) return;
      setError(null);
      setMuted(false);
      setCamOff(false);
      rememberChat(chat);
      const callId = uuid();
      callIdRef.current = callId;
      offerSentRef.current = false;
      kindRef.current = k;
      setKind(k);
      setRole("caller");
      setStatus("outgoing");
      try {
        const stream = await acquireMedia(k);
        localStreamRef.current = stream;
        setLocalStream(stream);
        const iceServers = await getIceServers();
        callLog(
          `ice servers: ${iceServers.map((s) => (Array.isArray(s.urls) ? s.urls.join(",") : s.urls)).join(" | ")}`,
          "debug"
        );
        const pc = new RTCPeerConnection({ iceServers });
        pcRef.current = pc;
        pc.onicecandidate = (e) => {
          const cand = e.candidate;
          const id = callIdRef.current;
          if (!cand || !id) return;
          const json = cand.toJSON();
          callLog(
            `ice candidate: type=${cand.type} protocol=${cand.protocol} address=${cand.address ?? ""}:${cand.port ?? ""}`,
            "debug"
          );
          sendSignal({
            type: "call_candidate",
            callId: id,
            chatId: chatIdRef.current ?? undefined,
            from: meRef.current?.id ?? "",
            to: peer.id,
            candidate: json,
          });
        };
        pc.oniceconnectionstatechange = () => {
          setIceState(pc.iceConnectionState);
          callLog(`ice state: ${pc.iceConnectionState}`, "debug");
        };
        pc.ontrack = (e) => {
          const stream = e.streams[0] ?? new MediaStream([e.track]);
          callLog(
            `track received: ${e.track.kind} streams=${e.streams.length} enabled=${e.track.enabled}`,
            "debug"
          );
          e.track.enabled = true;
          setPeerStream(stream);
        };
        pc.onicecandidateerror = (e) => {
          if (e.errorCode === 401) {
            const key = "turn-401";
            if (iceErrorsRef.current.has(key)) return;
            iceErrorsRef.current.add(key);
            callLog("turn auth failed (401) — relay fallback will carry audio", "warn");
            return;
          }
          const key = `${e.url ?? ""}:${e.errorCode}`;
          if (iceErrorsRef.current.has(key)) return;
          iceErrorsRef.current.add(key);
          callLog(
            `ice candidate error: ${e.errorCode} ${e.errorText ?? ""} url=${e.url ?? ""}`,
            "warn"
          );
        };
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        callLog(
          `caller tracks added: ${pc.getSenders().map((s) => s.track?.kind ?? "none").join(", ")}`
        );
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal({
          type: "call_offer",
          callId,
          chatId: chatIdRef.current ?? undefined,
          from: meRef.current.id,
          to: peer.id,
          kind: k,
          sdp: offer.sdp ?? "",
        });
        offerSentRef.current = true;
      } catch (e) {
        callLog(
          `start failed: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`,
          "error"
        );
        cleanup();
        const name = e instanceof Error ? e.name : "";
        if (name === "InsecureContext") setError(INSECURE_CALL_HINT);
        else if (name === "MediaUnavailable") {
          setError("Этот браузер не поддерживает доступ к микрофону. Откройте сайт в Chrome или через приложение.");
        } else if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError("Разрешите доступ к микрофону в настройках приложения/браузера, затем попробуйте снова.");
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setError("Микрофон не найден. Подключите устройство и попробуйте снова.");
        } else {
          setError("Не удалось запустить звонок. Проверьте разрешения на микрофон и камеру.");
        }
      }
    },
    [cleanup, rememberChat, sendSignal, setKind, setLocalStream, setPeerStream, setRole, setStatus]
  );

  /* ---------- принять входящий звонок ---------- */
  const acceptCall = useCallback(async () => {
    if (statusRef.current !== "incoming") {
      callLog(`accept skipped: status=${statusRef.current}`, "warn");
      return;
    }
    const inc = incomingRef.current;
    if (!inc) {
      callLog("accept skipped: no incoming payload", "warn");
      setError("Входящий звонок уже закрыт. Попробуйте позвонить заново.");
      return;
    }
    callLog(`accept start: callId=${inc.callId} kind=${inc.kind}`);
    setRole("otveter");
    setStatus("connecting");
    try {
      const stream = await acquireMedia(inc.kind);
      callLog("accept media acquired");
      localStreamRef.current = stream;
      setLocalStream(stream);
      const iceServers = await getIceServers();
      callLog(
        `ice servers: ${iceServers.map((s) => (Array.isArray(s.urls) ? s.urls.join(",") : s.urls)).join(" | ")}`,
        "debug"
      );
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;
      pc.onicecandidate = (e) => {
        const cand = e.candidate;
        const id = callIdRef.current;
        if (!cand || !id) return;
        const json = cand.toJSON();
        callLog(
          `ice candidate: type=${cand.type} protocol=${cand.protocol} address=${cand.address ?? ""}:${cand.port ?? ""}`,
          "debug"
        );
        sendSignal({
          type: "call_candidate",
          callId: id,
          chatId: chatIdRef.current ?? undefined,
          from: meRef.current?.id ?? "",
          to: inc.from.id,
          candidate: json,
        });
      };
      pc.oniceconnectionstatechange = () => {
        setIceState(pc.iceConnectionState);
        callLog(`ice state: ${pc.iceConnectionState}`, "debug");
      };
      pc.ontrack = (e) => {
        const stream = e.streams[0] ?? new MediaStream([e.track]);
        callLog(
          `track received: ${e.track.kind} streams=${e.streams.length} enabled=${e.track.enabled}`,
          "debug"
        );
        e.track.enabled = true;
        setPeerStream(stream);
      };
      pc.onicecandidateerror = (e) => {
        if (e.errorCode === 401) {
          const key = "turn-401";
          if (iceErrorsRef.current.has(key)) return;
          iceErrorsRef.current.add(key);
          callLog("turn auth failed (401) — relay fallback will carry audio", "warn");
          return;
        }
        const key = `${e.url ?? ""}:${e.errorCode}`;
        if (iceErrorsRef.current.has(key)) return;
        iceErrorsRef.current.add(key);
        callLog(
          `ice candidate error: ${e.errorCode} ${e.errorText ?? ""} url=${e.url ?? ""}`,
          "warn"
        );
      };
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      callLog(
        `otveter tracks added: ${pc.getSenders().map((s) => s.track?.kind ?? "none").join(", ")}`
      );
      const pending = pendingOfferRef.current;
      if (!pending || pending.callId !== inc.callId) throw new Error("no pending offer");
      callLog(`accept offer: sdpChars=${pending.sdp.length}`);
      await pc.setRemoteDescription({ type: "offer", sdp: pending.sdp });
      callLog("accept remote description set");
      const queued = pendingCandidatesRef.current;
      pendingCandidatesRef.current = [];
      for (const c of queued) {
        try {
          await pc.addIceCandidate(c);
        } catch {
          /* ignore */
        }
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      callLog(`accept answer ready: sdpChars=${answer.sdp?.length ?? 0}`);
      // Сначала снимаем входящий экран на остальных устройствах получателя,
      // чтобы их таймаут не отправил call_end и не сбросил активный звонок.
      sendSignal({
        type: "call_accepted",
        callId: inc.callId,
        chatId: chatIdRef.current ?? undefined,
        from: meRef.current?.id ?? "",
        to: inc.from.id,
        kind: inc.kind,
      });
      sendSignal({
        type: "call_answer",
        callId: inc.callId,
        chatId: chatIdRef.current ?? undefined,
        from: meRef.current?.id ?? "",
        to: inc.from.id,
        kind: inc.kind,
        sdp: answer.sdp ?? "",
      });
      callLog("accept answer sent, status active");
      setStatus("active");
    } catch (e) {
      callLog(
        `accept failed: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`,
        "error"
      );
      sendSignal({
        type: "call_end",
        callId: inc.callId,
        chatId: chatIdRef.current ?? undefined,
        from: meRef.current?.id ?? "",
        to: inc.from.id,
        kind: inc.kind,
        reason: "error",
      });
      cleanup();
      setIncoming(null);
      const name = e instanceof Error ? e.name : "";
      if (name === "InsecureContext") setError(INSECURE_CALL_HINT);
      else setError("Не удалось принять звонок. Проверьте разрешения на микрофон и камеру.");
    }
  }, [cleanup, sendSignal, setIncoming, setLocalStream, setPeerStream, setRole, setStatus]);

  acceptCallRef.current = () => void acceptCall();

  /** Отклонить входящий звонок. */
  const declineCall = useCallback(() => {
    if (statusRef.current !== "incoming") return;
    const inc = incomingRef.current;
    const callId = inc?.callId ?? callIdRef.current ?? "";
    sendSignal({
      type: "call_end",
      callId,
      chatId: chatIdRef.current ?? undefined,
      from: meRef.current?.id ?? "",
      to: peerIdRef.current,
      kind: kindRef.current,
      reason: "decline",
    });
    cleanup();
    setIncoming(null);
  }, [cleanup, sendSignal, setIncoming]);

  /** Завершить/отменить звонок (вызов, отмена, сброс). */
  const endCall = useCallback(() => {
    if (statusRef.current === "idle") return;
    writeCallLog(statusRef.current === "active" ? "completed" : "cancelled");
    sendSignal({
      type: "call_end",
      callId: callIdRef.current ?? "",
      chatId: chatIdRef.current ?? undefined,
      from: meRef.current?.id ?? "",
      to: peerIdRef.current,
      kind: kindRef.current,
      reason: "end",
    });
    cleanup();
    setIncoming(null);
  }, [cleanup, sendSignal, setIncoming, writeCallLog]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  }, [muted]);

  const toggleCamera = useCallback(() => {
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  }, [camOff]);

  const clearError = useCallback(() => setError(null), []);

  return {
    status,
    kind,
    role,
    incoming,
    peer: activeChat?.other ?? incoming?.from ?? null,
    title: activeChat?.isGroup ? activeChat.title : null,
    peerStream,
    localStream,
    muted,
    camOff,
    elapsed,
    error,
    iceState,
    callStats,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
    toggleCamera,
    clearError,
  };
}

export type CallsApi = ReturnType<typeof useCalls>;
