import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  AtSign,
  ArrowRight,
  CircleAlert,
  CheckCheck,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { emailFor, loginByWinpass, supabase, type Profile } from "../../../../lib/supabase";
import { mapAuthError } from "../../../Auth";
import {
  normalizeWinpass,
  validateNickname,
  validatePassword,
  validateUsername,
} from "../../../../lib/utils";
import { cn } from "../../../../utils/cn";
import {
  Oobe10Aurora,
  Oobe10Button,
  Oobe10Hero,
  Oobe10Steps,
} from "./Oobe10Shared";
import "./oobe10.css";

interface Props {
  /** Есть ли сессия (во время проверки профиля профиль ещё null). */
  hasSession: boolean;
  /** Профиль текущего пользователя (null, пока грузится). */
  profile: Profile | null;
  /** Завершить OOBE и открыть мессенджер. */
  onFinish: () => void;
}

type Step = "welcome" | "auth" | "winpass" | "checking" | "success";

const CHECKS = [
  "Создание защищённого профиля…",
  "Проверка WinPro…",
  "Синхронизация настроек…",
  "Восстановление темы Liquid Glass…",
  "Настройка WinChat Glass…",
  "Финальная проверка…",
];

/**
 * Первый запуск WinChat 10: приветствие → регистрация/вход →
 * проверка → и сразу в мессенджер с темой WinChat Glass.
 */
