import { useState, type FormEvent, useCallback } from "react";
import { ArrowRight, AtSign, Eye, EyeOff, KeyRound, Lock, MessageCircle, Mic, Moon, PhoneCall, ShieldCheck, Sparkles, Sun, User, Users } from "lucide-react";
import { navigate } from "@/lib/router";
import { resolveMode, setTheme, useTheme } from "@/lib/theme";
import type { MeDTO } from "@/lib/types";
import { APP_VERSION } from "@/lib/version";
import { cn } from "@/lib/utils";
import Backdrop from "./Backdrop";
import { Logo } from "./Icons";
import { Spinner } from "./ui";
import { loginAccount, registerAccount, loginByWinpass, fetchProfile, type AccountInfo, type ProfileRow } from "@/lib/auth-client";

type Method = "password" | "winpass";

export default function Auth({ mode, onAuth }: { mode: "login" | "registration"; onAuth: (user: MeDTO, supabaseToken: string | null) => void }) {
  const theme = useTheme();
  const isLogin = mode === "login";
  const [method, setMethod] = useState<Method>("password");
  const [username, setUsername] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [winpass, setWinpass] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const dark = resolveMode(theme) === "dark";

  const toMeDTO = useCallback((a: AccountInfo, prof: ProfileRow | null): MeDTO => ({
    id: a.id,
    username: prof?.username ?? a.username,
    nickname: prof?.nickname ?? a.nickname,
    bio: prof?.bio ?? null,
    avatarUrl: prof?.avatar_url ?? null,
    verified: prof?.verified ?? false,
    isSystem: (prof?.username ?? a.username).toLowerCase() === "winchat" || (prof?.username ?? a.username).toLowerCase() === "admin",
    online: false,
    lastSeenAt: prof?.created_at ?? new Date().toISOString(),
    oobeVersion: prof?.oobe_version ?? null,
    settings: (prof?.settings as MeDTO["settings"]) ?? {},
    createdAt: prof?.created_at ?? new Date().toISOString(),
  }), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      let account: AccountInfo | null = null;
      let accessToken: string | null = null;

      if (!isLogin && method === "password") {
        const r = await registerAccount({ username, nickname, password });
        if (r.error) throw new Error(r.error);
        account = r.account!;
        accessToken = account.accessToken;
      } else if (isLogin && method === "winpass") {
        const r = await loginByWinpass(winpass);
        if (r.error) throw new Error(r.error);
        account = r.account!;
        accessToken = account.accessToken;
      } else {
        const r = await loginAccount(username, password);
        if (r.error) throw new Error(r.error);
        account = r.account!;
        accessToken = account.accessToken;
      }

      if (!account || !accessToken) throw new Error("Не удалось войти");

      let prof: ProfileRow | null = null;
      try { prof = await fetchProfile(account.id, accessToken); } catch { /* профиль ещё не создан триггером */ }

      const user = toMeDTO(account, prof);
      onAuth(user, accessToken);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="wc-auth">
      <Backdrop strong />

      <header className="wc-auth-top">
        <div className="brand">
          <Logo size={34} />
          <b>WinChat</b>
        </div>
        <button
          className="wc-btn icon ghost"
          onClick={() => setTheme({ appearance: dark ? "light" : "dark" })}
          aria-label="Сменить тему"
          title={dark ? "Светлая тема" : "Тёмная тема"}
        >
          {dark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      <main className="wc-auth-grid">
        <section className="wc-auth-hero">
          <span className="wc-pill">
            <Sparkles size={14} /> WinChat {APP_VERSION} · Aurora
          </span>
          <h1>
            Общение,
            <br />
            которое <em>светится</em>
          </h1>
          <p>Жидкое стекло, живые темы, звонки и голосовые — новый мессенджер, в котором приятно проводить время.</p>
          <ul className="wc-auth-feats">
            <li>
              <i>
                <MessageCircle size={18} />
              </i>
              Личные чаты, группы и каналы
            </li>
            <li>
              <i>
                <PhoneCall size={18} />
              </i>
              HD-звонки и видеосвязь по WebRTC
            </li>
            <li>
              <i>
                <Mic size={18} />
              </i>
              Голосовые сообщения с живой волной
            </li>
            <li>
              <i>
                <ShieldCheck size={18} />
              </i>
              WinPass — доступ без почты и телефона
            </li>
          </ul>

          <div className="wc-float-stack" aria-hidden>
            <div className="wc-float-bubble a wc-glass">
              <Users size={16} /> Команда · 12 онлайн
            </div>
            <div className="wc-float-bubble b out">Сегодня созвон в 18:00?</div>
            <div className="wc-float-bubble c wc-glass">Да, подключаюсь</div>
          </div>
        </section>

        <section className="wc-auth-card wc-glass">
          <div className="wc-auth-tabs">
            <button className={cn(isLogin && "on")} onClick={() => navigate("/login")} type="button">
              Вход
            </button>
            <button className={cn(!isLogin && "on")} onClick={() => navigate("/registration")} type="button">
              Регистрация
            </button>
            <span style={{ transform: `translateX(${isLogin ? 0 : 100}%)` }} />
          </div>

          <h2>{isLogin ? "С возвращением" : "Создайте аккаунт"}</h2>
          <p className="sub">
            {isLogin
              ? method === "winpass"
                ? "Введите ключ WinPass, чтобы войти без пароля"
                : "Войдите, чтобы продолжить общение"
              : "Это займёт меньше минуты — без почты и телефона"}
          </p>

          <form onSubmit={submit} className="wc-auth-form">
            {isLogin && method === "winpass" ? (
              <div className="wc-field">
                <label className="wc-label">WinPass</label>
                <KeyRound size={18} className="lead" />
                <input
                  className="wc-input has-lead mono"
                  placeholder="WC-XXXX-XXXX-XXXX-XXXX"
                  value={winpass}
                  onChange={(e) => setWinpass(e.target.value)}
                  autoComplete="off"
                  autoFocus
                  spellCheck={false}
                />
              </div>
            ) : (
              <>
                <div className="wc-field">
                  <label className="wc-label">Имя пользователя</label>
                  <AtSign size={18} className="lead" />
                  <input
                    className="wc-input has-lead"
                    placeholder="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoFocus
                    spellCheck={false}
                  />
                </div>
                {!isLogin && (
                  <div className="wc-field">
                    <label className="wc-label">Как вас зовут</label>
                    <User size={18} className="lead" />
                    <input
                      className="wc-input has-lead"
                      placeholder="Имя и фамилия"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      autoComplete="name"
                      maxLength={40}
                    />
                  </div>
                )}
                <div className="wc-field">
                  <label className="wc-label">Пароль</label>
                  <Lock size={18} className="lead" />
                  <input
                    className="wc-input has-lead has-trail"
                    type={show ? "text" : "password"}
                    placeholder={isLogin ? "Ваш пароль" : "Не короче 6 символов"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isLogin ? "current-password" : "new-password"}
                  />
                  <button type="button" className="trail" onClick={() => setShow((s) => !s)} aria-label="Показать пароль" tabIndex={-1}>
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </>
            )}

            {error && <div className="wc-auth-error">{error}</div>}

            <button className="wc-btn primary lg wc-auth-submit" disabled={busy} type="submit">
              {busy ? <Spinner /> : null}
              {isLogin ? "Войти" : "Создать аккаунт"}
              {!busy && <ArrowRight size={18} />}
            </button>
          </form>

          {isLogin && (
            <button
              className="wc-link"
              type="button"
              onClick={() => {
                setMethod((m) => (m === "password" ? "winpass" : "password"));
                setError("");
              }}
            >
              <KeyRound size={15} />
              {method === "password" ? "Войти по WinPass" : "Войти по паролю"}
            </button>
          )}
        </section>
      </main>
    </div>
  );
}
