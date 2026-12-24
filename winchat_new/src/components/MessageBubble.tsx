import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Check, CheckCheck, Clock, FileText, Forward, Pause, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Play, Video, VideoOff } from "lucide-react";
import { Sticker } from "@/lib/stickers";
import type { CallMeta, MessageDTO } from "@/lib/types";
import { cn, formatBytes, formatDuration, formatTime, hashStr } from "@/lib/utils";
import Avatar from "./Avatar";
import { ReactionIcon, VerifiedBadge } from "./Icons";
import { Spinner } from "./ui";

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)"'])/g;

function linkify(text: string): ReactNode[] {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer noopener">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export type BubbleProps = {
  m: MessageDTO;
  meId: string;
  isGroup: boolean;
  isDirect: boolean;
  first: boolean;
  last: boolean;
  peerReadAt: string | null;
  canCall: boolean;
  onContext: (e: { x: number; y: number }, m: MessageDTO) => void;
  onReact: (id: string, key: string) => void;
  onOpenMedia: (m: MessageDTO) => void;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
  onJump: (id: string) => void;
  onCallBack: (video: boolean) => void;
};

function Ticks({ m, mine, isDirect, peerReadAt, onRetry, onDiscard }: Pick<BubbleProps, "m" | "isDirect" | "peerReadAt" | "onRetry" | "onDiscard"> & { mine: boolean }) {
  if (!mine) return null;
  if (m.status === "sending") return <Clock size={13} className="tick sending" />;
  if (m.status === "failed")
    return (
      <span className="tick failed">
        <AlertCircle size={14} />
        <button onClick={() => onRetry(m.id)}>Повторить</button>
        <button onClick={() => onDiscard(m.id)}>Удалить</button>
      </span>
    );
  const read = isDirect && peerReadAt && +new Date(peerReadAt) >= +new Date(m.createdAt);
  return read ? <CheckCheck size={15} className="tick read" /> : <Check size={15} className="tick" />;
}

function AudioMessage({ m, mine }: { m: MessageDTO; mine: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const total = m.duration || 1;
  const bars = useMemo(() => {
    let h = hashStr(m.id.replace("tmp-", ""));
    return Array.from({ length: 34 }, () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      return 0.22 + ((h % 1000) / 1000) * 0.78;
    });
  }, [m.id]);

  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    const upd = () => setTime(a.currentTime);
    const end = () => {
      setPlaying(false);
      setTime(0);
    };
    a.addEventListener("timeupdate", upd);
    a.addEventListener("ended", end);
    a.addEventListener("pause", () => setPlaying(false));
    a.addEventListener("play", () => setPlaying(true));
    return () => {
      a.removeEventListener("timeupdate", upd);
      a.removeEventListener("ended", end);
    };
  }, []);

  const progress = Math.min(1, time / total);
  return (
    <div className={cn("wc-audio", mine && "mine")}>
      <audio ref={ref} src={m.mediaUrl ?? undefined} preload="metadata" />
      <button
        className="play"
        onClick={() => {
          const a = ref.current;
          if (!a) return;
          if (a.paused) {
            document.querySelectorAll("audio").forEach((x) => x !== a && x.pause());
            void a.play();
          } else a.pause();
        }}
        aria-label={playing ? "Пауза" : "Воспроизвести"}
      >
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
      </button>
      <div
        className="wave"
        onClick={(e) => {
          const a = ref.current;
          if (!a) return;
          const r = e.currentTarget.getBoundingClientRect();
          a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total;
          setTime(a.currentTime);
        }}
      >
        {bars.map((h, i) => (
          <i key={i} className={i / bars.length <= progress ? "on" : ""} style={{ height: `${h * 100}%` }} />
        ))}
      </div>
      <span className="dur">{formatDuration(playing || time > 0 ? time : total)}</span>
    </div>
  );
}

function CallCard({ m, meId, canCall, onCallBack }: Pick<BubbleProps, "m" | "meId" | "canCall" | "onCallBack">) {
  const meta = (m.meta ?? {}) as Partial<CallMeta>;
  const outgoing = meta.callerId === meId;
  const video = !!meta.video;
  const status = meta.status ?? "ended";
  const missed = status === "missed" && !outgoing;
  const title = outgoing ? (video ? "Исходящий видеозвонок" : "Исходящий звонок") : missed ? "Пропущенный звонок" : video ? "Входящий видеозвонок" : "Входящий звонок";
  const sub =
    status === "ringing"
      ? outgoing
        ? "Вызов…"
        : "Входящий вызов…"
      : status === "active"
        ? "Разговор идёт"
        : status === "ended"
          ? `Длительность ${formatDuration(meta.duration ?? 0)}`
          : status === "declined"
            ? outgoing
              ? "Отклонён"
              : "Вы отклонили"
            : outgoing
              ? "Без ответа"
              : "Не отвечено";
  const bad = status === "missed" || status === "declined";
  const Icon = bad ? (video ? VideoOff : PhoneMissed) : video ? Video : outgoing ? PhoneOutgoing : PhoneIncoming;
  return (
    <div className="wc-callcard wc-glass">
      <span className={cn("ico", bad && "bad", status === "active" && "live")}>
        <Icon size={20} />
      </span>
      <div className="txt">
        <b className={cn(missed && "bad")}>{title}</b>
        <span>
          {sub} · {formatTime(m.createdAt)}
        </span>
      </div>
      {canCall && status !== "ringing" && status !== "active" && (
        <button className="wc-btn icon sm" onClick={() => onCallBack(video)} aria-label="Перезвонить">
          <Phone size={16} />
        </button>
      )}
    </div>
  );
}