export default function OobeInstall10({ hasSession, profile, onFinish }: Props) {
  const [step, setStep] = useState<Step>(() => (hasSession ? "checking" : "welcome"));
  const [mode, setMode] = useState<"register" | "login">("register");

  const [nickname, setNickname] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [wpInput, setWpInput] = useState("");
  const [wpOpen, setWpOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [issuedWinpass, setIssuedWinpass] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [checkPhase, setCheckPhase] = useState(0);
  const [checksDone, setChecksDone] = useState(false);

  /* Уже вошли (сессия сохранена) → сразу проверка. */
  useEffect(() => {
    if (hasSession && step === "welcome") setStep("checking");
  }, [hasSession, step]);

  /* Профиль получен → успех проверок (бан проверяется в App). */
  useEffect(() => {
    if (step === "checking" && profile) {
      setCheckPhase(CHECKS.length);
      setChecksDone(true);
      const t = window.setTimeout(() => setStep("success"), 1300);
      return () => window.clearTimeout(t);
    }
  }, [step, profile]);

  /* Ожидание профиля не должно висеть вечно без статуса. */
  useEffect(() => {
    if (step !== "checking" || profile) return;
    let alive = true;
    const timers: number[] = [];
    const total = 5200;
    const weights = [1, 1.1, 1.2, 1.3, 1.4];
    const sum = weights.reduce((a, b) => a + b, 0);
    let acc = 0;

    timers.push(
      window.setTimeout(() => {
        if (alive) setCheckPhase(1);
      }, 0)
    );

    weights.forEach((w, i) => {
      acc += w;
      if (i === weights.length - 1) return;
      timers.push(
        window.setTimeout(() => {
          if (alive) setCheckPhase(i + 2);
        }, Math.round((acc / sum) * total))
      );
    });

    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [step, profile]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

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

        const { data: taken } = await supabase
          .from("profiles")
          .select("id")
          .ilike("username", username.trim())
          .maybeSingle();
        if (taken) return setError("Такой username уже занят");

        const { data, error: upErr } = await supabase.auth.signUp({
          email: emailFor(username),
          password,
          options: {
            data: {
              username: username.trim().toLowerCase(),
              nickname: nickname.trim(),
            },
          },
        });
        if (upErr) return setError(mapAuthError(upErr));

        if (data.user && !data.session) {
          const { error: siErr } = await supabase.auth.signInWithPassword({
            email: emailFor(username),
            password,
          });
          if (siErr) return setError(mapAuthError(siErr));
        }

        /* Забрать WinPass, выданный триггером на сервере */
        const uid = data.user?.id;
        if (uid) {
          let code: string | null = null;
          for (let attempt = 0; attempt < 5 && !code; attempt++) {
            const { data: prof } = await supabase
              .from("profiles")
              .select("winpass")
              .eq("id", uid)
              .maybeSingle();
            code = (prof as { winpass?: string } | null)?.winpass || null;
            if (!code) await new Promise((r) => setTimeout(r, 400));
          }
          if (code) {
            setIssuedWinpass(code);
            setStep("winpass");
            return;
          }
        }
        setStep("checking");
      } else {
        const { error: inErr } = await supabase.auth.signInWithPassword({
          email: emailFor(username),
          password,
        });
        if (inErr) return setError(mapAuthError(inErr));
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
    if (!code) return setError("Неверный формат WinPass. Пример: 33b42-a1b2c3d4e5f6");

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

  const stepIndex = step === "welcome" ? 1 : step === "auth" || step === "winpass" ? 2 : 3;

  return (
    <div className="oob10-root oob10-font">
      <Oobe10Aurora />
      <Oobe10Steps step={stepIndex} total={3} />

      {/* ============ ПРИВЕТСТВИЕ УСТАНОВКИ ============ */}
      {step === "welcome" && (
        <div className="oob10-shell">
          <Oobe10Hero install />
          <p className="oob10-copy">
            Установка завершена! Добро пожаловать в <b>WinChat 10</b>. Создайте
            аккаунт — и Liquid Glass тема сразу станет вашей основной темой.
          </p>
          <Oobe10Button onClick={() => setStep("auth")}>Продолжить</Oobe10Button>
        </div>
      )}

      {/* ============ РЕГИСТРАЦИЯ ИЛИ ВХОД ============ */}
      {step === "auth" && (
        <div className="oob10-auth-shell">
            <div className="oob10-auth-brand">
              <span className="oob10-auth-brand-logo">
                <img src="/logo.jpg" alt="" />
              </span>
              <div className="text-left">
                <p className="oob10-auth-brand-name">WinChat</p>
                <p className="oob10-auth-brand-mode">
                  {mode === "register" ? "Регистрация" : "Вход"}
                </p>
              </div>
            </div>

            <div className="oob10-auth-card">
              <div className="oob10-auth-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => setMode("register")}
                  className={cn("oob10-auth-tab", mode === "register" && "is-active")}
                >
                  Регистрация
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => setMode("login")}
                  className={cn("oob10-auth-tab", mode === "login" && "is-active")}
                >
                  Вход
                </button>
              </div>

              <form onSubmit={submit}>
                {mode === "register" && (
                  <Oobe10Field
                    icon={<UserRound className="h-4 w-4" />}
                    label="Ваше имя"
                    value={nickname}
                    onChange={setNickname}
                    placeholder="Как вас звать?"
                    maxLength={30}
                    autoFocus
                  />
                )}
                <Oobe10Field
                  icon={<AtSign className="h-4 w-4" />}
                  label="Username"
                  value={username}
                  onChange={setUsername}
                  placeholder="юзернейм латиницей"
                  maxLength={20}
                />
                <Oobe10Field
                  icon={<LockKeyhole className="h-4 w-4" />}
                  label="Пароль"
                  value={password}
                  onChange={setPassword}
                  placeholder="минимум 6 символов"
                  type={showPw ? "text" : "password"}
                  trailing={
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Скрыть пароль" : "Показать пароль"}
                      className="text-[#3f6df6]/80"
                    >
                      {showPw ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </button>
                  }
                />

                {error && (
                  <div className="oob10-error">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" disabled={loading} className="oob10-btn">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Продолжить
                  <span className="oob10-btn-icon" aria-hidden>
                    <ArrowRight className="h-4 w-4" strokeWidth={3} />
                  </span>
                </button>
              </form>

              <div className="oob10-winpass">
                {!wpOpen ? (
                  <button
                    type="button"
                    onClick={() => setWpOpen(true)}
                    className="oob10-auth-switch flex items-center justify-center gap-1.5"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Войти по WinPass
                  </button>
                ) : (
                  <form onSubmit={submitWinpass} className="oob10-winpass-box">
                    <Oobe10Field
                      icon={<KeyRound className="h-4 w-4" />}
                      label="WinPass"
                      value={wpInput}
                      onChange={setWpInput}
                      placeholder="33b42-a1b2c3d4e5f6"
                    />
                    {error && (
                      <div className="oob10-error">
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}
                    <button type="submit" disabled={loading} className="oob10-btn">
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Войти по WinPass
                      <span className="oob10-btn-icon" aria-hidden>
                        <KeyRound className="h-4 w-4" strokeWidth={2.6} />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWpOpen(false)}
                      className="oob10-auth-switch"
                    >
                      Назад
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
      )}

      {/* ============ ВЫДАННЫЙ WINPASS ============ */}
      {step === "winpass" && issuedWinpass && (
        <div className="oob10-auth-shell">
          <div className="oob10-auth-card text-center">
            <p className="oob10-result-text">Аккаунт создан! 🎉</p>
            <p className="mt-2 text-[12.5px] leading-relaxed font-semibold text-[#12295c]/55">
              Сохраните <b>WinPass</b> — код восстановления, привязанный к
              аккаунту навсегда.
            </p>
            <div className="oob10-winpass-code">{issuedWinpass}</div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(issuedWinpass).catch(() => undefined);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              }}
              className="oob10-auth-switch mt-3 rounded-full bg-white/70 py-3"
            >
              {copied ? "Скопировано ✓" : "Скопировать код"}
            </button>
            <Oobe10Button onClick={() => setStep("checking")}>Продолжить</Oobe10Button>
          </div>
        </div>
      )}

      {/* ============ ПРОВЕРКА ============ */}
      {step === "checking" && (
        <div className="oob10-shell">
          <div className="oob10-card">
            <div className="oob10-checks">
              {CHECKS.map((label, i) => {
                const done = i < checkPhase;
                const current = i === checkPhase;
                return (
                  <div
                    key={label}
                    className={cn("oob10-check", !done && !current && "is-pending")}
                  >
                    <span
                      className={cn(
                        "oob10-check-dot",
                        done && "is-done",
                        current && "is-current"
                      )}
                    >
                      {done ? (
                        <CheckCheck className="h-3.5 w-3.5" strokeWidth={3} />
                      ) : current ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.8} />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                    </span>
                    <span className="oob10-check-label">{label}</span>
                  </div>
                );
              })}
            </div>
            {!checksDone && (
              <div className="oob10-progress" aria-hidden>
                <span />
              </div>
            )}
          </div>
          <p className="oob10-copy">
            Проверяем аккаунт, WinPro и безопасность. Это займёт пару секунд.
          </p>
        </div>
      )}

      {/* ============ ФИНАЛ ============ */}
      {step === "success" && (
        <div className="oob10-shell">
          <Oobe10Hero install />
          <p className="oob10-copy">
            Всё готово! <b>WinChat 10</b> уже открывается, а тема WinChat Glass
            включена по умолчанию.
          </p>
          <div className="oob10-result">
            <span className="oob10-result-icon">
              <ShieldCheck className="h-6 w-6" strokeWidth={2.4} />
            </span>
            <p className="oob10-result-text">Аккаунт защищён и настроен</p>
          </div>
          <Oobe10Button onClick={onFinish}>Продолжить</Oobe10Button>
        </div>
      )}
    </div>
  );
}

/* ---------- Стеклянное поле ввода ---------- */
function Oobe10Field({
  label,
  value,
  onChange,
  placeholder,
  icon,
  trailing,
  type = "text",
  maxLength,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  icon: ReactNode;
  trailing?: ReactNode;
  type?: string;
  maxLength?: number;
  autoFocus?: boolean;
}) {
  return (
    <label className="oob10-field">
      <span className="oob10-field-label">{label}</span>
      <span className="oob10-input-wrap">
        {icon}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          type={type}
          maxLength={maxLength}
          autoFocus={autoFocus}
          autoComplete={type === "password" ? "current-password" : "off"}
          className="oob10-input"
        />
        {trailing}
      </span>
    </label>
  );
}
