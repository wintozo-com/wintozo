import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  Gift,
  MessageCircle,
  ShieldCheck,
  Snowflake,
  Sparkles,
} from "lucide-react";
import type { OobeVariant } from "./OobeThemeChooser";
import {
  HappyYearCountdown,
  HappyYearGarland,
  HappyYearHangingOrnaments,
  HappyYearMelody,
  HappyYearThemeToggle,
  HappyYearSnow,
} from "../HappyYearDecor";
import "./oobe-7.css";
import "./oobe-8.css";
import OobeIceIntro from "./OobeIceIntro";

interface Props {
  /** Активен ли WinPro у пользователя (null — ещё проверяется). */
  winPro: boolean | null;
  /** Завершить OOBE и открыть мессенджер. */
  onFinish: () => void;
  /** Стиль OOBE (совместимость с настройками 7.x). */
  variant?: OobeVariant;
}

type Step = 1 | 2;
type TransitionPhase = "idle" | "winchat" | "shatter" | "cordy";

const OLD_LETTERS = "WinChat 7.0".split("");
const SHARDS = [1, 2, 3, 4];

const WHATS_NEW = [
  {
    icon: <Gift />,
    tone: "red" as const,
    title: "Новое имя",
    text: "Cordy Messenger — тот же мессенджер, который вы уже знаете.",
  },
  {
    icon: <Check />,
    tone: "green" as const,
    title: "Тот же аккаунт",
    text: "Входите как обычно: все настройки и подписки остались с вами.",
  },
  {
    icon: <MessageCircle />,
    tone: "gold" as const,
    title: "Все чаты на месте",
    text: "Личные сообщения, каналы и история переписки сохранены.",
  },
  {
    icon: <Sparkles />,
    tone: "blue" as const,
    title: "Обновлённый интерфейс",
    text: "Версия 8.0 стала чище, спокойнее и заметно отзывчивее.",
  },
];

/**
 * OOBE обновления до Cordy 8.0 — открытка в стиле 7.0.
 * Ледяная заставка разбивается без логотипов Cordy, после чего в OOBE
 * играет сцена: WinChat 7.0 рассыпается и появляется Cordy 8.0.
 */
