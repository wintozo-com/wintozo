import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  KeyRound,
  Layers,
  Mic,
  Moon,
  Palette,
  PhoneCall,
  Smile,
  Sparkles,
  Sun,
  SunMoon,
  Users,
  type LucideIcon,
} from "lucide-react";
import { SEEDS, resolveMode, setTheme, useTheme, type Backdrop as BackdropKind } from "@/lib/theme";
import { APP_VERSION } from "@/lib/version";
import { cn } from "@/lib/utils";
import Backdrop from "../Backdrop";
import { Logo } from "../Icons";
import { Segmented, Spinner } from "../ui";

/* ---------- Данные ---------- */
export type Feature = { icon: LucideIcon; title: string; text: string; tag?: string };

export const FEATURES: Feature[] = [
  { icon: Layers, title: "Жидкое стекло", text: "Прозрачные панели с размытием, бликами и живым пульсирующим фоном.", tag: "Новое" },
  { icon: PhoneCall, title: "Звонки и видео", text: "Аудио- и видеосвязь по WebRTC прямо из личного чата.", tag: "Новое" },
  { icon: Mic, title: "Голосовые сообщения", text: "Запись с живой волной, предпросмотр и плеер с перемоткой.", tag: "Улучшено" },
  { icon: Users, title: "Группы и каналы", text: "Роли участников, инвайт-ссылки и публичный поиск каналов." },
  { icon: Smile, title: "Стикеры и реакции", text: "Фирменные SVG-стикеры и реакции — без эмодзи, в одном стиле." },
  { icon: Bookmark, title: "Избранное", text: "Личные заметки, пересылка и ответы в один тап." },
  { icon: Palette, title: "14 палитр", text: "Тёмная, светлая и системная темы с акцентом на любой вкус.", tag: "Улучшено" },
  { icon: KeyRound, title: "WinPass", text: "Ключ восстановления вместо почты и номера телефона." },
];

