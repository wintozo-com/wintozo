import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Anchor,
  Bell,
  Cloud,
  Crown,
  Gem,
  Heart,
  Leaf,
  Moon,
  Music,
  RotateCcw,
  Star,
  Sun,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../../../../utils/cn";
import { loadGameJson, saveGameJson } from "./games";

/* ================= память: найди все пары ================= */

const ICONS: { Icon: LucideIcon; color: string }[] = [
  { Icon: Heart, color: "#fb7185" },
  { Icon: Star, color: "#fbbf24" },
  { Icon: Zap, color: "#facc15" },
  { Icon: Moon, color: "#a5b4fc" },
  { Icon: Sun, color: "#fb923c" },
  { Icon: Cloud, color: "#7dd3fc" },
  { Icon: Anchor, color: "#2dd4bf" },
  { Icon: Bell, color: "#f472b6" },
  { Icon: Crown, color: "#f59e0b" },
  { Icon: Gem, color: "#22d3ee" },
  { Icon: Leaf, color: "#4ade80" },
  { Icon: Music, color: "#c084fc" },
];

type Difficulty = "easy" | "hard";
const PAIRS: Record<Difficulty, number> = { easy: 8, hard: 12 };

interface Card {
  id: number;
  icon: number;
  matched: boolean;
}

interface MemoryRec {
  easyMoves: number; // 0 — ещё не проходили
  easyTime: number;
  hardMoves: number;
  hardTime: number;
  wins: number;
}
const defaultRec = (): MemoryRec => ({ easyMoves: 0, easyTime: 0, hardMoves: 0, hardTime: 0, wins: 0 });

