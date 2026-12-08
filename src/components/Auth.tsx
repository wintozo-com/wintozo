import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  AtSign,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Loader2,
  LogIn,
  ShieldCheck,
  TriangleAlert,
  User,
  UserPlus,
} from "lucide-react";
import { emailFor, loginByWinpass, supabase } from "../lib/supabase";
import { saveDeviceAccountCreds } from "../lib/accounts";
import { rememberLegacyPassword } from "./LegacyScreen";
import { normalizeWinpass, validateNickname, validatePassword, validateUsername } from "../lib/utils";
void normalizeWinpass; // канонизация в supabase.loginByWinpass
import { cn } from "../utils/cn";
import "./auth-glass.css";

const inputCls = "wc-auth-input";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="wc-auth-fieldblock">
      <span className="wc-auth-label">{label}</span>
      {children}
      {hint && <p className="wc-auth-hint">{hint}</p>}
    </label>
  );
}

const MODE_TABS = [
  { id: "login", label: "Вход", icon: LogIn },
  { id: "register", label: "Регистрация", icon: UserPlus },
  { id: "winpass", label: "WinPass", icon: KeyRound },
] as const;

/** Достаёт читаемый текст из любой ошибки (никогда не вернёт "{}"). */
function rawMessage(err: unknown): string {
  if (!err) return "";
  if (typeof err === "string") return err === "{}" ? "" : err;
  const e = err as Record<string, unknown>;
  for (const key of ["message", "msg", "error_description", "error"]) {
    const v = e[key];
    if (typeof v === "string" && v.trim() && v !== "{}") return v;
  }
  try {
    const s = JSON.stringify(err);
    return s === "{}" ? "" : s;
  } catch {
    return "";
  }
}

/** Переводит ошибки Supabase Auth на русский и подсказывает действие. */
export function mapAuthError(err: unknown): string {
  console.error("[WinChat] ошибка авторизации:", err);
  const raw = rawMessage(err);
  const e = err as Record<string, unknown> | null;
  const code = String(e?.error_code ?? e?.code ?? "");
  const t = `${code} ${raw}`.toLowerCase();

  if (t.includes("failed to fetch") || t.includes("network") || t.includes("load failed"))
    return "Нет соединения с сервером. Проверьте интернет и что проект Supabase не на паузе.";
  if (t.includes("rate limit") || t.includes("over_request_rate_limit") || t.includes("too many"))
    return "Слишком много попыток. Подождите пару минут и повторите.";
  if (t.includes("signup_disabled") || t.includes("email_provider_disabled") || t.includes("signups not allowed"))
    return "Регистрация отключена на сервере. В Supabase включите провайдер Email: Authentication → Sign In / Providers.";
  if (t.includes("database error") || t.includes("unexpected_failure") || t.includes("error saving"))
    return "Сервер не смог создать профиль. Выполните целиком SQL из файла winchat_setup.sql — особенно шаг 5 (триггер handle_new_user).";
  if (t.includes("already registered") || t.includes("already exists") || t.includes("user_already_exists"))
    return "Такой аккаунт уже существует — войдите.";
  if (t.includes("invalid login credentials"))
    return "Неверный username или пароль. Если раньше вы входили по WinPass — пароль был сброшен: войдите по WinPass, затем задайте новый пароль в Настройки → Безопасность.";
  if (t.includes("email_address_invalid") || (t.includes("invalid") && t.includes("email")))
    return "Supabase отклонил служебную почту аккаунта. Проверьте настройки Email-провайдера в разделе Authentication.";
  if (t.includes("weak_password") || (t.includes("password") && (t.includes("least") || t.includes("short") || t.includes("weak"))))
    return "Пароль слишком простой — минимум 6 символов с английскими буквами.";
  if (raw) return raw;
  return "Сервер вернул пустой ответ об ошибке. Проверьте: 1) SQL из winchat_setup.sql выполнен целиком; 2) включён провайдер Email; 3) отключено «Confirm email». Подробности — в консоли браузера.";
}

