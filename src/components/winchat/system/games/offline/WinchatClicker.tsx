import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Coins, Cpu, MousePointerClick, Sparkles, TrendingUp, Zap } from "lucide-react";
import { cn } from "../../../../../utils/cn";
import { formatNumber, gameStorageKey } from "./games";

/* ================= состояние и улучшения ================= */

interface ClickerState {
  coins: number;
  totalEarned: number;
  clicks: number;
  level: number;
  xp: number; // опыт внутри текущего уровня
  upgrades: Record<string, number>;
  lastSeen: number;
}

const defaultState = (): ClickerState => ({
  coins: 0,
  totalEarned: 0,
  clicks: 0,
  level: 1,
  xp: 0,
  upgrades: {},
  lastSeen: Date.now(),
});

interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  baseCost: number;
  costMult: number;
  maxLevel?: number;
  icon: typeof MousePointerClick;
}

const UPGRADES: UpgradeDef[] = [
  {
    id: "tap",
    name: "Сила клика",
    desc: "+1 монета за клик",
    baseCost: 50,
    costMult: 1.6,
    icon: MousePointerClick,
  },
  {
    id: "auto",
    name: "Автокликер",
    desc: "+1 монета в секунду само",
    baseCost: 120,
    costMult: 1.75,
    icon: Bot,
  },
  {
    id: "crit",
    name: "Критический клик",
    desc: "+2% шанс получить ×5 монет",
    baseCost: 300,
    costMult: 1.9,
    maxLevel: 25,
    icon: Zap,
  },
  {
    id: "xp",
    name: "Усилитель опыта",
    desc: "+100% опыта за клик",
    baseCost: 500,
    costMult: 2.1,
    icon: Cpu,
  },
];

const upgradeLevel = (s: ClickerState, id: string) => s.upgrades[id] || 0;
const tapPower = (s: ClickerState) => 1 + upgradeLevel(s, "tap");
const autoPerSec = (s: ClickerState) => upgradeLevel(s, "auto");
const critChance = (s: ClickerState) => upgradeLevel(s, "crit") * 0.02;
const xpMult = (s: ClickerState) => 1 + upgradeLevel(s, "xp");

const upgradeCost = (def: UpgradeDef, level: number) =>
  Math.ceil(def.baseCost * Math.pow(def.costMult, level));

/** Сколько опыта нужно для перехода с уровня level на следующий. */
const xpToNext = (level: number) => Math.floor(80 * Math.pow(level, 1.35)) + 80;

/* ================= хранилище ================= */

function loadState(userId: string | null): { state: ClickerState; offlineGain: number } {
  try {
    const raw = localStorage.getItem(gameStorageKey(userId, "clicker"));
    if (!raw) return { state: defaultState(), offlineGain: 0 };
    const parsed = { ...defaultState(), ...(JSON.parse(raw) as Partial<ClickerState>) };
    // монеты за время отсутствия: автокликер работает, пока приложение закрыто
    const elapsedSec = Math.min(8 * 3600, Math.max(0, (Date.now() - parsed.lastSeen) / 1000));
    const gain = Math.floor(elapsedSec * autoPerSec(parsed));
    if (gain > 0) {
      parsed.coins += gain;
      parsed.totalEarned += gain;
    }
    parsed.lastSeen = Date.now();
    return { state: parsed, offlineGain: gain };
  } catch {
    return { state: defaultState(), offlineGain: 0 };
  }
}

function saveState(userId: string | null, s: ClickerState): void {
  try {
    localStorage.setItem(gameStorageKey(userId, "clicker"), JSON.stringify(s));
  } catch {
    /* нет места */
  }
}

/** Сводка для меню игр. */
export function getClickerSummary(userId: string | null): { level: number; coins: number } {
  const { state } = loadState(userId);
  return { level: state.level, coins: state.coins };
}

/* ================= компонент ================= */

interface Floater {
  id: number;
  x: number;
  y: number;
  text: string;
  crit: boolean;
}

interface Props {
  userId: string | null;
}

