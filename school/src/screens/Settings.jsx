import { useState } from "react";
import { useApp } from "../context/AppContext";
import Icon from "../components/Icons";
import Sheet from "../components/Sheet";
import SqlPanel from "../components/SqlPanel";
import { Avatar } from "../components/SubjectBadge";
import { toast } from "../components/Toast";
import { useConfirm } from "../components/Confirm";
import { SUPABASE_URL } from "../lib/supabase";
import { VISUAL_THEMES, GLASS_THEME_ID, YOU_THEME_ID, CLASSIC_THEME_ID, youThemePreview } from "../lib/themes";
import { YOU_SHAPES, getYouSeed } from "../lib/materialYou";

const ACCENTS = [
  ["violet", "Фиолет", "#7b5cff", "#c25cff"],
  ["ocean", "Океан", "#2f7bff", "#1fc8e8"],
  ["sunset", "Закат", "#ff6a2b", "#ff4d8d"],
  ["mint", "Мята", "#0f9f7d", "#22c6c0"],
  ["berry", "Ягода", "#d6247a", "#ff6f9e"],
];

function Card({ title, icon, children, delay = 0 }) {
  return (
    <section className="card anim-rise p-4" style={{ "--d": `${delay}ms` }}>
      <h3 className="mb-3 flex items-center gap-2 px-1 font-display text-sm font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-a1/12 text-a1">
          <Icon name={icon} size={18} />
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Segmented({ value, onChange, options }) {
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className="relative grid rounded-[18px] bg-surface2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <span
        className="grad-accent absolute top-1 bottom-1 left-1 rounded-[14px] transition-transform duration-300 ease-[cubic-bezier(0.3,1.2,0.5,1)]"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`relative z-10 flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[13px] font-extrabold transition-colors ${
            value === o.id ? "text-white" : "text-soft"
          }`}
        >
          {o.icon ? <Icon name={o.icon} size={17} /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ icon, title, subtitle, onClick, danger, tone }) {
  return (
    <button onClick={onClick} className="tap flex w-full items-center gap-3 rounded-2xl px-1 py-2.5 text-left hover:bg-surface2/60">
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
          danger ? "bg-danger/10 text-danger" : tone === "grad" ? "grad-accent text-white" : "bg-surface2 text-a1"
        }`}
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-extrabold ${danger ? "text-danger" : "text-ink"}`}>{title}</span>
        {subtitle ? <span className="block text-xs font-bold text-soft">{subtitle}</span> : null}
      </span>
      <Icon name="chevR" size={18} className="text-faint" />
    </button>
  );
}

function visualOfTheme(id) {
  return id === GLASS_THEME_ID ? "glass" : id === YOU_THEME_ID ? "you" : "classic";
}

/* Карточка темы — как палитры в WinChat (wc-set-theme): фон, пузыри, градиент-полоса */
function ThemeCard({ theme, on, onClick }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className="tap relative overflow-hidden text-left"
      style={{
        background: theme.chatBg,
        borderRadius: "var(--you-r, 20px)",
        boxShadow: on
          ? "0 0 0 2px var(--surface), 0 0 0 4px var(--a1), 0 14px 28px -16px var(--a1)"
          : "0 10px 22px -16px rgba(20,16,60,0.35), inset 0 0 0 1px var(--line)",
        minHeight: 104,
      }}
    >
      {on ? (
        <span className="absolute top-1.5 right-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full text-white" style={{ background: theme.accent }}>
          <Icon name="check" size={12} stroke={3} />
        </span>
      ) : null}
      <span className="pointer-events-none absolute inset-0 flex flex-col gap-1.5 p-2.5 pt-3">
        <span className="ml-auto block h-3.5 w-10 rounded-full" style={{ background: theme.ownerMsg }} />
        <span className="block h-3.5 w-14 rounded-full" style={{ background: theme.otherMsg, boxShadow: `inset 0 0 0 1px ${theme.otherMsgBorder}` }} />
        <span className="ml-auto block h-3.5 w-7 rounded-full" style={{ background: theme.ownerMsg }} />
      </span>
      <span className="absolute inset-x-0 bottom-0 block h-2" style={{ background: `linear-gradient(90deg, ${theme.gradientFrom}, ${theme.gradientTo})` }} />
      <span className="relative block px-2.5 pt-16 pb-3.5 text-[12px] leading-tight font-extrabold text-ink">{theme.name}</span>
    </button>
  );
}

