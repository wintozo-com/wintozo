import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import type { CallController } from "@/lib/useCall";
import { cn, formatDuration } from "@/lib/utils";
import Avatar from "./Avatar";
import Backdrop from "./Backdrop";
import { VerifiedBadge } from "./Icons";
import { Portal } from "./ui";

function useStream(ref: React.RefObject<HTMLMediaElement | null>, stream: MediaStream | null) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (stream) void el.play().catch(() => undefined);
  }, [ref, stream]);
}

/** Полноэкранный экран звонка в стиле жидкого стекла. */
export default function CallOverlay({ ctl }: { ctl: CallController }) {
  const { phase, call, local, remote, muted, camOff, activeSince } = ctl;
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const remoteAudio = useRef<HTMLAudioElement>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(() => Date.now());

  useStream(remoteVideo, remote);
  useStream(remoteAudio, remote);
  useStream(localVideo, local);

  useEffect(() => {
    if (phase !== "active") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [phase]);

  if (phase === "idle" || !call) return null;

  const video = call.video;
  const hasRemoteVideo = !!remote && remote.getVideoTracks().length > 0;
  const label =
    phase === "incoming"
      ? video
        ? "Входящий видеозвонок"
        : "Входящий звонок"
      : phase === "outgoing"
        ? "Вызываем…"
        : phase === "connecting"
          ? "Соединяем…"
          : formatDuration(((activeSince ? now - activeSince : 0) as number) / 1000);

  return (
    <Portal>
      <div className={cn("wc-call", `ph-${phase}`, video && hasRemoteVideo && phase === "active" && "has-video")}>
        <Backdrop strong />
        <audio ref={remoteAudio} autoPlay />
        <video ref={remoteVideo} className="remote" autoPlay playsInline muted />

        <div className="center">
          <div className="avwrap">
            <span className="ripple r1" />
            <span className="ripple r2" />
            <span className="ripple r3" />
            <Avatar name={call.peer.nickname} src={call.peer.avatarUrl} size={150} />
          </div>
          <h2>
            {call.peer.nickname}
            {call.peer.verified && <VerifiedBadge size={22} />}
          </h2>
          <p className={cn("state", phase === "active" && "live")}>{label}</p>
        </div>

        {video && local && (
          <div className={cn("pip wc-glass", camOff && "off")}>
            <video ref={localVideo} autoPlay playsInline muted />
            {camOff && <VideoOff size={26} />}
          </div>
        )}

        <div className="controls wc-glass">
          {phase === "incoming" ? (
            <>
              <button className="round decline" onClick={() => void ctl.hangup()} aria-label="Отклонить">
                <PhoneOff size={26} />
              </button>
              <button className="round accept" onClick={() => void ctl.accept()} aria-label="Ответить">
                {video ? <Video size={26} /> : <Phone size={26} />}
              </button>
            </>
          ) : (
            <>
              <button className={cn("round", muted && "on")} onClick={ctl.toggleMute} aria-label="Микрофон">
                {muted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>
              {video && (
                <button className={cn("round", camOff && "on")} onClick={ctl.toggleCam} aria-label="Камера">
                  {camOff ? <VideoOff size={24} /> : <Video size={24} />}
                </button>
              )}
              <button className="round decline" onClick={() => void ctl.hangup()} aria-label="Завершить">
                <PhoneOff size={26} />
              </button>
            </>
          )}
        </div>
      </div>
    </Portal>
  );
}
