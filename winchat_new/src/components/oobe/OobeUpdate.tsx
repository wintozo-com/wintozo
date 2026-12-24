import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Droplets, Layers, Shapes, Sparkles, Zap } from "lucide-react";
import { SEEDS, resolveMode, useTheme } from "@/lib/theme";
import type { MeDTO } from "@/lib/types";
import { APP_CODENAME, APP_VERSION, CHANGELOG, PREVIOUS_VERSION } from "@/lib/version";
import { cn } from "@/lib/utils";
import { AppearancePicker, DoneBurst, FEATURES, FeatureCard, HeroLogo, OobeShell } from "./OobeShared";

const TOTAL = 6;

const STAGES = [
  "Загружаем компоненты",
  "Применяем новый интерфейс",
  "Оптимизируем локальные данные",
  "Подготавливаем звуки и темы",
  "Почти готово",
];

export default function OobeUpdate({
  onDone,
}: {
  me: MeDTO;
  onMe: (m: MeDTO) => void;
  onDone: (version: string) => void | Promise<void>;
}) {
  const theme = useTheme();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [progress, setProgress] = useState(0);
  const [finishing, setFinishing] = useState(false);

  const go = useCallback((n: number) => {
    setStep((cur) => {
      setDir(n >= cur ? 1 : -1);
      return n;
    });
  }, []);

  /* имитация установки: плавный прогресс с остановками */
  useEffect(() => {
    if (step !== 0) return;
    let p = 0;
    const t = setInterval(() => {
      p = Math.min(100, p + (p < 70 ? 2.2 : p < 92 ? 1.1 : 1.8));
      setProgress(p);
      if (p >= 100) clearInterval(t);
    }, 55);
    return () => clearInterval(t);
  }, [step]);

  const common = { kind: "update" as const, step, total: TOTAL, dir };
  const stage = STAGES[Math.min(STAGES.length - 1, Math.floor((progress / 100) * STAGES.length))];
  const installed = progress >= 100;

  /* 0 · Установка обновления */
  if (step === 0) {
    const R = 74;
    const C = 2 * Math.PI * R;
    return (
      <OobeShell {...common} bare onNext={() => go(1)} nextLabel="Посмотреть, что нового" nextDisabled={!installed} hideNav={!installed}>
        <div className="oobe-hero">
          <div className={cn("oobe-progress", installed && "done")}>
            <svg viewBox="0 0 180 180" width="210" height="210">
              <defs>
                <linearGradient id="upg" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" style={{ stopColor: "var(--accent-2)" }} />
                  <stop offset="1" style={{ stopColor: "var(--accent-3)" }} />
                </linearGradient>
              </defs>
              <circle cx="90" cy="90" r={R} className="track" />
              <circle
                cx="90"
                cy="90"
                r={R}
                className="bar"
                stroke="url(#upg)"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - progress / 100)}
                transform="rotate(-90 90 90)"
              />
            </svg>
            <div className="in">{installed ? <Check size={64} strokeWidth={2.6} /> : <b>{Math.floor(progress)}%</b>}</div>
            <span className="pulse" />
          </div>
          <h1 className="oobe-title small">{installed ? "Обновление установлено" : "Устанавливаем обновление"}</h1>
          <p className="oobe-lead">{installed ? `WinChat ${APP_VERSION} «${APP_CODENAME}» готов к работе.` : stage + "…"}</p>
          <div className="oobe-vers">
            <span>{PREVIOUS_VERSION}</span>
            <i>
              <ArrowRight size={16} />
            </i>
            <b>{APP_VERSION}</b>
          </div>
        </div>
      </OobeShell>
    );
  }

  /* 1 · Новый интерфейс */
  if (step === 1) {
    return (
      <OobeShell {...common} onBack={() => go(0)} onNext={() => go(2)}>
        <div className="oobe-showcase">
          <div className="oobe-showcase-text">
            <span className="wc-pill">
              <Sparkles size={14} /> Новый интерфейс
            </span>
            <h2 className="oobe-h2 big">
              Aurora:
              <br />
              стекло, свет и <span className="grad">движение</span>
            </h2>
            <ul className="oobe-points">
              <li>
                <i>
                  <Layers size={18} />
                </i>
                <div>
                  <b>Жидкое стекло</b>
                  <span>Панели с размытием фона, бликами и тонкой кромкой света.</span>
                </div>
              </li>
              <li>
                <i>
                  <Droplets size={18} />
                </i>
                <div>
                  <b>Пульсирующий фон</b>
                  <span>Живые орбы, аврора или сетка — фон реагирует на выбранный акцент.</span>
                </div>
              </li>
              <li>
                <i>
                  <Shapes size={18} />
                </i>
                <div>
                  <b>Формы под вас</b>
                  <span>Пилюли, мягкие или строгие углы — всё меняется в один клик.</span>
                </div>
              </li>
            </ul>
          </div>
          <Tilt />
        </div>
      </OobeShell>
    );
  }

  /* 2 · Родные функции */
  if (step === 2) {
    return (
      <OobeShell {...common} onBack={() => go(1)} onNext={() => go(3)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Родные функции</h2>
          <p className="oobe-sub">Всё встроено в WinChat — никаких дополнительных приложений.</p>
        </div>
        <div className="oobe-features">
          {FEATURES.map((f, i) => (
            <FeatureCard key={f.title} f={f} i={i} />
          ))}
        </div>
      </OobeShell>
    );
  }

  /* 3 · Что нового */
  if (step === 3) {
    const cur = CHANGELOG[0];
    const prev = CHANGELOG[1];
    return (
      <OobeShell {...common} onBack={() => go(2)} onNext={() => go(4)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Что нового в {cur.version}</h2>
          <p className="oobe-sub">{cur.title}</p>
        </div>
        <ul className="oobe-changes">
          {cur.items.map((it, i) => (
            <li key={it} style={{ animationDelay: `${0.05 + i * 0.07}s` }}>
              <i>
                <Zap size={15} />
              </i>
              <span>{it}</span>
            </li>
          ))}
        </ul>
        {prev && (
          <div className="oobe-prev">
            <b>Ранее в {prev.version}:</b> {prev.items.join(" · ")}
          </div>
        )}
      </OobeShell>
    );
  }

  /* 4 · Стиль */
  if (step === 4) {
    return (
      <OobeShell {...common} onBack={() => go(3)} onNext={() => go(5)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Подберите стиль</h2>
          <p className="oobe-sub">Тема и акцент применяются мгновенно и синхронизируются между устройствами.</p>
        </div>
        <AppearancePicker />
      </OobeShell>
    );
  }

  /* 5 · Готово */
  const seed = SEEDS.find((s) => s.id === theme.seed)?.name ?? "Glass";
  return (
    <OobeShell
      {...common}
      bare
      onBack={() => go(4)}
      onNext={async () => {
        setFinishing(true);
        await onDone(APP_VERSION);
      }}
      nextLabel="Открыть WinChat"
      nextBusy={finishing}
    >
      <div className="oobe-hero done">
        <DoneBurst />
        <h1 className="oobe-title">
          WinChat {APP_VERSION}
          <br />
          <span className="grad">к вашим услугам</span>
        </h1>
        <p className="oobe-lead">Ваши чаты, настройки и аккаунт сохранены. Новый интерфейс уже ждёт.</p>
        <div className="oobe-summary">
          <span className="wc-pill">{resolveMode(theme) === "dark" ? "Тёмная тема" : "Светлая тема"}</span>
          <span className="wc-pill">Акцент: {seed}</span>
        </div>
      </div>
    </OobeShell>
  );
}

/** Интерактивное превью интерфейса с параллаксом от курсора. */
function Tilt() {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      className="oobe-tilt"
      ref={ref}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty("--rx", `${(-y * 12).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${(x * 16).toFixed(2)}deg`);
      }}
      onPointerLeave={() => {
        ref.current?.style.setProperty("--rx", "0deg");
        ref.current?.style.setProperty("--ry", "0deg");
      }}
    >
      <div className="oobe-tilt-inner wc-glass">
        <div className="t-side">
          <div className="t-me">
            <i />
            <b />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={cn("t-row", i === 1 && "on")}>
              <i style={{ ["--h" as string]: i * 62 }} />
              <div>
                <b />
                <s />
              </div>
              {i === 0 && <em>3</em>}
            </div>
          ))}
        </div>
        <div className="t-chat">
          <div className="t-head">
            <i />
            <b />
          </div>
          <div className="t-msgs">
            <span className="in w1" />
            <span className="in w2" />
            <span className="out w3" />
            <span className="in w4" />
            <span className="out w5" />
            <span className="typing">
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="t-bar">
            <b />
            <u />
          </div>
        </div>
      </div>
      <span className="t-float f1 wc-glass" />
      <span className="t-float f2 wc-glass" />
    </div>
  );
}
