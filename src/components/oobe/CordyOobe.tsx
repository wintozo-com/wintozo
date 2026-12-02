import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  CheckCheck,
  CircleAlert,
  Copy,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Loader2,
  LockKeyhole,
  Phone,
  PhoneCall,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Star,
  UserRound,
} from "lucide-react";
import {
  isUsernameTaken,
  loginAccount,
  loginByWinpass,
  registerAccount,
  type Profile,
} from "../../lib/supabase";
import { mapAuthError } from "../Auth";
import { rememberLegacyPassword } from "../LegacyScreen";
import {
  normalizeWinpass,
  validateNickname,
  validatePassword,
  validateUsername,
} from "../../lib/utils";
import CallPreviewVideo from "../CallPreviewVideo";
import type { OobeVariant } from "./OobeThemeChooser";
import {
  HappyYearCountdown,
  HappyYearGarland,
  HappyYearHangingOrnaments,
  HappyYearLoader,
  HappyYearMelody,
  HappyYearSnow,
  HappyYearThemeToggle,
} from "../HappyYearDecor";
import "./oobe-7.css";
import "./oobe-8.css";
import "./oobe-cordy.css";
import OobeIceIntro from "./OobeIceIntro";

/* ============================================================
   Cordy 8.0 — объединённое OOBE: холодный лёд 7.0, стекло 5.0
   и Material You 6.0. Новое имя, звонки и новогодний интерфейс.
   ============================================================ */

interface Props {
  /** Есть ли сессия (во время проверки профиля профиль ещё null). */
  hasSession?: boolean;
  /** Активен ли WinPro у пользователя (null — ещё проверяется). */
  winPro?: boolean | null;
  /** Профиль текущего пользователя (null, пока грузится). */
  profile?: Profile | null;
  /** Завершить OOBE и открыть мессенджер. */
  onFinish: () => void;
  /** Стиль OOBE (совместимость с настройками 5/6/7). */
  variant?: OobeVariant;
  /** Режим первого скачивания — с формой регистрации. */
  install?: boolean;
}

type InstallStep = "welcome" | "auth" | "winpass" | "checking" | "success";
type ShowcaseSlide = "name" | "calls" | "newyear" | "ready";

const CHECK_STEPS = ["Аккаунт", "WinPro и подписка", "Безопасность профиля"];

/**
 * На телефонах отключаем тяжёлые бесконечные анимации и уменьшаем количество
 * декоративных элементов — окно обновления должно листаться плавно.
 */
function useCompactOobe() {
  const query = "(max-width: 700px), (pointer: coarse)";
  const [compact, setCompact] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(query);
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return compact;
}

const SLIDES: Array<{
  id: ShowcaseSlide;
  kicker: string;
  title: ReactNode;
  text: string;
}> = [
  {
    id: "name",
    kicker: "Новое имя",
    title: (
      <>
        WinChat стал{" "}
        <em>Cordy</em>
      </>
    ),
    text: "Тот же мессенджер, те же чаты и аккаунт — только имя новое. Мы бережно перенесли всё, что вы любили.",
  },
  {
    id: "calls",
    kicker: "Голосовые звонки",
    title: (
      <>
        Слышать{" "}
        <em>ближе</em>
      </>
    ),
    text: "Звоните прямо из чата: мягкий интерфейс, шумоподавление и живая анимация во время разговора. Входящий звонок подхватится даже в фоне.",
  },
  {
    id: "newyear",
    kicker: "Зимний сезон",
    title: (
      <>
        Новогодний{" "}
        <em>интерфейс</em>
      </>
    ),
    text: "Гирлянды, снег, шарики и праздничная музыка. Оформление включается сразу после обновления и не мешает чтению чатов.",
  },
  {
    id: "ready",
    kicker: "Всё готово",
    title: (
      <>
        Добро{" "}
        <em>пожаловать</em>
      </>
    ),
    text: "Cordy 8.0 уже внутри. Нажмите кнопку — и праздничный мессенджер откроется на этом устройстве.",
  },
];

function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

/** Видео-превью звонков: локальный файл на Android, прямой URL в браузере. */
function useShowcaseMusic(): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      setOn(localStorage.getItem("winchat_oobe_melody") !== "off");
    } catch {
      setOn(true);
    }
  }, []);
  return on;
}

