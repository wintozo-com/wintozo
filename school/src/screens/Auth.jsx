import { useState } from "react";
import { useApp } from "../context/AppContext";
import { LogoMark } from "../components/Art";
import Icon from "../components/Icons";

function Floaty({ className, name, size = 28, delay = "0s" }) {
  return (
    <span className={`anim-float pointer-events-none absolute text-a2/60 ${className}`} style={{ animationDelay: delay }}>
      <Icon name={name} size={size} stroke={1.6} />
    </span>
  );
}

export default function Auth() {
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isLogin = mode === "login";

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (name.trim().length < 2) return setError("Напиши своё имя (минимум 2 буквы)");
    if (pass.length < 4) return setError("Пароль должен быть не короче 4 символов");
    setBusy(true);
    try {
      if (isLogin) await signIn(name.trim(), pass);
      else await signUp(name.trim(), pass);
    } catch (err) {
      setError(err.message || "Что-то пошло не так");
      setBusy(false);
    }
  };

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center overflow-hidden px-5 py-10">
      <Floaty name="star" className="top-10 left-4" size={30} />
      <Floaty name="note" className="top-24 right-3" size={26} delay="1.2s" />
      <Floaty name="rocket" className="bottom-24 left-2" size={30} delay="0.6s" />
      <Floaty name="bulb" className="right-5 bottom-16" size={28} delay="1.8s" />

      <div className="anim-rise text-center">
        <div className="anim-float inline-block drop-shadow-xl">
          <LogoMark size={92} />
        </div>
        <h1 className="mt-4 font-display text-[2.4rem] leading-none font-extrabold tracking-tight">
          <span className="text-grad">Cordy</span>
        </h1>
        <p className="mt-2 font-bold text-soft">Школьный помощник 5 класса</p>
      </div>

      <form onSubmit={submit} className="card anim-rise mt-8 p-5" style={{ "--d": "100ms" }}>
        <div className="relative grid grid-cols-2 rounded-2xl bg-surface2 p-1">
          <span
            className="grad-accent absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl transition-transform duration-300 ease-[cubic-bezier(0.3,1.2,0.5,1)]"
            style={{ transform: `translateX(${isLogin ? 0 : 100}%)` }}
          />
          {[
            ["login", "Вход"],
            ["register", "Регистрация"],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              onClick={() => {
                setMode(id);
                setError("");
              }}
              className={`relative z-10 rounded-xl py-2.5 text-sm font-extrabold transition-colors ${mode === id ? "text-white" : "text-soft"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-3">
          <label className="relative block">
            <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint">
              <Icon name="user" size={20} />
            </span>
            <input
              className="field !pl-12"
              placeholder="Твоё имя"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="username"
              maxLength={24}
            />
          </label>
          <label className="relative block">
            <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint">
              <Icon name="lock" size={20} />
            </span>
            <input
              className="field !pr-12 !pl-12"
              placeholder="Пароль"
              type={show ? "text" : "password"}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoComplete={isLogin ? "current-password" : "new-password"}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Скрыть пароль" : "Показать пароль"}
              className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-faint hover:text-ink"
            >
              <Icon name={show ? "eyeOff" : "eye"} size={20} />
            </button>
          </label>
        </div>

        {error ? (
          <div className="anim-pop mt-3 flex items-start gap-2 rounded-2xl bg-danger/10 px-3.5 py-3 text-sm font-bold text-danger">
            <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <button type="submit" disabled={busy} className="btn-primary mt-5 w-full">
          {busy ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name={isLogin ? "logout" : "sparkles"} size={20} />}
          {isLogin ? "Войти" : "Создать аккаунт"}
        </button>

        <p className="mt-4 text-center text-xs font-bold text-faint">
          {isLogin
            ? "Впервые здесь? Нажми «Регистрация» - это быстро."
            : "Имя увидят одноклассники в чате и под домашкой."}
        </p>
      </form>

      <div className="anim-rise mt-6 flex justify-center gap-2" style={{ "--d": "200ms" }}>
        {[
          ["calendar", "Расписание"],
          ["homework", "Домашка"],
          ["chat", "Чат"],
        ].map(([ic, l]) => (
          <span key={l} className="inline-flex items-center gap-1.5 rounded-full bg-surface/70 px-3 py-1.5 text-xs font-extrabold text-soft backdrop-blur">
            <Icon name={ic} size={15} className="text-a1" /> {l}
          </span>
        ))}
      </div>
    </div>
  );
}
