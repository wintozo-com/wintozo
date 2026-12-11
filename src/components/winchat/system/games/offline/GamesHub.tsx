import { useState } from "react";
import {
  ArrowLeft,
  Blocks,
  Brain,
  Calculator,
  ChevronRight,
  Coins,
  Gamepad2,
  Grid2x2,
  WifiOff,
  Worm,
} from "lucide-react";
import { cn } from "../../../../../utils/cn";
import BlockBlast, { getBlockBlastBest } from "./BlockBlast";
import WinchatClicker, { getClickerSummary } from "./WinchatClicker";
import Game2048, { get2048Best } from "./Game2048";
import Snake, { getSnakeBest } from "./Snake";
import Memory, { getMemoryBest } from "./Memory";
import MathSprint, { getMathBest } from "./MathSprint";
import { formatNumber } from "./games";
import "./games.css";

type Screen = "menu" | "block" | "clicker" | "g2048" | "snake" | "memory" | "math";

const SCREEN_TITLES: Record<Screen, string> = {
  menu: "Игры",
  block: "Блок Бласт",
  clicker: "WinChat Кликер",
  g2048: "2048",
  snake: "Змейка",
  memory: "Память",
  math: "Математический спринт",
};

interface Props {
  /** Аккаунт для отдельных рекордов/прогресса; null — гостевой прогресс. */
  userId?: string | null;
  /** Кнопка «назад» в шапке (в чатах — закрыть чат, офлайн — вернуться к загрузке). */
  onBack?: () => void;
  backLabel?: string;
  /** Режим Material You / Glass — чуть мягче шапка. */
  youMode?: boolean;
  /** Отдельный экран на весь доступный экран (без рамок чата). */
  standalone?: boolean;
}

/**
 * Хаб офлайн-игр: меню и сами игры. Работает полностью локально:
 * ни одного запроса на сервер, прогресс — в localStorage устройства.
 */
