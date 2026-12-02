import { useEffect, useRef, useState } from "react";
import { CALL_PREVIEW_URL, resolveCallPreviewSources } from "../lib/callPreviewMedia";
import { cn } from "../utils/cn";

interface Props {
  className?: string;
  /** Дополнительный класс для случая, когда видео недоступно. */
  fallbackClassName?: string;
  /** Постер на время загрузки. */
  poster?: string;
  /** Показывать ли мини-индикатор загрузки (в звонке он не нужен). */
  showLoader?: boolean;
}

/**
 * Превью звонков Cordy.
 *
 * • Android: сначала пробует локальный файл из /sdcard/WinChat/oobe/files/media,
 *   затем прямой URL (если локальной копии ещё нет).
 * • Браузер: играет видео напрямую с GitHub.
 */
export default function CallPreviewVideo({
  className,
  fallbackClassName,
  poster = "/new-year-winter-scene.webp",
  showLoader = false,
}: Props) {
  const [sources, setSources] = useState<string[]>([CALL_PREVIEW_URL]);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let alive = true;
    void resolveCallPreviewSources().then((list) => {
      if (!alive) return;
      setSources(list.length ? list : [CALL_PREVIEW_URL]);
      setIndex(0);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const play = () => {
      void video.play().catch(() => undefined);
    };
    video.addEventListener("canplay", play);
    play();
    return () => video.removeEventListener("canplay", play);
  }, [index]);

  if (failed) {
    return (
      <div
        className={cn("cordy-callvideo-fallback", fallbackClassName, className)}
        aria-hidden
      />
    );
  }

  return (
    <>
      <video
        ref={videoRef}
        key={sources[index]}
        className={cn("cordy-callvideo", ready && "is-ready", className)}
        src={sources[index]}
        poster={poster}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onCanPlay={() => setReady(true)}
        onError={() => {
          if (index + 1 < sources.length) setIndex((i) => i + 1);
          else setFailed(true);
        }}
      />
      {showLoader && !ready && !failed && (
        <span className="cordy-callvideo-loader" aria-hidden>
          <span />
          <span />
          <span />
        </span>
      )}
    </>
  );
}