export default function WinchatClicker({ userId }: Props) {
  const initial = useMemo(() => loadState(userId), [userId]);
  const [state, setState] = useState<ClickerState>(initial.state);
  const [offlineGain, setOfflineGain] = useState(initial.offlineGain);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [logoBroken, setLogoBroken] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const floatSeq = useRef(1);
  const stateRef = useRef(state);
  stateRef.current = state;

  /* сохраняем всё, что меняется */
  useEffect(() => {
    saveState(userId, { ...state, lastSeen: Date.now() });
  }, [state, userId]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  /** Начисление опыта с повышением уровня (бонус монетами за уровень). */
  const applyXp = useCallback((s: ClickerState, amount: number): ClickerState => {
    let { level, xp, coins, totalEarned } = s;
    xp += amount;
    let bonus = 0;
    while (xp >= xpToNext(level)) {
      xp -= xpToNext(level);
      level += 1;
      bonus += 25 * level;
    }
    if (bonus > 0) {
      coins += bonus;
      totalEarned += bonus;
      window.setTimeout(() => setToast(`Новый уровень: ${level}! Бонус +${formatNumber(bonus)} монет`), 0);
    }
    return { ...s, level, xp, coins, totalEarned };
  }, []);

  /* автокликер: 10 тиков в секунду, дробная часть копится в остаток */
  useEffect(() => {
    const per = autoPerSec(state);
    if (per <= 0) return;
    const carry = { frac: 0 };
    const t = window.setInterval(() => {
      carry.frac += per / 10;
      const whole = Math.floor(carry.frac);
      if (whole <= 0) return;
      carry.frac -= whole;
      setState((s) => ({
        ...s,
        coins: s.coins + whole,
        totalEarned: s.totalEarned + whole,
      }));
    }, 100);
    return () => window.clearInterval(t);
  }, [autoPerSec(state)]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const s = stateRef.current;
    const crit = Math.random() < critChance(s);
    const gain = tapPower(s) * (crit ? 5 : 1);
    const xpGain = Math.max(1, Math.round(xpMult(s)));

    const rect = e.currentTarget.getBoundingClientRect();
    const floater: Floater = {
      id: floatSeq.current++,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      text: `+${formatNumber(gain)}${crit ? " КРИТ" : ""}`,
      crit,
    };
    setFloaters((f) => [...f.slice(-14), floater]);
    window.setTimeout(() => {
      setFloaters((f) => f.filter((x) => x.id !== floater.id));
    }, 950);

    setPressed(true);
    window.setTimeout(() => setPressed(false), 90);

    setState((prev) =>
      applyXp(
        {
          ...prev,
          coins: prev.coins + gain,
          totalEarned: prev.totalEarned + gain,
          clicks: prev.clicks + 1,
        },
        xpGain,
      ),
    );
  };

  const buy = (def: UpgradeDef) => {
    const s = stateRef.current;
    const lvl = upgradeLevel(s, def.id);
    if (def.maxLevel !== undefined && lvl >= def.maxLevel) return;
    const cost = upgradeCost(def, lvl);
    if (s.coins < cost) return;
    setState((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      upgrades: { ...prev.upgrades, [def.id]: upgradeLevel(prev, def.id) + 1 },
    }));
  };

  const resetAll = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setState(defaultState());
    setOfflineGain(0);
    setConfirmReset(false);
    setToast("Прогресс сброшен");
  };

  const progress = Math.min(100, (state.xp / xpToNext(state.level)) * 100);
  const perClick = tapPower(state) * (1 + critChance(state) * 4);

  return (
    <div className="mx-auto w-full max-w-[420px] select-none" style={{ color: "#fff" }}>
      {/* баланс */}
      <div className="flex items-center justify-center gap-2">
        <Coins className="h-8 w-8 text-amber-300" strokeWidth={2.2} aria-hidden />
        <p className="text-4xl font-extrabold tracking-tight tabular-nums">
          {formatNumber(state.coins)}
        </p>
      </div>
      <p className="mt-1 text-center text-xs font-semibold text-white/55">
        за клик ≈{formatNumber(perClick)} монет
        {autoPerSec(state) > 0 && ` · автокликер ${formatNumber(autoPerSec(state))}/сек`}
      </p>

      {/* уровень */}
      <div className="mx-auto mt-4 max-w-[320px]">
        <div className="flex items-baseline justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5 text-white/85">
            <TrendingUp className="h-4 w-4 text-emerald-300" strokeWidth={2.4} aria-hidden />
            Уровень {state.level}
          </span>
          <span className="text-white/50">
            {formatNumber(state.xp)} / {formatNumber(xpToNext(state.level))} опыта
          </span>
        </div>
        <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {offlineGain > 0 && !toast && (
        <button
          type="button"
          onClick={() => setOfflineGain(0)}
          className="mx-auto mt-4 flex items-center gap-2 rounded-full bg-amber-400/15 px-4 py-2 text-xs font-bold text-amber-200 ring-1 ring-amber-300/40 transition hover:bg-amber-400/25"
        >
          <Sparkles className="h-4 w-4" strokeWidth={2.2} aria-hidden />
          Пока вас не было, автокликер принёс +{formatNumber(offlineGain)} монет
        </button>
      )}

      {/* большая кнопка-логотип */}
      <div className="relative mx-auto mt-6 h-[220px] w-[220px]">
        <div
          className="game-clicker-halo absolute inset-0 rounded-full"
          aria-hidden
          style={{ background: "radial-gradient(circle, rgba(251,191,36,0.28), transparent 65%)" }}
        />
        <button
          type="button"
          onClick={handleClick}
          aria-label="Кликнуть по логотипу WinChat"
          className={cn(
            "group relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_18px_50px_rgba(0,0,0,0.45)] ring-4 ring-white/25 transition-transform duration-75",
            pressed ? "scale-95" : "scale-100 hover:scale-[1.03] active:scale-95",
          )}
          style={{ WebkitTapHighlightColor: "transparent" }}
        >
          {logoBroken ? (
            <span className="text-7xl font-extrabold text-black">W</span>
          ) : (
            <img
              src="/logo.jpg"
              alt="WinChat"
              draggable={false}
              onError={() => setLogoBroken(true)}
              className="h-full w-full object-cover"
            />
          )}
          <span
            className="pointer-events-none absolute inset-0 rounded-full"
            aria-hidden
            style={{
              background:
                "linear-gradient(145deg, rgba(255,255,255,0.35), transparent 45%, rgba(0,0,0,0.08))",
            }}
          />
        </button>
        {floaters.map((f) => (
          <span
            key={f.id}
            className={cn(
              "game-floater pointer-events-none absolute font-extrabold",
              f.crit ? "text-2xl text-amber-300" : "text-lg text-white",
            )}
            style={{
              left: f.x,
              top: f.y,
              textShadow: "0 2px 8px rgba(0,0,0,0.55)",
            }}
          >
            {f.text}
          </span>
        ))}
      </div>
      <p className="mt-3 text-center text-xs font-medium text-white/45">
        Нажимайте на логотип, получайте опыт и качайтесь до новых уровней
      </p>

      {/* улучшения */}
      <div className="mt-6 space-y-2.5">
        <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">
          Улучшения
        </p>
        {UPGRADES.map((def) => {
          const lvl = upgradeLevel(state, def.id);
          const maxed = def.maxLevel !== undefined && lvl >= def.maxLevel;
          const cost = upgradeCost(def, lvl);
          const afford = state.coins >= cost && !maxed;
          const Icon = def.icon;
          return (
            <div
              key={def.id}
              className="flex items-center gap-3 rounded-[20px] bg-white/[0.07] px-4 py-3 ring-1 ring-white/[0.06]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/10">
                <Icon className="h-5 w-5 text-amber-200" strokeWidth={2.1} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">
                  {def.name}
                  {lvl > 0 && <span className="ml-1.5 text-amber-300">ур. {lvl}</span>}
                </p>
                <p className="truncate text-xs font-medium text-white/50">{def.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => buy(def)}
                disabled={!afford}
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-extrabold transition active:scale-95",
                  maxed
                    ? "cursor-default bg-white/10 text-white/45"
                    : afford
                      ? "bg-amber-400 text-black shadow-lg shadow-amber-400/25 hover:bg-amber-300"
                      : "cursor-not-allowed bg-white/10 text-white/40",
                )}
              >
                {maxed ? (
                  "МАКС"
                ) : (
                  <>
                    <Coins className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
                    {formatNumber(cost)}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* статистика и сброса */}
      <div className="mt-5 flex items-center justify-between text-xs font-medium text-white/45">
        <p>
          Всего заработано: {formatNumber(state.totalEarned)} · Кликов: {formatNumber(state.clicks)}
        </p>
        <button
          type="button"
          onClick={resetAll}
          className={cn(
            "rounded-full px-3 py-1.5 font-bold transition active:scale-95",
            confirmReset
              ? "bg-red-500 text-white"
              : "bg-white/10 text-white/60 hover:bg-white/20",
          )}
        >
          {confirmReset ? "Точно сбросить?" : "Сбросить прогресс"}
        </button>
      </div>

      {/* уведомление об уровне */}
      {toast && (
        <div className="game-toast fixed top-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-black shadow-2xl">
          <Sparkles className="h-4 w-4 text-amber-500" strokeWidth={2.4} aria-hidden />
          {toast}
        </div>
      )}
    </div>
  );
}