export default function CordyOobe({
  hasSession = false,
  winPro = null,
  profile = null,
  onFinish,
  variant = "you",
  install = false,
}: Props) {
  const [iceIntro, setIceIntro] = useState(true);
  const compact = useCompactOobe();
  const [slideIndex, setSlideIndex] = useState(0);
  const [step, setStep] = useState<InstallStep>(() =>
    hasSession ? "checking" : "welcome",
  );
  const musicOn = useShowcaseMusic();

  /* Форма */
  const [mode, setMode] = useState<"register" | "login">("register");
  const [nickname, setNickname] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [wpInput, setWpInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [issuedWinpass, setIssuedWinpass] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [checkPhase, setCheckPhase] = useState(0);

  const slide = SLIDES[slideIndex];

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("oobe-active");
    return () => root.classList.remove("oobe-active");
  }, []);

  /* Ледяная заставка с SVG-фильтрами тяжёлая для телефонов — пропускаем её. */
  useEffect(() => {
    if (compact) setIceIntro(false);
  }, [compact]);

  /* Работаем только с актуальными данными в таймерах/колбэках. */
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: compact ? "auto" : "smooth" });
  }, [step, compact]);

  useEffect(() => {
    if (hasSession && step === "welcome") setStep("checking");
  }, [hasSession, step]);

  useEffect(() => {
    if (step === "checking" && profile) setStep("success");
  }, [step, profile]);

  useEffect(() => {
    if (step !== "checking") return;
    setCheckPhase(0);
    const t1 = window.setTimeout(() => setCheckPhase(1), 800);
    const t2 = window.setTimeout(() => setCheckPhase(2), 1650);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [step]);

  const stepLabel = useMemo(() => {
    if (!install) return "Обновление Cordy 8.0";
    if (step === "welcome") return "Первый запуск";
    if (step === "auth") return "Аккаунт";
    if (step === "winpass") return "WinPass";
    if (step === "checking") return "Проверка";
    return "Готово";
  }, [install, step]);

  const goPrev = useCallback(() => {
    setSlideIndex((i) => (i > 0 ? i - 1 : SLIDES.length - 1));
  }, []);

  const goNext = useCallback(() => {
    setSlideIndex((i) => (i < SLIDES.length - 1 ? i + 1 : 0));
  }, []);

  useEffect(() => {
    // На телефоне не листаем слайды сами: авто-смена высоты и плавный скролл
    // выглядят как «тряска» и мешают читать.
    if (install || compact) return;
    const timer = window.setInterval(goNext, 6500);
    return () => window.clearInterval(timer);
  }, [goNext, install, compact]);

  /* ---------------- Аутентификация ---------------- */
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const uErr = validateUsername(username);
    if (uErr) return setError(uErr);
    const pErr = validatePassword(password);
    if (pErr) return setError(pErr);

    setLoading(true);
    try {
      if (mode === "register") {
        const nErr = validateNickname(nickname);
        if (nErr) return setError(nErr);
        if (await isUsernameTaken(username.trim())) {
          return setError("Такой username уже занят");
        }

        const result = await registerAccount({
          username: username.trim().toLowerCase(),
          password,
          nickname: nickname.trim(),
        });
        if (!result.ok) return setError(result.notice ?? mapAuthError(result.error));

        void rememberLegacyPassword(password);
        if (result.winpass) {
          setIssuedWinpass(result.winpass);
          setStep("winpass");
          return;
        }
        setStep("checking");
      } else {
        const result = await loginAccount(username.trim(), password);
        if (!result.ok) return setError(mapAuthError(result.error));
        setStep("checking");
      }
    } catch {
      setError("Нет соединения с сервером. Проверьте интернет.");
    } finally {
      setLoading(false);
    }
  }

  async function submitWinpass(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const code = normalizeWinpass(wpInput);
    if (!code) {
      return setError("Неверный формат WinPass. Пример: 33b42-a1b2c3d4e5f6");
    }
    setLoading(true);
    try {
      await loginByWinpass(code);
      setStep("checking");
    } catch (errCaught) {
      setError(mapAuthError(errCaught));
    } finally {
      setLoading(false);
    }
  }

  function copyWinpass() {
    if (!issuedWinpass) return;
    navigator.clipboard?.writeText(issuedWinpass).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const panelTitle = install
    ? step === "welcome"
      ? "Добро пожаловать"
      : step === "auth"
        ? mode === "register"
          ? "Создайте аккаунт"
          : "С возвращением"
        : step === "winpass"
          ? "Аккаунт создан"
          : step === "checking"
            ? "Проверяем аккаунт"
            : "С Новым годом!"
    : slide.kicker;

  return (
    <div className="ny7 ny7--update ny8 cordy-ny" data-variant={variant}>
      <div className="ny7-bg" aria-hidden="true" />
      <div className="cordy-ny-aurora" aria-hidden="true" />
      <HappyYearGarland className="ny7-garland" bulbs={compact ? 12 : 22} />
      {!compact && <HappyYearHangingOrnaments className="ny7-hanging" />}
      <HappyYearSnow className="ny7-snow" count={compact ? 10 : 34} />
      {musicOn && <HappyYearMelody className="ny7-melody" />}
      <HappyYearThemeToggle className="ny7-theme" />

      <header className="ny7-topbar">
        <div className="ny7-brand">
          <span className="ny7-logo cordy-ny-logo">
            <img src="/cordy-logo.svg" alt="Cordy" width={52} height={52} decoding="async" />
          </span>
          <span className="ny7-brand-copy">
            <strong>Cordy</strong>
            <small>Messenger · 8.0</small>
          </span>
        </div>
        <span className="ny7-badge cordy-ny-badge">
          <Snowflake /> 2027
        </span>
      </header>

      <main className="cordy-ny-shell">
        {/* ---------------- Левая сцена ---------------- */}
        <section className="cordy-ny-hero">
          <span className="ny7-eyebrow cordy-ny-eyebrow">
            <Sparkles /> {stepLabel}
          </span>

          {install ? (
            <>
              <h1 className="ny7-hero-title cordy-ny-title">
                С наступающим{" "}
                <em>2027 годом!</em>
              </h1>
              <p className="ny7-hero-text cordy-ny-lead">
                Праздничная версия Cordy уже установлена. Создайте аккаунт или
                войдите — и встречайте Новый год вместе.
              </p>
            </>
          ) : (
            <div className="cordy-ny-slide" key={slide.id}>
              <h1 className="ny7-hero-title cordy-ny-title">{slide.title}</h1>
              <p className="ny7-hero-text cordy-ny-lead">{slide.text}</p>
            </div>
          )}

          <div className="ny7-year cordy-ny-year" aria-hidden="true">
            <span className="ny7-year-snow">
              <Snowflake />
            </span>
            <span className="ny7-year-digits">8.0</span>
            <span className="cordy-ny-year-spark">✦</span>
          </div>

          <HappyYearCountdown className="ny7-countdown cordy-ny-countdown" />

          <ul className="ny7-features cordy-ny-features">
            <li>
              <span className="ny7-feature-orb ny7-feature-orb--red">
                <PhoneCall />
              </span>
              Звонки в Cordy
            </li>
            <li>
              <span className="ny7-feature-orb ny7-feature-orb--green">
                <ShieldCheck />
              </span>
              {winPro === null ? "Проверяем WinPro" : winPro ? "WinPro активен" : "Доступно всем"}
            </li>
            <li>
              <span className="ny7-feature-orb ny7-feature-orb--gold">
                <Sparkles />
              </span>
              Новогодний стиль
            </li>
          </ul>

          {/* Видео-превью звонков */}
          <div className="cordy-ny-preview">
            <div className="cordy-ny-preview-halo" aria-hidden="true" />
            <div className="cordy-ny-preview-screen">
              <CallPreviewVideo className="cordy-ny-preview-video" />
              <span className="cordy-ny-preview-chip">
                <Phone /> Cordy Calls
              </span>
            </div>
            <span className="cordy-ny-preview-caption">
              <Star /> Превью звонков — уже внутри приложения
            </span>
          </div>
        </section>

        {/* ---------------- Правая панель ---------------- */}
        <section className="ny7-panel cordy-ny-panel">
          {install ? (
            <InstallPanel
              step={step}
              mode={mode}
              setMode={setMode}
              error={error}
              setError={setError}
              loading={loading}
              nickname={nickname}
              setNickname={setNickname}
              username={username}
              setUsername={setUsername}
              password={password}
              setPassword={setPassword}
              showPw={showPw}
              setShowPw={setShowPw}
              wpInput={wpInput}
              setWpInput={setWpInput}
              submit={submit}
              submitWinpass={submitWinpass}
              issuedWinpass={issuedWinpass}
              copied={copied}
              copyWinpass={copyWinpass}
              closeWinpass={() => setStep("checking")}
              onWelcomeRegister={() => {
                setMode("register");
                setError(null);
                setStep("auth");
              }}
              onWelcomeLogin={() => {
                setMode("login");
                setError(null);
                setStep("auth");
              }}
              backToWelcome={() => {
                setError(null);
                setStep("welcome");
              }}
              checkPhase={checkPhase}
              nicknameOrFriend={profile?.nickname?.trim() || "друг"}
              onFinish={onFinish}
            />
          ) : (
            <ShowcasePanel
              slide={slide}
              index={slideIndex}
              onPrev={goPrev}
              onNext={goNext}
              onJump={setSlideIndex}
              onFinish={onFinish}
              winPro={winPro}
            />
          )}
        </section>
      </main>

      {iceIntro && <OobeIceIntro onDone={() => setIceIntro(false)} />}
    </div>
  );
}

