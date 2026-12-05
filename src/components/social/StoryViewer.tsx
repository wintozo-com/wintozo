import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Eye, X } from "lucide-react";
import type { Profile } from "../../lib/supabase";
import {
  authorName,
  markStoryViewed,
  type StoryGroup,
} from "../../lib/social";
import { registerAndroidBack } from "../../lib/androidBack";
import "./social.css";

interface Props {
  group: StoryGroup;
  me: Profile;
  onClose: () => void;
  /** История просмотрена — родитель обновит состояние колец. */
  onViewed: (storyId: string) => void;
}

const PHOTO_DURATION = 5000;

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин назад`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} ч назад`;
  return `${Math.floor(hours / 24)} дн назад`;
}

/** Полноэкранный просмотр историй: прогресс-бар, автолистание, навигация. */
export default function StoryViewer({ group, me, onClose, onViewed }: Props) {
  const [index, setIndex] = useState(0);
  const [progressKey, setProgressKey] = useState(0);
  const timerRef = useRef<number | null>(null);

  const stories = group.stories;
  const current = stories[index];

  const next = useCallback(() => {
    setIndex((i) => {
      if (i >= stories.length - 1) {
        onClose();
        return i;
      }
      setProgressKey((k) => k + 1);
      return i + 1;
    });
  }, [stories.length, onClose]);

  const prev = useCallback(() => {
    setIndex((i) => {
      if (i <= 0) return 0;
      setProgressKey((k) => k + 1);
      return i - 1;
    });
  }, []);

  /* Отмечаем просмотр текущей истории. */
  useEffect(() => {
    if (!current) return;
    onViewed(current.id);
    void markStoryViewed(current.id, me.id);
  }, [current, me.id, onViewed]);

  /* Автолистание фото. Видео листается по onEnded. */
  useEffect(() => {
    if (!current) return;
    if (current.media_type === "video") return;
    timerRef.current = window.setTimeout(next, PHOTO_DURATION);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [current, next, progressKey]);

  /* Клавиатура. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  /* Android «Назад» закрывает истории. */
  useEffect(() => registerAndroidBack(160, () => {
    onClose();
    return true;
  }), [onClose]);

  if (!current) return null;

  const author = current.author ?? group.author;

  return createPortal(
    <div className="wcs-story-viewer" role="dialog" aria-modal="true" aria-label="История">
      <div className="wcs-story-media">
        {current.media_type === "video" ? (
          <video
            key={current.id}
            src={current.media_url}
            autoPlay
            playsInline
            controls={false}
            onEnded={next}
          />
        ) : (
          <img key={current.id} src={current.media_url} alt="" draggable={false} />
        )}
      </div>

      <div className="wcs-story-progress" aria-hidden>
        {stories.map((s, i) => (
          <span key={s.id}>
            <i
              key={`${s.id}-${progressKey}`}
              className={i < index ? "is-done" : i === index ? "is-active" : ""}
            />
          </span>
        ))}
      </div>

      <div className="wcs-story-top">
        <div className="wcs-story-author">
          <span className="wcs-story-author-avatar">
            {author.avatar_url ? (
              <img src={author.avatar_url} alt="" />
            ) : (
              authorName(author).slice(0, 1).toUpperCase()
            )}
          </span>
          <div>
            <p className="wcs-story-author-name">{authorName(author)}</p>
            <p className="wcs-story-author-time">{timeAgo(current.created_at)}</p>
          </div>
        </div>
        <button
          className="wcs-icon-btn"
          style={{ marginLeft: "auto" }}
          onClick={onClose}
          aria-label="Закрыть"
        >
          <X size={18} />
        </button>
      </div>

      <div className="wcs-story-nav">
        <button onClick={prev} aria-label="Предыдущая история">
          <ChevronLeft size={22} style={{ opacity: 0.001 }} />
        </button>
        <button onClick={next} aria-label="Следующая история">
          <ChevronRight size={22} style={{ opacity: 0.001 }} />
        </button>
      </div>

      {current.caption && <p className="wcs-story-caption">{current.caption}</p>}

      <div className="wcs-story-foot">
        <span className="wcs-story-views">
          <Eye size={14} />
          {current.views_count}
        </span>
        <span className="wcs-story-author-time">
          {index + 1} / {stories.length}
        </span>
      </div>
    </div>,
    document.body
  );
}