/* Карточка формы You — превью силуэта как в WinChat */
function YouShapeCard({ shape, on, onClick }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className="tap flex flex-col items-center gap-2 p-2.5"
      style={{
        borderRadius: "var(--you-r-sm, 16px)",
        background: on ? "var(--surface-2)" : "transparent",
        boxShadow: on ? "inset 0 0 0 2px var(--a1)" : "inset 0 0 0 1px var(--line)",
      }}
    >
      <span
        className="h-8 w-full"
        style={{
          borderRadius: shape.r,
          clipPath: shape.clip !== "none" ? shape.clip : undefined,
          background: on
            ? "linear-gradient(135deg, var(--you-primary, var(--a1)), var(--you-secondary, var(--a2)))"
            : "var(--surface-2)",
          boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--line-strong) 60%, transparent)",
        }}
      />
      <span className="text-[11px] font-bold text-ink">{shape.name}</span>
    </button>
  );
}

function PasswordSheet({ onClose }) {
  const { changePassword } = useApp();
  const [oldP, setOldP] = useState("");
  const [newP, setNewP] = useState("");
  const [newP2, setNewP2] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (newP.length < 4) return toast.error("Новый пароль: минимум 4 символа");
    if (newP !== newP2) return toast.error("Новые пароли не совпадают");
    setBusy(true);
    try {
      await changePassword(oldP, newP);
      toast.ok("Пароль изменён");
      onClose();
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title="Смена пароля" subtitle="Придумай новый пароль для входа">
      <form onSubmit={submit} className="space-y-3 pt-1">
        <input className="field" type="password" placeholder="Старый пароль" value={oldP} onChange={(e) => setOldP(e.target.value)} autoComplete="current-password" />
        <input className="field" type="password" placeholder="Новый пароль" value={newP} onChange={(e) => setNewP(e.target.value)} autoComplete="new-password" />
        <input className="field" type="password" placeholder="Повтори новый пароль" value={newP2} onChange={(e) => setNewP2(e.target.value)} autoComplete="new-password" />
        <button type="submit" disabled={busy} className="btn-primary mt-2 w-full">
          {busy ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name="lock" size={20} />}
          Сохранить пароль
        </button>
      </form>
    </Sheet>
  );
}