export function getMemoryBest(userId: string | null): string {
  const r = loadGameJson(userId, "memory", defaultRec());
  if (!r.wins) return "Ещё не проходили";
  const parts: string[] = [];
  if (r.easyMoves) parts.push(`лёгкий: ${r.easyMoves} ходов`);
  if (r.hardMoves) parts.push(`сложный: ${r.hardMoves} ходов`);
  return `Побед: ${r.wins} · ${parts.join(" · ")}`;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newDeck(pairs: number): Card[] {
  return shuffle(
    Array.from({ length: pairs * 2 }, (_, i) => ({
      id: i,
      icon: Math.floor(i / 2) % ICONS.length,
      matched: false,
    })),
  );
}

function formatTime(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface Props {
  userId: string | null;
}

export default function Memory({ userId }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [deck, setDeck] = useState<Card[]>(() => newDeck(PAIRS.easy));
  const [open, setOpen] = useState<number[]>([]); // индексы открытых карточек
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [won, setWon] = useState(false);
  const [rec, setRec] = useState<MemoryRec>(() => loadGameJson(userId, "memory", defaultRec()));
  const lockRef = useRef(false);

  const pairsTotal = PAIRS[difficulty];
  const matchedCount = useMemo(() => deck.filter((c) => c.matched).length / 2, [deck]);

  /* секундомер идёт, пока игра не выиграна */
  useEffect(() => {
    if (!started || won) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [started, won]);

  const startNew = useCallback((d: Difficulty) => {
    setDifficulty(d);
    setDeck(newDeck(PAIRS[d]));
    setOpen([]);
    setMoves(0);
    setSeconds(0);
    setStarted(false);
    setWon(false);
    lockRef.current = false;
  }, []);

  const flip = (index: number) => {
    if (lockRef.current || won) return;
    const card = deck[index];
    if (card.matched || open.includes(index)) return;
    if (!started) setStarted(true);
    const nextOpen = [...open, index];
    setOpen(nextOpen);
    if (nextOpen.length < 2) return;

    setMoves((m) => m + 1);
    const [a, b] = nextOpen;
    if (deck[a].icon === deck[b].icon) {
      const updated = deck.map((c, i) =>
        i === a || i === b ? { ...c, matched: true } : c,
      );
      setDeck(updated);
      setOpen([]);
      const donePairs = updated.filter((c) => c.matched).length / 2;
      if (donePairs === pairsTotal) {
        setWon(true);
        setRec((prev) => {
          const movesKey = difficulty === "easy" ? "easyMoves" : "hardMoves";
          const timeKey = difficulty === "easy" ? "easyTime" : "hardTime";
          const next: MemoryRec = {
            ...prev,
            wins: prev.wins + 1,
            [movesKey]:
              prev[movesKey] === 0 ? moves + 1 : Math.min(prev[movesKey], moves + 1),
            [timeKey]:
              prev[timeKey] === 0 ? seconds : Math.min(prev[timeKey], seconds),
          };
          saveGameJson(userId, "memory", next);
          return next;
        });
      }
    } else {
      lockRef.current = true;
      window.setTimeout(() => {
        setOpen([]);
        lockRef.current = false;
      }, 650);
    }
  };

  const rating = (movesDone: number) =>
    movesDone <= pairsTotal * 1.4
      ? "Идеальная память!"
      : movesDone <= pairsTotal * 2
        ? "Отличная память!"
        : movesDone <= pairsTotal * 3
          ? "Хорошая память"
          : "Победа есть победа";

  const bestMoves = difficulty === "easy" ? rec.easyMoves : rec.hardMoves;

  return (
    <div className="mx-auto w-full max-w-[420px] select-none" style={{ color: "#fff" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">Ходов</p>
          <p className="text-4xl font-extrabold tracking-tight tabular-nums">{moves}</p>
          <p className="text-xs font-semibold text-white/55">
            Пар найдено: {matchedCount} из {pairsTotal}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold tabular-nums">
            {formatTime(seconds)}
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold">
            <Trophy className="h-3.5 w-3.5 text-amber-300" strokeWidth={2.2} />
            {bestMoves ? `Лучший: ${bestMoves} ходов` : "Лучшего пока нет"}
          </div>
        </div>
      </div>

      {/* сложность */}
      <div className="mt-4 flex gap-2">
        {(["easy", "hard"] as Difficulty[]).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => startNew(d)}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-bold transition active:scale-95",
              difficulty === d
                ? "bg-white text-black"
                : "bg-white/10 text-white/75 hover:bg-white/20",
            )}
          >
            {d === "easy" ? "Лёгкий · 8 пар" : "Сложный · 12 пар"}
          </button>
        ))}
        <button
          type="button"
          onClick={() => startNew(difficulty)}
          aria-label="Новая партия"
          className="ml-auto flex items-center rounded-full bg-white/10 px-3 py-2 transition hover:bg-white/20 active:scale-95"
        >
          <RotateCcw className="h-4 w-4" strokeWidth={2.4} aria-hidden />
        </button>
      </div>

      {/* поле карточек */}
      <div className="relative mx-auto mt-4 w-full">
        <div className={cn("grid gap-2.5", difficulty === "easy" ? "grid-cols-4" : "grid-cols-4")}>
          {deck.map((card, i) => {
            const faceUp = card.matched || open.includes(i);
            const { Icon, color } = ICONS[card.icon];
            return (
              <button
                key={card.id}
                type="button"
                aria-label={faceUp ? "Открыта" : "Закрыта"}
                onClick={() => flip(i)}
                className="game-card3d relative aspect-square"
                style={{
                  transform: faceUp ? "rotateY(180deg)" : "rotateY(0deg)",
                  WebkitTapHighlightColor: "transparent",
                }}
              >
                {/* рубашка */}
                <span
                  className="game-card-face absolute inset-0 flex items-center justify-center rounded-[16px] bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg"
                  aria-hidden
                >
                  <span className="text-xl font-extrabold text-white/85">?</span>
                </span>
                {/* лицо */}
                <span
                  className={cn(
                    "game-card-face absolute inset-0 flex items-center justify-center rounded-[16px] shadow-lg",
                    card.matched ? "bg-emerald-400/25 ring-2 ring-emerald-300" : "bg-white/[0.14]",
                  )}
                  style={{ transform: "rotateY(180deg)" }}
                  aria-hidden
                >
                  <Icon
                    className="h-8 w-8"
                    strokeWidth={2.2}
                    style={{ color }}
                    aria-hidden
                  />
                </span>
              </button>
            );
          })}
        </div>

        {won && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-[22px] bg-black/70 px-6 text-center backdrop-blur-[2px]">
            <p className="text-2xl font-extrabold">Все пары найдены!</p>
            <p className="text-lg font-bold text-amber-300">{rating(moves)}</p>
            <p className="text-sm font-semibold text-white/65">
              Ходов: {moves} · Время: {formatTime(seconds)}
            </p>
            <button
              type="button"
              onClick={() => startNew(difficulty)}
              className="mt-3 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-black shadow-xl transition hover:bg-white/90 active:scale-95"
            >
              Играть ещё
            </button>
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed font-medium text-white/45">
        Открывайте по две карточки и запоминайте, где какие фигуры. Меньше ходов —
        лучше память; рекорд хранится отдельно для каждой сложности.
      </p>
    </div>
  );
}