export default function GamesHub({
  userId = null,
  onBack,
  backLabel = "Назад",
  youMode = false,
  standalone = false,
}: Props) {
  const [screen, setScreen] = useState<Screen>("menu");
  const insideGame = screen !== "menu";

  const goBack = () => {
    if (insideGame) setScreen("menu");
    else onBack?.();
  };

  const label = insideGame ? "К играм" : backLabel;

  return (
    <div
      className={cn(
        "flex h-full flex-col",
        standalone ? "min-h-dvh text-white" : "min-h-0 text-white",
      )}
      style={{
        background:
          "linear-gradient(170deg,#1b2342 0%,#10142a 55%,#0b0e20 100%)",
      }}
    >
      {/* шапка */}
      <header
        className={cn(
          "flex shrink-0 items-center gap-3 px-4 pt-4 pb-3",
          youMode && "you-appbar-shell",
        )}
      >
        {onBack || insideGame ? (
          <button
            type="button"
            onClick={goBack}
            aria-label={label}
            className="flex h-10 items-center gap-1 rounded-full bg-white/10 pr-3.5 pl-2.5 text-sm font-bold transition hover:bg-white/20 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={2.4} aria-hidden />
            {label}
          </button>
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
            <Gamepad2 className="h-5 w-5" strokeWidth={2.2} aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight font-extrabold tracking-tight">
            {SCREEN_TITLES[screen]}
          </p>
          <p className="flex items-center gap-1 text-[11px] font-semibold text-white/50">
            <WifiOff className="h-3 w-3" strokeWidth={2.4} aria-hidden />
            работает без интернета, на этом устройстве
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
        {screen === "menu" && (
          <div className="mx-auto w-full max-w-[420px] pt-2">
            <p className="text-sm leading-relaxed font-medium text-white/60">
              Шесть игр, которые всегда под рукой: рекорды и улучшения хранятся
              только на этом устройстве и не требуют сети.
            </p>

            <div className="mt-5 space-y-3">
              <GameCard
                title="Блок Бласт"
                desc="Складывайте фигуры на поле 8×8, очищайте линии и набирайте комбо. Рекорд — отдельно для каждой темы."
                stat={
                  getBlockBlastBest(userId) > 0
                    ? `Лучший счёт: ${formatNumber(getBlockBlastBest(userId))}`
                    : "Рекорда пока нет"
                }
                icon={<Blocks className="h-7 w-7" strokeWidth={2} aria-hidden />}
                accent="linear-gradient(135deg,#f43f5e,#f59e0b)"
                onClick={() => setScreen("block")}
              />
              <GameCard
                title="2048"
                desc="Сдвигайте плитки и сливайте одинаковые числа, чтобы собрать плитку 2048."
                stat={get2048Best(userId)}
                icon={<Grid2x2 className="h-7 w-7" strokeWidth={2} aria-hidden />}
                accent="linear-gradient(135deg,#e8833a,#d9a521)"
                onClick={() => setScreen("g2048")}
              />
              <GameCard
                title="Змейка"
                desc="Классическая змейка: ешьте яблоки, иногда золотые (+5), и не врезайтесь."
                stat={getSnakeBest(userId)}
                icon={<Worm className="h-7 w-7" strokeWidth={2} aria-hidden />}
                accent="linear-gradient(135deg,#10b981,#059669)"
                onClick={() => setScreen("snake")}
              />
              <GameCard
                title="Память"
                desc="Переворачивайте карточки и находите все пары за минимальное число ходов."
                stat={getMemoryBest(userId)}
                icon={<Brain className="h-7 w-7" strokeWidth={2} aria-hidden />}
                accent="linear-gradient(135deg,#8b5cf6,#6366f1)"
                onClick={() => setScreen("memory")}
              />
              <GameCard
                title="Математический спринт"
                desc="45 секунд, быстрые примеры и серия, которая умножает очки до ×3."
                stat={getMathBest(userId)}
                icon={<Calculator className="h-7 w-7" strokeWidth={2} aria-hidden />}
                accent="linear-gradient(135deg,#06b6d4,#3b82f6)"
                onClick={() => setScreen("math")}
              />
              <GameCard
                title="WinChat Кликер"
                desc="Нажимайте на логотип WinChat, получайте монеты, покупайте улучшения и качайтесь до новых уровней."
                stat={clickerStat(userId)}
                icon={<Coins className="h-7 w-7" strokeWidth={2} aria-hidden />}
                accent="linear-gradient(135deg,#0ea5e9,#22c55e)"
                onClick={() => setScreen("clicker")}
              />
            </div>

            <p className="mt-6 text-center text-xs leading-relaxed font-medium text-white/40">
              Игры доступны и без сети, и с ней — локальный чат «Игры» всегда
              есть в вашем списке чатов.
            </p>
          </div>
        )}

        {screen === "block" && <BlockBlast userId={userId} />}
        {screen === "clicker" && <WinchatClicker userId={userId} />}
        {screen === "g2048" && <Game2048 userId={userId} />}
        {screen === "snake" && <Snake userId={userId} />}
        {screen === "memory" && <Memory userId={userId} />}
        {screen === "math" && <MathSprint userId={userId} />}
      </div>
    </div>
  );
}

function clickerStat(userId: string | null): string {
  const s = getClickerSummary(userId);
  if (s.level <= 1 && s.coins <= 0) return "Ещё не начинали";
  return `Уровень ${s.level} · ${formatNumber(s.coins)} монет`;
}

function GameCard({
  title,
  desc,
  stat,
  icon,
  accent,
  onClick,
}: {
  title: string;
  desc: string;
  stat: string;
  icon: React.ReactNode;
  accent: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-4 rounded-[26px] bg-white/[0.07] p-4 text-left ring-1 ring-white/[0.07] transition hover:bg-white/[0.12] active:scale-[0.98]"
    >
      <span
        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] text-white shadow-lg"
        style={{ background: accent }}
        aria-hidden
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-extrabold tracking-tight">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug font-medium text-white/55">
          {desc}
        </span>
        <span className="mt-1.5 block text-xs font-bold text-amber-200/90">{stat}</span>
      </span>
      <ChevronRight
        className="h-5 w-5 shrink-0 text-white/40 transition group-hover:translate-x-0.5"
        strokeWidth={2.4}
        aria-hidden
      />
    </button>
  );
}