/* ============================================================
   Панель «Что нового» для обновления
   ============================================================ */
function ShowcasePanel({
  slide,
  index,
  onPrev,
  onNext,
  onJump,
  onFinish,
  winPro,
}: {
  slide: (typeof SLIDES)[number];
  index: number;
  onPrev: () => void;
  onNext: () => void;
  onJump: (i: number) => void;
  onFinish: () => void;
  winPro: boolean | null;
}) {
  const items = [
    { icon: <Gift />, tone: "red", title: "Новое имя", text: "WinChat 8.0 → Cordy Messenger. Аккаунт и чаты на месте." },
    { icon: <PhoneCall />, tone: "green", title: "Звонки", text: "Голосовые вызовы прямо из чата, с приятной анимацией." },
    { icon: <Sparkles />, tone: "gold", title: "Новогодний стиль", text: "Гирлянды, снег и музыка — в этот праздничный сезон." },
    { icon: <ShieldCheck />, tone: "blue", title: "Безопасность", text: "Тот же аккаунт и WinPro, проверка защиты профиля." },
  ];

  return (
    <div className="cordy-ny-steps">
      <div className="ny7-panel-top">
        <span className="ny7-panel-step">
          {index + 1} / {SLIDES.length}
        </span>
        <div className="ny7-progress" aria-hidden="true">
          {SLIDES.map((s, i) => (
            <span key={s.id} className={i <= index ? "is-active" : ""} />
          ))}
        </div>
      </div>

      <div className="cordy-ny-panel-head" key={slide.id}>
        <span className="cordy-ny-kicker">{slide.kicker}</span>
        <h2>{slide.title}</h2>
        <p>{slide.text}</p>
      </div>

      <div className="ny7-news cordy-ny-news">
        {items.map((item) => (
          <article className={`ny7-news-card cordy-ny-news-card is-${item.tone}`} key={item.title}>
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

      <div className="cordy-ny-dots" role="tablist" aria-label="Слайды OOBE">
        {SLIDES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            className={i === index ? "is-active" : ""}
            onClick={() => onJump(i)}
          >
            {s.kicker}
          </button>
        ))}
      </div>

      <div className="ny7-actions cordy-ny-actions">
        <button type="button" className="ny7-secondary cordy-ny-round" onClick={onPrev}>
          <ArrowLeft /> Назад
        </button>
        {index < SLIDES.length - 1 ? (
          <button type="button" className="ny7-primary cordy-ny-primary" onClick={onNext}>
            <span>Далее</span>
            <ArrowRight />
          </button>
        ) : (
          <button type="button" className="ny7-primary cordy-ny-primary" onClick={onFinish}>
            <span>Открыть Cordy</span>
            <CheckCheck />
          </button>
        )}
      </div>

      {winPro !== null && (
        <p className="ny7-footnote">
          <ShieldCheck />
          {winPro
            ? "WinPro активен — все возможности Cordy доступны."
            : "Базовые возможности доступны всем."}
        </p>
      )}
    </div>
  );
}

/* ============================================================
   Панель первого запуска: регистрация / вход / проверка
   ============================================================ */
function InstallPanel(props: {
  step: InstallStep;
  mode: "register" | "login";
  setMode: (m: "register" | "login") => void;
  error: string | null;
  setError: (v: string | null) => void;
  loading: boolean;
  nickname: string;
  setNickname: (v: string) => void;
  username: string;
  setUsername: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  showPw: boolean;
  setShowPw: (fn: (v: boolean) => boolean) => void;
  wpInput: string;
  setWpInput: (v: string) => void;
  submit: (e: FormEvent) => void;
  submitWinpass: (e: FormEvent) => void;
  issuedWinpass: string | null;
  copied: boolean;
  copyWinpass: () => void;
  closeWinpass: () => void;
  onWelcomeRegister: () => void;
  onWelcomeLogin: () => void;
  backToWelcome: () => void;
  checkPhase: number;
  nicknameOrFriend: string;
  onFinish: () => void;
}) {
  const {
    step,
    mode,
    setMode,
    error,
    setError,
    loading,
    nickname,
    setNickname,
    username,
    setUsername,
    password,
    setPassword,
    showPw,
    setShowPw,
    wpInput,
    setWpInput,
    submit,
    submitWinpass,
    issuedWinpass,
    copied,
    copyWinpass,
    closeWinpass,
    onWelcomeRegister,
    onWelcomeLogin,
    backToWelcome,
    checkPhase,
    nicknameOrFriend,
    onFinish,
  } = props;

  const stepIndex =
    step === "welcome" ? 0 : step === "auth" || step === "winpass" ? 1 : step === "checking" ? 2 : 3;

  return (
    <div className="cordy-ny-steps">
      <div className="ny7-panel-top">
        <span className="ny7-panel-step">
          Шаг {Math.min(stepIndex + 1, 3)} из 3
        </span>
        <div className="ny7-progress" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={stepIndex > i ? "is-done" : stepIndex === i ? "is-active" : ""}
            />
          ))}
        </div>
      </div>

      {step === "welcome" && (
        <div className="ny7-step cordy-ny-panel-head" key="welcome">
          <span className="cordy-ny-kicker">Первый запуск</span>
          <h2>
            Добро пожаловать
            <br />в <em>Cordy 8.0</em>
          </h2>
          <p>
            Установка завершена. Звонки, новогодний стиль и обновлённый
            интерфейс уже здесь.
          </p>

          <div className="ny7-actions">
            <button type="button" className="ny7-primary cordy-ny-primary" onClick={onWelcomeRegister}>
              <span>Создать аккаунт</span>
              <ArrowRight />
            </button>
            <button type="button" className="ny7-secondary cordy-ny-round" onClick={onWelcomeLogin}>
              У меня уже есть аккаунт
            </button>
          </div>

          <div className="ny7-chips">
            <span>
              <PhoneCall /> Звонки
            </span>
            <span>
              <Snowflake /> Новогодний стиль
            </span>
            <span>
              <Gift /> Подарок внутри
            </span>
          </div>
        </div>
      )}

      {step === "auth" && (
        <div className="ny7-step" key="auth">
          <button type="button" className="ny7-back" onClick={backToWelcome}>
            <ArrowLeft /> Назад
          </button>

          <div className="cordy-ny-tabs" data-mode={mode}>
            <span className="cordy-ny-tab-thumb" aria-hidden="true" />
            <button
              type="button"
              aria-selected={mode === "register"}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
            >
              Регистрация
            </button>
            <button
              type="button"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
            >
              Вход
            </button>
          </div>

          <form className="ny7-form" onSubmit={submit}>
            {mode === "register" && (
              <NyField
                icon={<UserRound />}
                label="Ваше имя"
                value={nickname}
                onChange={setNickname}
                placeholder="Как вас звать?"
                maxLength={30}
                autoFocus
                autoComplete="nickname"
              />
            )}
            <NyField
              icon={<AtSign />}
              label="Username"
              value={username}
              onChange={setUsername}
              placeholder="юзернейм латиницей"
              maxLength={20}
              autoComplete="username"
            />
            <NyField
              icon={<LockKeyhole />}
              label="Пароль"
              value={password}
              onChange={setPassword}
              placeholder={mode === "register" ? "минимум 6 символов" : "ваш пароль"}
              type={showPw ? "text" : "password"}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              trailing={
                <button
                  type="button"
                  className="ny7-field-trail"
                  aria-label={showPw ? "Скрыть пароль" : "Показать пароль"}
                  onClick={() => setShowPw((v) => !v)}
                >
                  {showPw ? <Eye /> : <EyeOff />}
                </button>
              }
            />

            {error && (
              <div className="ny7-error">
                <CircleAlert />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="ny7-primary cordy-ny-primary" disabled={loading}>
              {loading ? (
                <Loader2 className="ny7-spin" />
              ) : (
                <>
                  <span>{mode === "register" ? "Создать аккаунт" : "Войти"}</span>
                  <ArrowRight />
                </>
              )}
            </button>
          </form>

          <NyWinpassSection
            onSubmit={submitWinpass}
            value={wpInput}
            onChange={setWpInput}
            loading={loading}
          />
        </div>
      )}

      {step === "winpass" && issuedWinpass && (
        <div className="ny7-step ny7-step--center" key="winpass">
          <div className="ny7-mark ny7-mark--gift">
            <Gift />
          </div>
          <h2>Аккаунт создан</h2>
          <p>
            Сохраните <b>WinPass</b> — код восстановления, привязанный к аккаунту
            навсегда.
          </p>
          <div className="ny7-code">{issuedWinpass}</div>
          <div className="ny7-actions">
            <button type="button" className="ny7-secondary cordy-ny-round" onClick={copyWinpass}>
              {copied ? <CheckCheck /> : <Copy />}
              {copied ? "Скопировано" : "Скопировать код"}
            </button>
            <button type="button" className="ny7-primary cordy-ny-primary" onClick={closeWinpass}>
              <span>Продолжить</span>
              <ArrowRight />
            </button>
          </div>
        </div>
      )}

      {step === "checking" && (
        <div className="ny7-step ny7-step--center" key="checking">
          <HappyYearLoader className="ny7-crystal-loader" compact label="Готовим праздник…" />
          <div className="ny7-loader" aria-hidden="true">
            <span />
            <span />
            <span />
            <Snowflake />
          </div>
          <h2>Проверяем аккаунт…</h2>
          <p>Совсем чуть-чуть — проверяем профиль, WinPro и безопасность.</p>

          <div className="ny7-checks">
            {CHECK_STEPS.map((label, i) => {
              const on = checkPhase >= i;
              const done = checkPhase > i;
              return (
                <div key={label} className={cn("ny7-check", on && "is-on")}>
                  <i>{done ? <Check /> : <Loader2 className={on ? "ny7-spin" : ""} />}</i>
                  {label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {step === "success" && (
        <div className="ny7-step ny7-step--center" key="success">
          <div className="ny7-success-mark">
            <CheckCheck />
          </div>
          <h2>
            С Новым годом,
            <br />
            <em>{nicknameOrFriend}!</em>
          </h2>
          <p>
            Аккаунт проверен. Внутри — чаты, каналы, звонки и праздничное
            оформление Cordy 8.0.
          </p>
          <div className="ny7-actions">
            <button type="button" className="ny7-primary cordy-ny-primary" onClick={onFinish}>
              <span>Открыть Cordy</span>
              <ArrowRight />
            </button>
          </div>
          <div className="ny7-chips">
            <span>
              <ShieldCheck /> Профиль защищён
            </span>
            <span>
              <Snowflake /> Новогодний стиль
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Поле ввода ---------- */
function NyField({
  label,
  value,
  onChange,
  placeholder,
  icon,
  type = "text",
  maxLength,
  autoFocus,
  autoComplete,
  trailing,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  icon: ReactNode;
  type?: string;
  maxLength?: number;
  autoFocus?: boolean;
  autoComplete?: string;
  trailing?: ReactNode;
}) {
  return (
    <label className="ny7-field">
      <span className="ny7-field-label">{label}</span>
      <span className="ny7-field-box">
        {icon}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          type={type}
          maxLength={maxLength}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
        />
        {trailing}
      </span>
    </label>
  );
}

/* ---------- Вход по WinPass ---------- */
function NyWinpassSection({
  onSubmit,
  value,
  onChange,
  loading,
}: {
  onSubmit: (e: FormEvent) => void;
  value: string;
  onChange: (v: string) => void;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="ny7-winpass">
      {!open ? (
        <button type="button" className="ny7-winpass-cta" onClick={() => setOpen(true)}>
          <KeyRound />
          Войти по WinPass
        </button>
      ) : (
        <div className="ny7-winpass-card">
          <h3>Вход по WinPass</h3>
          <p>Введите код восстановления, который сохранили при регистрации.</p>
          <form onSubmit={onSubmit}>
            <NyField
              icon={<KeyRound />}
              label="WinPass"
              value={value}
              onChange={onChange}
              placeholder="33b42-a1b2c3d4e5f6"
              autoComplete="off"
            />
            <div className="ny7-actions ny7-actions--row">
              <button type="submit" className="ny7-primary cordy-ny-primary" disabled={loading}>
                {loading ? <Loader2 className="ny7-spin" /> : <span>Войти</span>}
              </button>
              <button type="button" className="ny7-back" onClick={() => setOpen(false)}>
                Отмена
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