export default function OobeUpdate8({ winPro, onFinish, variant = "you" }: Props) {
  const [step, setStep] = useState<Step>(1);
  /* Ледяная заставка 7.0 остаётся и в 8.0. */
  const [iceIntro, setIceIntro] = useState(true);
  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>("idle");

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("oobe-active");
    return () => root.classList.remove("oobe-active");
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  /* Сцена смены имени запускается сразу после ледяной заставки. */
  useEffect(() => {
    if (iceIntro) return;
    setTransitionPhase("winchat");
    const toShatter = window.setTimeout(() => setTransitionPhase("shatter"), 1000);
    const toCordy = window.setTimeout(() => setTransitionPhase("cordy"), 1650);
    return () => {
      window.clearTimeout(toShatter);
      window.clearTimeout(toCordy);
    };
  }, [iceIntro]);

  return (
    <div className="ny7 ny7--update ny8" data-variant={variant}>
      <div className="ny7-bg" aria-hidden="true" />
      <HappyYearGarland className="ny7-garland" bulbs={22} />
      <HappyYearHangingOrnaments className="ny7-hanging" />
      <HappyYearSnow className="ny7-snow" count={34} />
      <HappyYearMelody className="ny7-melody" />
      <HappyYearThemeToggle className="ny7-theme" />

      <header className="ny7-topbar">
        <div className="ny7-brand">
          <span className="ny7-logo">
            <img src="/cordy-logo.svg" alt="Cordy" width={52} height={52} decoding="async" />
          </span>
          <span className="ny7-brand-copy">
            <strong>Cordy</strong>
            <small>Messenger</small>
          </span>
        </div>
        <span className="ny7-badge">
          <Snowflake /> 8.0 · Closed Beta
        </span>
      </header>

      <main className="ny7-shell ny7-shell--update">
        <section className="ny7-hero">
          <h1 className="ny7-hero-title">
            {step === 1 ? (
              <>
                Cordy
                <em>8.0</em>
              </>
            ) : (
              <>
                Новое имя
                <em>Cordy Messenger</em>
              </>
            )}
          </h1>
          <p className="ny7-hero-text">
            {step === 1
              ? "Эпоха WinChat прошла. Встречайте обновленный WinChat только под названием Cordy Messenger!"
              : "Тот же мессенджер — теперь под названием Cordy Messenger. Все чаты и аккаунт остались с вами."}
          </p>

          <div className="ny7-year" aria-hidden="true">
            <span className="ny7-year-snow">
              <Snowflake />
            </span>
            <span className="ny7-year-digits">8.0</span>
          </div>

          <HappyYearCountdown className="ny7-countdown" />

          <ul className="ny7-features">
            <li>
              <span className="ny7-feature-orb ny7-feature-orb--red">
                <Check />
              </span>
              Тот же аккаунт
            </li>
            <li>
              <span className="ny7-feature-orb ny7-feature-orb--green">
                <MessageCircle />
              </span>
              Все чаты на месте
            </li>
            <li>
              <span className="ny7-feature-orb ny7-feature-orb--gold">
                <ShieldCheck />
              </span>
              {winPro === null ? "Проверяем WinPro" : winPro ? "WinPro активен" : "Доступно всем"}
            </li>
          </ul>
        </section>

        <section className="ny7-panel ny7-panel--wide">
          <div className="ny7-panel-top">
            <span className="ny7-panel-step">Шаг {step} из 2</span>
            <div className="ny7-progress" aria-hidden="true">
              <span className={step >= 1 ? "is-active" : ""} />
              <span className={step >= 2 ? "is-active" : ""} />
            </div>
          </div>

          {step === 1 ? (
            <div className="ny7-step ny7-step--center" key="u1">
              <div
                className="ny8-transition"
                data-phase={transitionPhase}
                aria-label="WinChat 7.0 становится Cordy 8.0"
              >
                <div className="ny8-transition-old" aria-hidden="true">
                  <div className="ny8-transition-logo">
                    {SHARDS.map((n) => (
                      <span key={n} className={`ny8-transition-shard ny8-transition-shard--${n}`}>
                        <img src="/logo.jpg" alt="" draggable={false} />
                      </span>
                    ))}
                  </div>
                  <p className="ny8-transition-old-word">
                    {OLD_LETTERS.map((ch, i) => (
                      <span key={i} style={{ "--n": i } as CSSProperties}>
                        {ch}
                      </span>
                    ))}
                  </p>
                </div>

                <div className="ny8-transition-new" aria-hidden="true">
                  <img className="ny8-transition-new-logo" src="/cordy-logo.svg" alt="" draggable={false} />
                  <p className="ny8-transition-new-word">Cordy 8.0</p>
                </div>
              </div>

              <h2>
                Обновление завершено!
                <br />
                <em>Cordy 8.0</em>
              </h2>
              <p>Старое имя исчезает — остаются ваши чаты, друзья и аккаунт.</p>

              <div className="ny7-actions">
                <button type="button" className="ny7-primary" onClick={() => setStep(2)}>
                  <span>Смотреть, что нового</span>
                  <ArrowRight />
                </button>
                <button type="button" className="ny7-secondary" onClick={onFinish}>
                  Открыть Cordy
                </button>
              </div>
            </div>
          ) : (
            <div className="ny7-step" key="u2">
              <button type="button" className="ny7-back" onClick={() => setStep(1)}>
                <ArrowLeft /> Назад
              </button>
              <h2>
                Что нового в <em>8.0</em>
              </h2>
              <p>Новое имя — и всё, что вы любили, осталось на месте.</p>

              <div className="ny7-news">
                {WHATS_NEW.map((item) => (
                  <article className="ny7-news-card" key={item.title}>
                    <span className={`ny7-news-orb ny7-news-orb--${item.tone}`} aria-hidden="true">
                      {item.icon}
                    </span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.text}</p>
                    </div>
                  </article>
                ))}
              </div>

              {winPro !== null && (
                <p className="ny7-footnote">
                  <ShieldCheck />
                  {winPro
                    ? "WinPro активен — все возможности Cordy доступны."
                    : "Базовые возможности доступны всем."}
                </p>
              )}

              <div className="ny7-actions">
                <button type="button" className="ny7-primary" onClick={onFinish}>
                  <span>Открыть Cordy Messenger</span>
                  <CheckCheck />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {iceIntro && <OobeIceIntro onDone={() => setIceIntro(false)} />}
    </div>
  );
}
