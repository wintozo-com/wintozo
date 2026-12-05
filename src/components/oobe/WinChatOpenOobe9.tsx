import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clapperboard,
  Images,
  Sparkles,
  X,
} from "lucide-react";
import type { Profile } from "../../lib/supabase";
import { registerAndroidBack } from "../../lib/androidBack";
import { APP_VERSION } from "../../lib/checkVersion";
import { WINCHAT_SERVERS } from "../../lib/winchat_servers";
import type { OobeVariant } from "./OobeThemeChooser";
import "./oobe-9.css";

/* ============================================================
   OOBE WinChat Open 9.0
   Хореография взята из анонса обновления 9 (/winchat_9_update_active):
   чёрный экран → Cordy улетает вниз → появляется лого WinChat →
   тонкое белое WinChat + синее Open (оба переливаются) → 8 становится 9.
   Дальше — листаемые слайды про соцсеть, истории, сервера и сообщения.
   ============================================================ */

interface Props {
  /** Есть ли сессия (профиль ещё может догружаться). */
  hasSession?: boolean;
  /** Активен ли WinPro (null — ещё проверяется). */
  winPro?: boolean | null;
  /** Профиль текущего пользователя. */
  profile?: Profile | null;
  /** Завершить OOBE. */
  onFinish: () => void;
  /** Режим первого скачивания (без «что изменилось»). */
  install?: boolean;
  /** Стиль OOBE — совместимость с предыдущими приветствиями. */
  variant?: OobeVariant;
}

type SlideId = "brand" | "social" | "stories" | "servers" | "ready";

const SLIDES: Array<{
  id: SlideId;
  kicker: string;
  title: ReactNode;
  text: string;
  accent?: "white" | "blue" | "mint";
}> = [
  {
    id: "brand",
    kicker: "Снова WinChat",
    title: (
      <>
        Мы снова <b>WinChat</b>. Теперь — <span className="wco9-hl-blue">Open</span>
      </>
    ),
    text:
      "WinChat Open — соцсеть с фото, видео и историями от разработчиков Cordy Messenger. Лента, профили и звонки в одном приложении.",
    accent: "blue",
  },
  {
    id: "social",
    kicker: "Лента 9.0",
    title: (
      <>
        Публикуй <span className="wco9-hl-blue">фото и видео</span>
      </>
    ),
    text:
      "Новая лента: карусели медиа, лайки с искрами, комментарии и счётчики в реальном времени. Открывается одной кнопкой в сайдбаре.",
    accent: "blue",
  },
  {
    id: "stories",
    kicker: "Истории",
    title: (
      <>
        <span className="wco9-hl-mint">Истории</span> горят кольцом
      </>
    ),
    text:
      "Кружок с градиентным кольцом, экран на весь телефон, прогресс-бар и автолистание. Просмотренные истории гаснут — как в большой соцсети.",
    accent: "mint",
  },
  {
    id: "servers",
    kicker: "Инфраструктура",
    title: (
      <>
        Твои аккаунты <b>не пропадут</b>
      </>
    ),
    text:
      "Все сервера Cordy на месте: данные, авторизация, звонки, два медиа-сервера и стикеры. Полный список — в src/lib/winchat_servers.ts.",
    accent: "white",
  },
  {
    id: "ready",
    kicker: "Готово",
    title: (
      <>
        Добро пожаловать в <span className="wco9-hl-blue">WinChat Open</span>
      </>
    ),
    text:
      "Чаты, группы и каналы остались там же, где были. Просто сверху появилась соцсеть — и новое имя.",
    accent: "blue",
  },
];

