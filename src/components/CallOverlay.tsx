import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import Avatar from "./Avatar";
import CallLogOverlay from "./CallLogOverlay";
import { chatSeed, type Profile } from "../lib/supabase";
import { getCurrentTheme } from "../lib/themes";
import { formatDuration } from "../lib/utils";
import { cn } from "../utils/cn";
import type { CallRole, CallStatus } from "../hooks/useCalls";

interface Props {
  status: CallStatus;
  role?: CallRole | null;
  peer: Profile | null;
  title?: string | null;
  peerStream: MediaStream | null;
  localStream: MediaStream | null;
  elapsed: number;
  muted: boolean;
  error: string | null;
  kind?: "voice" | "video";
  camOff?: boolean;
  iceState?: string;
  callStats?: { outbound: number; inbound: number; pair: string };
  onDismissError?: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onCancel: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera?: () => void;
}

type CallThemeId =
  | "material-you"
  | "glass"
  | "new-year"
  | "ocean"
  | "sunset"
  | "emerald"
  | "rose"
  | "midnight-gold"
  | "neon-aurora"
  | "royal-purple"
  | "default";

function resolveCallTheme(id: string | undefined): CallThemeId {
  if (id === "material-you") return "material-you";
  if (id === "glass") return "glass";
  if (id === "ink-blue" || id === "new-year") return "new-year";
  if (id === "ocean") return "ocean";
  if (id === "sunset") return "sunset";
  if (id === "emerald") return "emerald";
  if (id === "rose") return "rose";
  if (id === "midnight-gold") return "midnight-gold";
  if (id === "neon-aurora") return "neon-aurora";
  if (id === "royal-purple") return "royal-purple";
  return "default";
}