function BubbleInner(p: BubbleProps) {
  const { m, meId } = p;
  const mine = m.sender?.id === meId;
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (m.kind === "call") {
    return (
      <div className="wc-msg system" data-id={m.id}>
        <CallCard m={m} meId={meId} canCall={p.canCall} onCallBack={p.onCallBack} />
      </div>
    );
  }

  const isSticker = m.kind === "sticker";
  const hue = m.sender ? hashStr(m.sender.id) % 360 : 0;

  const cancelPress = () => {
    if (press.current) clearTimeout(press.current);
    press.current = null;
  };

  return (
    <div
      className={cn("wc-msg", mine ? "mine" : "theirs", p.first && "first", p.last && "last")}
      data-id={m.id}
      onContextMenu={(e) => {
        e.preventDefault();
        p.onContext({ x: e.clientX, y: e.clientY }, m);
      }}
      onDoubleClick={() => !m.status && p.onReact(m.id, "heart")}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") return;
        const { clientX: x, clientY: y } = e;
        cancelPress();
        press.current = setTimeout(() => p.onContext({ x, y }, m), 430);
      }}
      onPointerMove={cancelPress}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
    >
      {p.isGroup && !mine && (
        <div className="av">
          {p.last && m.sender ? <Avatar name={m.sender.nickname} src={m.sender.avatarUrl} size={34} /> : null}
        </div>
      )}

      <div className="wc-bubble-wrap">
        <div className={cn("wc-bubble", isSticker && "bare", m.status && `is-${m.status}`, m.kind === "image" && !m.content && "media-only")}>
          {p.isGroup && !mine && p.first && m.sender && (
            <div className="sender" style={{ ["--nh" as string]: hue }}>
              {m.sender.nickname}
              {m.sender.verified && <VerifiedBadge size={14} />}
            </div>
          )}

          {m.forwardedFrom && (
            <div className="fwd">
              <Forward size={13} /> Переслано от <b>{m.forwardedFrom}</b>
            </div>
          )}

          {m.reply && (
            <button className="reply" onClick={() => p.onJump(m.reply!.id)}>
              <i />
              <div>
                <b>{m.reply.senderName}</b>
                <span>{m.reply.text || "Сообщение"}</span>
              </div>
            </button>
          )}

          {m.kind === "image" && m.mediaUrl && (
            <button className="media img" onClick={() => p.onOpenMedia(m)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.mediaUrl} alt={m.mediaName ?? "Фото"} loading="lazy" draggable={false} />
              {m.status === "sending" && (
                <span className="uploading">
                  <Spinner size={26} />
                </span>
              )}
            </button>
          )}
          {m.kind === "video" && m.mediaUrl && (
            <div className="media vid">
              <video src={m.mediaUrl} controls preload="metadata" playsInline />
              {m.status === "sending" && (
                <span className="uploading">
                  <Spinner size={26} />
                </span>
              )}
            </div>
          )}
          {m.kind === "audio" && <AudioMessage m={m} mine={mine} />}
          {m.kind === "file" && m.mediaUrl && (
            <a className="file" href={m.mediaUrl} download={m.mediaName ?? "file"}>
              <span className="ico">{m.status === "sending" ? <Spinner size={20} /> : <FileText size={22} />}</span>
              <span className="nm">
                <b>{m.mediaName ?? "Файл"}</b>
                <small>{formatBytes(m.mediaSize ?? 0)}</small>
              </span>
            </a>
          )}
          {isSticker && m.stickerId && <Sticker id={m.stickerId} size={156} />}

          {m.content && m.kind !== "sticker" && <div className="txt">{linkify(m.content)}</div>}

          <div className="meta">
            {m.editedAt && <span className="edited">изменено</span>}
            <time>{formatTime(m.createdAt)}</time>
            <Ticks m={m} mine={mine} isDirect={p.isDirect} peerReadAt={p.peerReadAt} onRetry={p.onRetry} onDiscard={p.onDiscard} />
          </div>
        </div>

        {m.reactions.length > 0 && (
          <div className="wc-reacts">
            {m.reactions.map((r) => (
              <button key={r.key} className={cn("react", r.mine && "mine")} onClick={() => p.onReact(m.id, r.key)}>
                <ReactionIcon k={r.key} size={15} />
                <span>{r.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const MessageBubble = memo(BubbleInner, (a, b) => {
  const keys = Object.keys(a) as (keyof BubbleProps)[];
  return keys.every((k) => (k === "m" ? a.m === b.m : a[k] === b[k]));
});
export default MessageBubble;