/** Иконки-витрина для слайда серверов. */
function ServerRail() {
  return (
    <div className="wco9-servers" aria-hidden>
      {WINCHAT_SERVERS.map((s, i) => (
        <div className="wco9-server" key={s.id} style={{ animationDelay: `${0.1 * i}s` }}>
          <span className="wco9-server-dot" />
          <span className="wco9-server-name">{s.slug}</span>
          <span className="wco9-server-meta">
            server {s.index} · {s.role}
            {s.buckets.length ? ` · ${s.buckets.length} bucket` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function WinChatOpenOobe9({
  hasSession = false,
  profile = null,
  onFinish,
  install = false,
}: Props) {
  /* Интро-анонс доигрывает (~5.2 с), потом открываются слайды. */
  const [phase, setPhase] = useState<"intro" | "slides">("intro");
  const [slide, setSlide] = useState(0);
  const introTimer = useRef<number | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = install ? "Добро пожаловать в WinChat Open" : "WinChat Open 9.0";
    return () => {
      document.title = prev;
    };
  }, [install]);

  useEffect(() => {
    introTimer.current = window.setTimeout(() => setPhase("slides"), 5200);
    return () => {
      if (introTimer.current) window.clearTimeout(introTimer.current);
    };
  }, []);

  const skipIntro = useCallback(() => {
    if (introTimer.current) window.clearTimeout(introTimer.current);
    setPhase("slides");
  }, []);

  const last = slide === SLIDES.length - 1;
  const next = useCallback(() => {
    if (last) {
      onFinish();
      return;
    }
    setSlide((s) => Math.min(SLIDES.length - 1, s + 1));
  }, [last, onFinish]);
  const back = useCallback(() => setSlide((s) => Math.max(0, s - 1)), []);

  /* Android «Назад»: сначала шаг назад по слайдам, затем выход из OOBE. */
  useEffect(
    () =>
      registerAndroidBack(140, () => {
        if (phase === "intro") {
          skipIntro();
          return true;
        }
        if (slide > 0) {
          back();
          return true;
        }
        return true;
      }),
    [phase, slide, back, skipIntro]
  );

  /* Клавиатура на ПК: стрелки и Enter листают приветствие. */
  useEffect(() => {
    if (phase !== "slides") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "Enter") next();
      if (e.key === "ArrowLeft") back();
      if (e.key === "Escape") onFinish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, next, back, onFinish]);

  const current = SLIDES[slide];

  return (
    <div className="wco9-root" role="dialog" aria-modal="true" aria-label="WinChat Open 9.0">
      <div className="wco9-bg" aria-hidden />
      <div className="wco9-aurora" aria-hidden />
      <div className="wco9-grid" aria-hidden />
      <div className="wco9-vignette" aria-hidden />

      {/* ---------------- интро: Cordy → WinChat Open → 9 ---------------- */}
      {phase === "intro" && (
        <div className="wco9-intro" onClick={skipIntro}>
          <div className="wco9-flash" aria-hidden />

          <div className="wco9-intro-digit" aria-hidden>
            <span className="wco9-digit wco9-digit--8">8</span>
            <span className="wco9-digit wco9-digit--9">9</span>
          </div>

          <div className="wco9-intro-brand">
            <div className="wco9-cordy" aria-hidden>
              <img src="/cordy-logo.svg" alt="" draggable={false} />
            </div>

            <div className="wco9-mark" aria-hidden>
              <span className="wco9-mark-ring" />
              <span className="wco9-mark-shine" />
              <img src="/logo.svg" alt="" draggable={false} />
            </div>

            <div className="wco9-names">
              <span className="wco9-name">WinChat</span>
              <span className="wco9-open">Open</span>
            </div>
            <span className="wco9-names-glow" aria-hidden />
          </div>

          <p className="wco9-intro-version">{APP_VERSION}</p>
          <p className="wco9-intro-skip">Нажми, чтобы пропустить</p>
        </div>
      )}

      {/* ---------------- слайды ---------------- */}
      {phase === "slides" && (
        <div className="wco9-stage">
          <header className="wco9-head">
            <div className="wco9-head-brand">
              <span className="wco9-head-logo" aria-hidden>
                <img src="/logo.svg" alt="" draggable={false} />
              </span>
              <span className="wco9-head-name">
                WinChat <em>Open</em>
              </span>
            </div>
            <button className="wco9-skip" onClick={onFinish} aria-label="Пропустить">
              <X size={18} />
            </button>
          </header>

          <div className="wco9-body" key={current.id}>
            <p className="wco9-kicker">{current.kicker}</p>
            <h1 className="wco9-title">{current.title}</h1>
            <p className="wco9-text">{current.text}</p>

            {current.id === "social" && (
              <div className="wco9-showcase wco9-showcase--feed" aria-hidden>
                <div className="wco9-fcard">
                  <div className="wco9-fcard-head">
                    <span className="wco9-favatar" />
                    <span className="wco9-fline wco9-fline--name" />
                  </div>
                  <div className="wco9-fmedia">
                    <Images className="wco9-fmedia-icon" />
                  </div>
                  <div className="wco9-factions">
                    <HeartIcon />
                    <Clapperboard size={16} />
                    <Sparkles size={16} />
                  </div>
                </div>
                <div className="wco9-frings">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <span className="wco9-fring" key={i} style={{ animationDelay: `${i * 0.08}s` }} />
                  ))}
                </div>
              </div>
            )}

            {current.id === "stories" && (
              <div className="wco9-showcase wco9-showcase--stories" aria-hidden>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div className="wco9-story" key={i} style={{ animationDelay: `${i * 0.12}s` }}>
                    <span className="wco9-story-ring" />
                    <span className="wco9-story-fill" />
                  </div>
                ))}
              </div>
            )}

            {current.id === "servers" && <ServerRail />}

            {current.id === "ready" && (
              <div className="wco9-ready" aria-hidden>
                <span className="wco9-ready-badge">
                  <Check size={18} strokeWidth={2.6} />
                </span>
                <p className="wco9-ready-name">
                  {profile?.nickname ? `Привет, ${profile.nickname}` : "WinChat Open 9.0"}
                </p>
                <p className="wco9-ready-sub">
                  {hasSession ? "Аккаунт и все чаты на месте" : "Создай аккаунт — сервера уже ждут"}
                </p>
              </div>
            )}
          </div>

          <footer className="wco9-foot">
            <div className="wco9-dots" role="tablist" aria-label="Слайды приветствия">
              {SLIDES.map((s, i) => (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={i === slide}
                  aria-label={s.kicker}
                  className={i === slide ? "is-active" : ""}
                  onClick={() => setSlide(i)}
                />
              ))}
            </div>

            <div className="wco9-nav">
              {slide > 0 && (
                <button className="wco9-btn-ghost" onClick={back} aria-label="Назад">
                  <ArrowLeft size={18} />
                </button>
              )}
              <button className="wco9-btn-primary" onClick={next}>
                <span className="wco9-btn-shine" aria-hidden />
                {last ? (install ? "Создать аккаунт" : "Начать") : "Далее"}
                {!last && <ArrowRight size={17} />}
              </button>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}

/** Сердечко как в ленте — своя иконка, чтобы не тянуть лишнего. */
function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2}>
      <path
        d="M12 20s-7-4.6-7-9.4A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7 2.6C19 15.4 12 20 12 20Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