function useCallTheme(): CallThemeId {
  const [theme, setTheme] = useState<CallThemeId>(() => {
    try {
      return resolveCallTheme((getCurrentTheme() as { id?: string }).id);
    } catch {
      return "default";
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        setTheme(resolveCallTheme((getCurrentTheme() as { id?: string }).id));
      } catch {
        /* no-op */
      }
    };
    sync();
    window.addEventListener("winchat-theme-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("winchat-theme-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return theme;
}

const CALL_BACKGROUNDS: Record<CallThemeId, string> = {
  "material-you":
    "radial-gradient(ellipse 55% 42% at 10% 0%, color-mix(in srgb, var(--you-primary, #7c4dff) 35%, transparent), transparent 62%), radial-gradient(ellipse 45% 40% at 90% 12%, color-mix(in srgb, var(--you-secondary, #ff7a6b) 28%, transparent), transparent 60%), linear-gradient(180deg, var(--you-surface-low, #f7f0ff), var(--you-surface, #efe5ff))",
  glass:
    "radial-gradient(ellipse 55% 42% at 4% -4%, rgba(111,163,255,.58) 0%, transparent 56%), radial-gradient(ellipse 50% 44% at 98% 2%, rgba(185,144,255,.5) 0%, transparent 58%), linear-gradient(168deg, #e3eaf6 0%, #d2dcef 38%, #d8e1f2 64%, #c8d3ea 100%)",
  "new-year":
    "radial-gradient(ellipse 55% 42% at 4% -4%, #bfe8ff 0%, transparent 56%), radial-gradient(ellipse 50% 44% at 98% 2%, #ffe0ac 0%, transparent 58%), linear-gradient(168deg, #f4fbff 0%, #e4f3ff 38%, #fff5e6 64%, #e7f4ff 100%)",
  ocean:
    "radial-gradient(circle at 50% 18%, rgba(34,211,238,.2), transparent 38%), radial-gradient(circle at 50% 90%, rgba(14,116,144,.22), transparent 45%), linear-gradient(180deg,#082f49,#031525)",
  sunset:
    "radial-gradient(circle at 30% 15%, rgba(251,146,60,.24), transparent 40%), radial-gradient(circle at 70% 85%, rgba(236,72,153,.18), transparent 45%), linear-gradient(180deg,#431407,#1c0a05)",
  emerald:
    "radial-gradient(circle at 50% 18%, rgba(52,211,153,.2), transparent 38%), radial-gradient(circle at 50% 90%, rgba(16,185,129,.14), transparent 45%), linear-gradient(180deg,#052e2b,#021713)",
  rose:
    "radial-gradient(circle at 50% 18%, rgba(251,113,133,.2), transparent 38%), radial-gradient(circle at 50% 90%, rgba(244,114,182,.14), transparent 45%), linear-gradient(180deg,#4a1230,#1f0715)",
  "midnight-gold":
    "radial-gradient(circle at 50% 18%, rgba(212,175,55,.18), transparent 38%), radial-gradient(circle at 50% 90%, rgba(184,134,11,.12), transparent 45%), linear-gradient(180deg,#1d1607,#0d0903)",
  "neon-aurora":
    "radial-gradient(circle at 35% 18%, rgba(0,214,143,.2), transparent 38%), radial-gradient(circle at 70% 85%, rgba(0,147,255,.16), transparent 45%), linear-gradient(180deg,#041b16,#020c0a)",
  "royal-purple":
    "radial-gradient(circle at 50% 18%, rgba(167,139,250,.22), transparent 38%), radial-gradient(circle at 50% 90%, rgba(236,72,153,.12), transparent 45%), linear-gradient(180deg,#24123f,#12081f)",
  default:
    "radial-gradient(circle at 50% 18%, rgba(96,165,250,0.18), transparent 38%), radial-gradient(circle at 50% 90%, rgba(52,211,153,0.12), transparent 42%), #070b18",
};

function CallAvatar({ peer }: { peer: Profile | null }) {
  const seed = peer
    ? chatSeed({
        id: peer.id,
        isGroup: false,
        title: peer.nickname,
        description: null,
        avatarUrl: peer.avatar_url,
        other: peer,
        members: [peer],
        ownerId: peer.id,
        lastMessage: null,
        updatedAt: "",
      })
    : "cordy";
  return (
    <div className="cordy-call-avatar relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52">
      <span className="cordy-call-avatar-ring absolute inset-[-18px] rounded-full border border-white/[0.06]" />
      <span className="cordy-call-avatar-pulse absolute inset-[-8px] animate-pulse rounded-full bg-sky-400/[0.07]" />
      <Avatar profile={peer} name={peer?.nickname} avatarUrl={peer?.avatar_url} seed={seed} size="xl" online={null} />
    </div>
  );
}

function StatusPill({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "active" }) {
  return (
    <span
      className={cn(
        "cordy-call-pill inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold tracking-wide",
        tone === "active"
          ? "cordy-call-pill-active border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
          : "border-white/10 bg-white/[0.06] text-white/60"
      )}
    >
      {children}
    </span>
  );
}

/** Аккуратный общий фон и карточка звонка. */
function CallShell({
  children,
  theme,
  status,
}: {
  children: React.ReactNode;
  theme: CallThemeId;
  status: CallStatus | "error";
}) {
  return (
    <div
      data-call-theme={theme}
      data-call-status={status}
      className="cordy-call animate-call-in fixed inset-0 z-[130] flex h-[100dvh] w-screen items-center justify-center overflow-hidden px-6"
      style={{ background: CALL_BACKGROUNDS[theme] }}
    >
      <div className="cordy-call-bg pointer-events-none absolute inset-0" aria-hidden style={{ background: CALL_BACKGROUNDS[theme] }} />
      <div className="cordy-call-glow pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-white/[0.06] to-transparent" />
      <CallLogOverlay />
      <div className="cordy-call-content relative flex h-full w-full max-w-md flex-col items-center justify-center gap-7 py-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  );
}

export default function CallOverlay({
  status,
  role,
  peer,
  title,
  peerStream,
  localStream,
  elapsed,
  muted,
  error,
  iceState,
  callStats,
  onDismissError,
  onAccept,
  onDecline,
  onCancel,
  onEnd,
  onToggleMute,
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const theme = useCallTheme();

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.srcObject = peerStream;
      if (peerStream) el.play().catch(() => undefined);
    }
    // Элемент <audio> монтируется только в активном звонке, поэтому статус
    // тоже должен перезапускать подключение потока.
  }, [peerStream, status]);

  useEffect(() => {
    const resume = () => audioRef.current?.play().catch(() => undefined);
    window.addEventListener("pointerdown", resume);
    return () => window.removeEventListener("pointerdown", resume);
  }, []);

  /** Небольшой индикатор уровня выбранного микрофона. */
  const [micLevel, setMicLevel] = useState(0);
  const [micLabel, setMicLabel] = useState("—");
  useEffect(() => {
    const track = localStream?.getAudioTracks()[0];
    if (!track) {
      setMicLevel(0);
      setMicLabel("—");
      return;
    }
    setMicLabel(track.label || "по умолчанию");
    const AudioCtx =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
    let frame = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) {
        const x = (v - 128) / 128;
        sum += x * x;
      }
      if (++frame % 4 === 0) setMicLevel(Math.min(1, Math.sqrt(sum / data.length) * 7));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      source.disconnect();
      void ctx.close();
    };
  }, [localStream]);

  if (status === "idle") return null;

  const displayName = title ?? peer?.nickname ?? "Звонок";
  const subtitle = title ? `@${peer?.username ?? ""}` : "Голосовой звонок";

  const endBtn = (
    <button
      onClick={onEnd}
      className="cordy-call-btn cordy-call-btn-end flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-red-600 text-white shadow-[0_10px_30px_rgba(239,68,68,0.35)] transition hover:brightness-110 active:scale-95"
      aria-label="Завершить звонок"
    >
      <PhoneOff className="h-6 w-6" />
    </button>
  );
  const muteBtn = (
    <button
      onClick={onToggleMute}
      className={cn(
        "cordy-call-btn cordy-call-btn-mute flex h-16 w-16 items-center justify-center rounded-full border transition active:scale-95",
        muted
          ? "border-white/20 bg-white/15 text-white"
          : "border-white/10 bg-white/[0.07] text-white/80 hover:bg-white/[0.12]"
      )}
      aria-label={muted ? "Включить микрофон" : "Выключить микрофон"}
    >
      {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
    </button>
  );

  if (status === "incoming") {
    return (
      <CallShell theme={theme} status="incoming">
        <StatusPill tone="active">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          Входящий · otveter
        </StatusPill>
        <CallAvatar peer={peer} />
        <div className="text-center">
          <p className="cordy-call-title text-[28px] font-extrabold tracking-tight text-white">{displayName}</p>
          <p className="cordy-call-subtitle mt-1 text-sm font-semibold text-white/55">{subtitle}</p>
        </div>
        <div className="cordy-call-actions flex items-center gap-5">
          <button
            onClick={onDecline}
            className="cordy-call-btn cordy-call-btn-end flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-red-600 text-white shadow-[0_10px_30px_rgba(239,68,68,0.35)] transition hover:brightness-110 active:scale-95"
            aria-label="Отклонить звонок"
          >
            <PhoneOff className="h-6 w-6" />
          </button>
          <button
            onClick={onAccept}
            className="cordy-call-btn cordy-call-btn-accept flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-[0_10px_30px_rgba(16,185,129,0.35)] transition hover:brightness-110 active:scale-95"
            aria-label="Принять звонок"
          >
            <Phone className="h-6 w-6" />
          </button>
        </div>
        <p className="cordy-call-hint text-[11px] font-semibold text-white/35">Нажмите зелёную кнопку, чтобы ответить</p>
      </CallShell>
    );
  }

  if (status === "outgoing" || status === "connecting") {
    return (
      <CallShell theme={theme} status={status}>
        <StatusPill>
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          {status === "outgoing" ? "Исходящий · caller" : "Подключение"}
        </StatusPill>
        <CallAvatar peer={peer} />
        <div className="text-center">
          <p className="cordy-call-title text-[26px] font-extrabold tracking-tight text-white">
            {status === "outgoing" ? displayName : "Соединяем…"}
          </p>
          <p className="cordy-call-subtitle mt-1 text-sm font-semibold text-white/55">
            {status === "outgoing" ? "Ожидаем ответа" : "Настраиваем соединение"}
          </p>
        </div>
        <LoaderCircle className="cordy-call-spinner h-9 w-9 animate-spin text-sky-300/70" />
        <button
          onClick={onCancel}
          className="cordy-call-btn cordy-call-btn-end flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-red-600 text-white shadow-[0_10px_30px_rgba(239,68,68,0.35)] transition hover:brightness-110 active:scale-95"
          aria-label="Отменить звонок"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </CallShell>
    );
  }

  if (status === "active") {
    return (
      <CallShell theme={theme} status="active">
        <audio ref={audioRef} autoPlay playsInline />
        <StatusPill tone="active">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          На связи · {role === "caller" ? "caller" : "otveter"}
        </StatusPill>
        <CallAvatar peer={peer} />
        <p className="cordy-call-title text-center text-[28px] font-extrabold tracking-tight text-white">{displayName}</p>
        <p className="cordy-call-duration -mt-4 font-mono text-5xl font-bold tabular-nums text-white/95">{formatDuration(elapsed)}</p>
        <div className="cordy-call-stats -mt-4 flex flex-col items-center gap-2">
          <div className="cordy-call-mic flex items-center gap-1" aria-label="Уровень микрофона">
            {Array.from({ length: 10 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "cordy-call-mic-bar h-3 w-1 rounded-full transition-colors duration-100",
                  i / 10 < micLevel ? "bg-emerald-400" : "bg-white/15"
                )}
              />
            ))}
          </div>
          <p className="max-w-[90%] truncate text-center text-[10px] font-semibold text-white/35">
            микрофон: {micLabel} · ICE: {iceState || "—"} · аудио:{" "}
            {peerStream
              ? peerStream.getAudioTracks().map((t) => `${t.readyState}/${t.enabled ? "on" : "off"}`).join(", ") || "нет"
              : "нет потока"}
          </p>
          <p className="text-center text-[10px] font-semibold text-white/35">
            RTP ↑{callStats?.outbound ?? 0} ↓{callStats?.inbound ?? 0}
            {callStats?.pair ? ` · пара${callStats.pair}` : ""}
          </p>
        </div>
        <div className="cordy-call-actions flex items-center gap-5">
          {muteBtn}
          {endBtn}
        </div>
      </CallShell>
    );
  }

  if (error) {
    return (
      <CallShell theme={theme} status="error">
        <StatusPill>Ошибка звонка</StatusPill>
        <p className="cordy-call-error text-center text-sm font-bold text-red-300">{error}</p>
        <p className="cordy-call-hint break-all text-center text-[11px] font-semibold leading-relaxed text-white/45">
          адрес: {typeof window !== "undefined" ? window.location.origin : "—"} ·
          безопасный контекст: {typeof window !== "undefined" && window.isSecureContext ? "да" : "нет"} ·
          микрофон API: {typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia ? "есть" : "нет"}
        </p>
        <button
          onClick={onDismissError}
          className="cordy-call-btn cordy-call-btn-ghost mt-2 rounded-full border border-white/10 bg-white/[0.07] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.12]"
        >
          Понятно
        </button>
      </CallShell>
    );
  }

  return null;
}