export default function Auth({ initialMode }: { initialMode?: "login" | "register" } = {}) {
  const [mode, setMode] = useState<"login" | "register" | "winpass">(initialMode ?? "login");
  const [nickname, setNickname] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [serverOk, setServerOk] = useState<"checking" | "ok" | "fail">("checking");
  /* WinPass */
  const [wpInput, setWpInput] = useState("");
  const [issuedWinpass, setIssuedWinpass] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  /* Проверка: выполнен ли SQL на сервере (таблица profiles существует) */
  useEffect(() => {
    let alive = true;
    supabase
      .from("profiles")
      .select("id", { head: true, count: "exact" })
      .then(({ error: pingErr }) => {
        if (alive) setServerOk(pingErr ? "fail" : "ok");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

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
            data: { username: username.trim().toLowerCase(), nickname: nickname.trim() },
          },
        });
        if (upErr) return setError(mapAuthError(upErr));

        /* Пароль нужен для моста «Память о Wintozo» — запоминаем его */
        void rememberLegacyPassword(password);

        /* При включённом «Confirm email» gotrue не выдаёт сессию */
        if (data.user && !data.session) {
          if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
            return setError("Такой аккаунт уже существует — войдите");
          }
          const { error: siErr } = await supabase.auth.signInWithPassword({
            email: emailFor(username),
            password,
          });
          if (siErr) {
            return /email not confirmed/i.test(rawMessage(siErr))
              ? setNotice(
                  "Аккаунт создан. Осталось отключить «Confirm email»: Supabase → Authentication → Sign In / Providers → Email → Save. После этого входите."
                )
              : setError(mapAuthError(siErr));
          }
        }
        /* Запоминаем пароль нового аккаунта в списке устройств. */
        saveDeviceAccountCreds(username.trim().toLowerCase(), password, null);

        /* Забрать WinPass, который выдал триггер на сервере */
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
          if (code) setIssuedWinpass(code);
        }
      } else {
        const { error: inErr } = await supabase.auth.signInWithPassword({
          email: emailFor(username),
          password,
        });
        if (inErr) return setError(mapAuthError(inErr));
        /* Запоминаем пароль в списке аккаунтов этого устройства (для смены аккаунта). */
        saveDeviceAccountCreds(username.trim().toLowerCase(), password, null);
      }
    } catch (errCaught) {
      setError(mapAuthError(errCaught));
    } finally {
      setLoading(false);
    }
  }

  async function submitWinpass(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const code = normalizeWinpass(wpInput);
    if (!code) return setError("Неверный формат WinPass. Пример: 33b42-a1b2c3d4e5f6");

    setLoading(true);
    try {
      // Вход по WinPass без пароля — сервер сам сбрасывает пароль и выдаёт сессию
      const wpUser = await loginByWinpass(code);
      // Запоминаем WinPass в списке аккаунтов этого устройства (для смены аккаунта).
      saveDeviceAccountCreds(wpUser, null, code);
    } catch (errCaught) {
      setError(mapAuthError(errCaught));
    } finally {
      setLoading(false);
    }
  }

  /* ---------- Экран-подарок: выданный WinPass ---------- */
  if (issuedWinpass) {
    return (
      <div className="wc-auth">
        <div className="wc-auth-issued">
          <div className="wc-auth-issuedicon">
            <ShieldCheck className="h-7 w-7" strokeWidth={1.9} />
          </div>
          <h2>Аккаунт создан</h2>
          <p>
            Сохраните <b>WinPass</b> — это ваш код восстановления. Он навсегда привязан к аккаунту и
            поможет войти, если вы забудете пароль.
          </p>

          <div className="wc-auth-passbox">
            <span>Ваш WinPass</span>
            <strong>{issuedWinpass}</strong>
          </div>

          <button
            onClick={() => {
              navigator.clipboard?.writeText(issuedWinpass).catch(() => undefined);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className={cn("wc-auth-issuedbtn is-primary", copied && "is-copied")}
          >
            {copied ? "Скопировано ✓" : "Скопировать код"}
          </button>

          <button onClick={() => setIssuedWinpass(null)} className="wc-auth-issuedbtn is-ghost">
            Войти в мессенджер
          </button>
          <p className="wc-auth-issuednote">
            После закрытия окна код можно посмотреть в Настройках профиля.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="wc-auth">
      <div className="wc-auth-card">
        <div className="wc-auth-brand">
          <span className="wc-auth-logo">
            <img src="/logo.jpg" alt="WinChat" />
          </span>
          <span className="wc-auth-brandname">WinChat</span>
        </div>

        <div className="wc-auth-cardhead">
          <h2>
            {mode === "login" ? "Вход" : mode === "register" ? "Регистрация" : "WinPass"}
          </h2>
          <p>
            {mode === "login"
              ? "Введите username и пароль"
              : mode === "register"
                ? "Придумайте никнейм, username и пароль"
                : "Введите код восстановления"}
          </p>
        </div>

        <div className="wc-auth-switch" role="tablist" aria-label="Способ входа">
          {MODE_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => {
                setMode(id);
                setError(null);
                setNotice(null);
              }}
              className={cn(mode === id && "is-active")}
            >
              <Icon strokeWidth={2.1} />
              {label}
            </button>
          ))}
        </div>

        {serverOk === "fail" && (
          <div className="wc-auth-alert is-warn is-server" style={{ marginTop: 14 }}>
            <TriangleAlert />
            <span>
              Сервер не настроен: таблица <b>profiles</b> не найдена. Выполните целиком{" "}
              <b>winchat_setup.sql</b> в SQL Editor проекта Supabase — иначе регистрация не
              заработает.
            </span>
          </div>
        )}

        <form onSubmit={mode === "winpass" ? submitWinpass : submit} className="wc-auth-form">
          {mode === "register" && (
            <Field label="Никнейм">
              <div className="wc-auth-field">
                <User className="wc-auth-fieldicon" />
                <input
                  className={inputCls}
                  placeholder="Как вас видят люди"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  autoComplete="nickname"
                />
              </div>
            </Field>
          )}

          {mode === "winpass" && (
            <Field
              label="WinPass"
              hint="После входа по WinPass прежний пароль сбрасывается — новый задайте в Настройки → Безопасность."
            >
              <div className="wc-auth-field">
                <KeyRound className="wc-auth-fieldicon" />
                <input
                  className={cn(inputCls, "is-mono")}
                  placeholder="33b42-a1b2c3d4e5f6"
                  value={wpInput}
                  onChange={(e) => setWpInput(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </Field>
          )}

          {(mode === "login" || mode === "register") && (
            <Field
              label="Username"
              hint={
                mode === "register" ? "Английские строчные буквы, цифры, «_» и «.»" : undefined
              }
            >
              <div className="wc-auth-field">
                <AtSign className="wc-auth-fieldicon" />
                <input
                  className={cn(inputCls, "is-mono")}
                  placeholder="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                  autoComplete="username"
                />
              </div>
            </Field>
          )}

          {(mode === "login" || mode === "register") && (
            <Field label="Пароль">
              <div className="wc-auth-field">
                <Lock className="wc-auth-fieldicon" />
                <input
                  className={cn(inputCls, "has-action")}
                  type={showPw ? "text" : "password"}
                  placeholder="Минимум 6 символов"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="wc-auth-eye"
                  aria-label={showPw ? "Скрыть пароль" : "Показать пароль"}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
          )}

          {error && (
            <div className="wc-auth-alert is-error">
              <CircleAlert />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="wc-auth-alert is-notice">
              <ShieldCheck />
              <span>{notice}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="wc-auth-submit">
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                {mode === "login" ? "Войти" : mode === "register" ? "Создать аккаунт" : "Войти"}
                <ArrowRight />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