/* ---------- Оболочка ---------- */
export function OobeShell({
  kind,
  step,
  total,
  dir,
  children,
  bare,
  onBack,
  onNext,
  nextLabel = "Далее",
  nextDisabled,
  nextBusy,
  hideNav,
  onSkip,
}: {
  kind: "install" | "update";
  step: number;
  total: number;
  dir: 1 | -1;
  children: ReactNode;
  bare?: boolean;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextBusy?: boolean;
  hideNav?: boolean;
  onSkip?: () => void;
}) {
  const theme = useTheme();
  const dark = resolveMode(theme) === "dark";
  return (
    <div className="oobe" data-kind={kind}>
      <Backdrop strong />

      <header className="oobe-head">
        <div className="brand">
          <Logo size={30} />
          <b>WinChat</b>
        </div>
        <div className="oobe-head-right">
          <span className="wc-pill">
            <Sparkles size={14} />
            {kind === "install" ? "Первая настройка" : "Обновление"} · {APP_VERSION}
          </span>
          <button className="wc-btn icon ghost sm" onClick={() => setTheme({ appearance: dark ? "light" : "dark" })} aria-label="Сменить тему">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <main className="oobe-stage">
        <div className={cn("oobe-card", !bare && "wc-glass", bare && "bare")}>
          <div key={step} className="oobe-step" data-dir={dir}>
            {children}
          </div>
        </div>
      </main>

      <footer className="oobe-foot">
        <Stepper step={step} total={total} />
        {!hideNav && (
          <div className={cn("oobe-nav", !onBack && "solo")}>
            {onBack ? (
              <button className="wc-btn ghost" onClick={onBack}>
                <ArrowLeft size={18} /> Назад
              </button>
            ) : (
              <span />
            )}
            <div className="oobe-nav-right">
              {onSkip && (
                <button className="wc-btn ghost" onClick={onSkip}>
                  Пропустить
                </button>
              )}
              <button className="wc-btn primary lg" onClick={onNext} disabled={nextDisabled || nextBusy}>
                {nextBusy && <Spinner />}
                {nextLabel}
                {!nextBusy && <ArrowRight size={18} />}
              </button>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}

export function Stepper({ step, total }: { step: number; total: number }) {
  return (
    <div className="oobe-stepper" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1}>
      {Array.from({ length: total }).map((_, i) => (
        <i key={i} className={cn(i === step && "on", i < step && "done")} />
      ))}
    </div>
  );
}

/* ---------- Мини-превью интерфейса ---------- */
export function MiniApp({ mode }: { mode: "dark" | "light" | "split" }) {
  const body = (m: "dark" | "light") => (
    <div className={`mini mini-${m}`}>
      <i className="m-orb a" />
      <i className="m-orb b" />
      <div className="m-side">
        <span className="m-ava" />
        <b />
        <b />
        <b className="act" />
        <b />
      </div>
      <div className="m-chat">
        <div className="m-top" />
        <span className="in" />
        <span className="out" />
        <span className="in s" />
        <span className="out s" />
        <div className="m-bar" />
      </div>
    </div>
  );
  if (mode !== "split") return body(mode);
  return (
    <div className="mini-split">
      {body("dark")}
      <div className="cut">{body("light")}</div>
    </div>
  );
}

/* ---------- Выбор оформления ---------- */
const BACKDROPS: { value: BackdropKind; label: string }[] = [
  { value: "orbs", label: "Орбы" },
  { value: "aurora", label: "Аврора" },
  { value: "grid", label: "Сетка" },
  { value: "plain", label: "Без фона" },
];

export function AppearancePicker() {
  const t = useTheme();
  const modes = [
    { v: "dark" as const, label: "Тёмная", icon: <Moon size={16} />, mini: "dark" as const },
    { v: "light" as const, label: "Светлая", icon: <Sun size={16} />, mini: "light" as const },
    { v: "system" as const, label: "Как в системе", icon: <SunMoon size={16} />, mini: "split" as const },
  ];
  return (
    <div className="oobe-appearance">
      <div className="oobe-themecards">
        {modes.map((m) => (
          <button key={m.v} className={cn("oobe-themecard", t.appearance === m.v && "on")} onClick={() => setTheme({ appearance: m.v })}>
            <MiniApp mode={m.mini} />
            <span className="lbl">
              {m.icon}
              {m.label}
            </span>
            <span className="tick">
              <Check size={14} strokeWidth={3} />
            </span>
          </button>
        ))}
      </div>

      <div className="oobe-block">
        <h4>Акцентный цвет</h4>
        <div className="oobe-swatches">
          {SEEDS.map((s) => (
            <button
              key={s.id}
              title={s.name}
              aria-label={s.name}
              className={cn(t.seed === s.id && "on")}
              style={{ ["--c" as string]: s.color }}
              onClick={() => setTheme({ seed: s.id })}
            >
              {t.seed === s.id && <Check size={16} strokeWidth={3} />}
            </button>
          ))}
        </div>
      </div>

      <div className="oobe-block">
        <h4>Живой фон</h4>
        <Segmented value={t.backdrop} onChange={(v) => setTheme({ backdrop: v })} options={BACKDROPS} />
      </div>
    </div>
  );
}

/* ---------- Карточка функции ---------- */
export function FeatureCard({ f, i }: { f: Feature; i: number }) {
  const { icon: Icon } = f;
  return (
    <div className="oobe-feature" style={{ animationDelay: `${0.08 + i * 0.07}s` }}>
      <span className="ico">
        <Icon size={22} />
      </span>
      <div>
        <h5>
          {f.title}
          {f.tag && <em>{f.tag}</em>}
        </h5>
        <p>{f.text}</p>
      </div>
    </div>
  );
}

/* ---------- Эффект «готово» ---------- */
export function DoneBurst() {
  return (
    <div className="oobe-burst" aria-hidden>
      {Array.from({ length: 14 }).map((_, i) => (
        <i key={i} style={{ ["--a" as string]: `${(360 / 14) * i}deg`, animationDelay: `${0.25 + (i % 4) * 0.04}s` }} />
      ))}
      <span className="r1" />
      <span className="r2" />
      <div className="chk">
        <Check size={54} strokeWidth={3.2} />
      </div>
    </div>
  );
}

export function HeroLogo({ size = 124 }: { size?: number }) {
  return (
    <div className="oobe-herologo" style={{ width: size, height: size }}>
      <span className="ring r1" />
      <span className="ring r2" />
      <span className="ring r3" />
      <span className="core" />
      <Logo size={size} glow />
    </div>
  );
}