export default function Settings({ onOpenAdmin }) {
  const { session, isAdmin, settings, updateSettings, signOut, recheck, reload, backend } = useApp();
  const [pwOpen, setPwOpen] = useState(false);
  const [sqlOpen, setSqlOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirmNode, ask] = useConfirm();
  const visual = settings.visual === "glass" || settings.visual === "you" ? settings.visual : "classic";

  const logout = async () => {
    const ok = await ask({
      title: "Выйти из аккаунта?",
      text: "Чтобы вернуться, понадобится имя и пароль.",
      confirmLabel: "Выйти",
      icon: "logout",
      danger: false,
    });
    if (ok) signOut();
  };

  const check = async () => {
    setChecking(true);
    const r = await recheck();
    await reload();
    setChecking(false);
    if (r === "ok") toast.ok("Сервер на связи, всё работает");
    else toast.error(r === "offline" ? "Нет связи с сервером" : "База ещё не настроена");
  };

  const host = SUPABASE_URL.replace("https://", "");

  return (
    <div className="space-y-4 px-5 pt-6 pb-40">
      <header>
        <p className="text-sm font-bold text-soft">Всё под себя</p>
        <h1 className="font-display text-[1.9rem] leading-tight font-extrabold">
          <span className="text-grad">Настройки</span>
        </h1>
      </header>

      {/* Профиль */}
      <section
        className="accent-hero grad-accent anim-rise relative overflow-hidden rounded-[32px] p-5 text-white"
        style={{ boxShadow: "0 26px 46px -24px color-mix(in srgb, var(--a1) 85%, transparent)" }}
      >
        <div className="absolute -top-10 -right-8 h-40 w-40 rounded-full bg-white/15" />
        <div className="absolute -right-2 -bottom-14 h-32 w-32 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4">
          <Avatar name={session.name} size={68} className="!shadow-none ring-4 ring-white/40" />
          <div className="min-w-0">
            <div className="truncate font-display text-xl font-bold">{session.name}</div>
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/25 px-3 py-1 text-xs font-extrabold backdrop-blur">
              <Icon name={isAdmin ? "shield" : "user"} size={14} stroke={2.4} />
              {isAdmin ? "Администратор" : "Ученик 5 класса"}
            </span>
          </div>
        </div>
      </section>

      {/* Внешний вид */}
      <Card title="Внешний вид" icon="palette" delay={60}>
        <div className="space-y-4">
          <div>
            <div className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Стиль интерфейса</div>
            <div className="grid grid-cols-3 gap-2">
              {VISUAL_THEMES.map((t) => {
                const preview = t.id === YOU_THEME_ID ? youThemePreview(getYouSeed(settings.youSeed)) : t;
                const on = visualOfTheme(t.id) === visual;
                return (
                  <ThemeCard
                    key={t.id}
                    theme={preview}
                    on={on}
                    onClick={() => updateSettings({ visual: visualOfTheme(t.id) })}
                  />
                );
              })}
            </div>
            <p className="mt-2 px-1 text-xs leading-snug font-bold text-soft">
              {visual === "glass"
                ? "Liquid Glass: живое стекло — аврора и сферы света под панелями, глубокий блюр, бегущие блики и огромные скругления."
                : visual === "you"
                  ? "Material You: основная палитра «Лаванда», живой фон и выбор формы кнопок."
                  : "Классика Cordy: светлая или тёмная тема и цвет акцента."}
            </p>
          </div>

          {visual === "classic" ? (
            <>
              <div>
                <div className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Тема</div>
                <Segmented
                  value={settings.theme}
                  onChange={(theme) => updateSettings({ theme })}
                  options={[
                    { id: "auto", label: "Авто", icon: "auto" },
                    { id: "light", label: "Светлая", icon: "sun" },
                    { id: "dark", label: "Тёмная", icon: "moon" },
                  ]}
                />
              </div>
              <div>
                <div className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Цвет приложения</div>
                <div className="grid grid-cols-5 gap-2">
                  {ACCENTS.map(([id, label, a, b]) => {
                    const on = settings.accent === id;
                    return (
                      <button key={id} onClick={() => updateSettings({ accent: id })} className="tap flex flex-col items-center gap-1.5" aria-label={label}>
                        <span
                          className="flex h-12 w-12 items-center justify-center rounded-[18px] text-white transition-transform"
                          style={{
                            backgroundImage: `linear-gradient(135deg, ${a}, ${b})`,
                            transform: on ? "scale(1.08)" : undefined,
                            boxShadow: on ? `0 0 0 3px var(--surface), 0 0 0 5px ${a}` : `0 10px 18px -10px ${a}`,
                          }}
                        >
                          {on ? <Icon name="check" size={22} stroke={3} className="anim-pop" /> : null}
                        </span>
                        <span className={`text-[11px] font-extrabold ${on ? "text-ink" : "text-faint"}`}>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}

          {visual === "you" ? (
            <>
              <div>
                <div className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Основная палитра</div>
                <div className="flex items-center gap-3 rounded-[20px] p-3" style={{ background: "var(--surface-2)", boxShadow: "inset 0 0 0 1px var(--line)" }}>
                  <span className="flex shrink-0 -space-x-1.5">
                    <span className="h-8 w-8 rounded-full ring-2 ring-[var(--surface)]" style={{ background: "#7c4dff" }} />
                    <span className="h-8 w-8 rounded-full ring-2 ring-[var(--surface)]" style={{ background: "#ff7a6b" }} />
                    <span className="h-8 w-8 rounded-full ring-2 ring-[var(--surface)]" style={{ background: "#a8e06a" }} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold text-ink">Лаванда</span>
                    <span className="block text-xs font-bold text-soft">Единственная палитра Material You</span>
                  </span>
                  <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold" style={{ background: "var(--a2)", color: "#fff" }}>
                    <Icon name="check" size={11} stroke={3} /> основная
                  </span>
                </div>
              </div>
              <div>
                <div className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Форма</div>
                <div className="grid grid-cols-4 gap-2">
                  {YOU_SHAPES.map((sh) => (
                    <YouShapeCard
                      key={sh.id}
                      shape={sh}
                      on={settings.youShape === sh.id}
                      onClick={() => updateSettings({ youShape: sh.id })}
                    />
                  ))}
                </div>
                <p className="mt-1.5 px-1 text-[11px] font-bold text-faint">
                  {YOU_SHAPES.find((s) => s.id === settings.youShape)?.hint}
                </p>
              </div>
            </>
          ) : null}
          <div>
            <div className="mb-2 px-1 text-[11px] font-extrabold tracking-wider text-faint uppercase">Размер текста</div>
            <Segmented
              value={settings.textSize}
              onChange={(textSize) => updateSettings({ textSize })}
              options={[
                { id: "normal", label: "Обычный", icon: "textsize" },
                { id: "large", label: "Крупный", icon: "textsize" },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Аккаунт */}
      <Card title="Аккаунт" icon="user" delay={120}>
        <div className="-my-1 divide-y divide-line">
          {isAdmin ? <Row icon="shield" tone="grad" title="Меню админа" subtitle="Расписание, домашка и уроки" onClick={onOpenAdmin} /> : null}
          <Row icon="lock" title="Сменить пароль" subtitle="Обнови пароль для входа" onClick={() => setPwOpen(true)} />
          <Row icon="logout" danger title="Выйти" subtitle="Выйти из аккаунта на этом устройстве" onClick={logout} />
        </div>
      </Card>

      {/* Сервер */}
      <Card title="База данных" icon="database" delay={180}>
        <div className="flex items-center gap-3 rounded-2xl bg-surface2 p-3">
          <span className={`relative flex h-3 w-3 shrink-0`}>
            <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${backend === "ok" ? "bg-ok" : "bg-danger"}`} />
            <span className={`relative inline-flex h-3 w-3 rounded-full ${backend === "ok" ? "bg-ok" : "bg-danger"}`} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold">{backend === "ok" ? "Подключено к Supabase" : "Есть проблема с сервером"}</div>
            <div className="truncate text-xs font-bold text-soft">{host}</div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={check} disabled={checking} className="btn-soft text-sm">
            <Icon name="refresh" size={18} className={checking ? "anim-spin" : ""} /> Проверить
          </button>
          <button onClick={() => setSqlOpen(true)} className="btn-soft text-sm">
            <Icon name="database" size={18} /> SQL для базы
          </button>
        </div>
      </Card>

      <p className="pt-2 text-center text-xs font-bold text-faint">Cordy · версия 1.0 · сделано для 5 класса</p>

      {pwOpen ? <PasswordSheet onClose={() => setPwOpen(false)} /> : null}
      <Sheet open={sqlOpen} onClose={() => setSqlOpen(false)} title="SQL для Supabase" subtitle="Вставь в SQL Editor и нажми Run. Можно запускать повторно.">
        <SqlPanel />
      </Sheet>
      {confirmNode}
    </div>
  );
}
