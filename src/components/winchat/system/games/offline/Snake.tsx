import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { cn } from "../../../../../utils/cn";
import { loadGameJson, saveGameJson } from "./games";

/* ================= змейка ================= */

const SIZE = 17;
type Pt = { r: number; c: number };
type DirName = "up" | "down" | "left" | "right";
const DELTA: Record<DirName, Pt> = {
  up: { r: -1, c: 0 },
  down: { r: 1, c: 0 },
  left: { r: 0, c: -1 },
  right: { r: 0, c: 1 },
};
const OPPOSITE: Record<DirName, DirName> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function randomFood(snake: Pt[], bonus = false): Pt & { bonus: boolean } {
  for (;;) {
    const p = {
      r: Math.floor(Math.random() * SIZE),
      c: Math.floor(Math.random() * SIZE),
      bonus,
    };
    if (!snake.some((s) => s.r === p.r && s.c === p.c)) return p;
  }
}

interface SnakeRec {
  best: number;
  games: number;
}
const defaultRec = (): SnakeRec => ({ best: 0, games: 0 });

export function getSnakeBest(userId: string | null): string {
  const r = loadGameJson(userId, "snake", defaultRec());
  return r.best > 0 ? `Рекорд длины: ${r.best}` : "Рекорда пока нет";
}

interface Props {
  userId: string | null;
}

type Phase = "idle" | "playing" | "paused" | "over";

export default function Snake({ userId }: Props) {
  const [snake, setSnake] = useState<Pt[]>([
    { r: 8, c: 8 },
    { r: 8, c: 7 },
    { r: 8, c: 6 },
  ]);
  const [food, setFood] = useState(() => randomFood([{ r: 8, c: 8 }, { r: 8, c: 7 }, { r: 8, c: 6 }]));
  const [phase, setPhase] = useState<Phase>("idle");
  const [score, setScore] = useState(0);
  const [rec, setRec] = useState<SnakeRec>(() => loadGameJson(userId, "snake", defaultRec()));

  const dirRef = useRef<DirName>("right");
  const pendingRef = useRef<DirName>("right");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const countedRef = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const speedMs = Math.max(70, 150 - Math.floor(score / 5) * 8);

  const start = useCallback(() => {
    const fresh: Pt[] = [
      { r: 8, c: 8 },
      { r: 8, c: 7 },
      { r: 8, c: 6 },
    ];
    setSnake(fresh);
    setFood(randomFood(fresh));
    setScore(0);
    dirRef.current = "right";
    pendingRef.current = "right";
    countedRef.current = false;
    setPhase("playing");
  }, []);

  const steer = useCallback((d: DirName) => {
    if (phaseRef.current === "idle") return;
    if (d === OPPOSITE[dirRef.current]) return;
    pendingRef.current = d;
  }, []);

  /* игровой цикл */
  useEffect(() => {
    if (phase !== "playing") return;
    const t = window.setInterval(() => {
      dirRef.current = pendingRef.current;
      const delta = DELTA[dirRef.current];
      setSnake((prev) => {
        const head = prev[0];
        const next: Pt = { r: head.r + delta.r, c: head.c + delta.c };
        const hitWall = next.r < 0 || next.c < 0 || next.r >= SIZE || next.c >= SIZE;
        const hitSelf = prev.some((s) => s.r === next.r && s.c === next.c);
        if (hitWall || hitSelf) {
          setPhase("over");
          if (!countedRef.current) {
            countedRef.current = true;
            setRec((r) => {
              const updated = { best: Math.max(r.best, score), games: r.games + 1 };
              saveGameJson(userId, "snake", updated);
              return updated;
            });
          }
          return prev;
        }
        const eats = next.r === food.r && next.c === food.c;
        const body = eats ? [next, ...prev] : [next, ...prev.slice(0, -1)];
        if (eats) {
          setScore((s) => s + (food.bonus ? 5 : 1));
          //golden apple иногда: следующая еда — золотая (×5), потом снова обычная
          setFood(randomFood(body, !food.bonus && Math.random() < 0.18));
        }
        return body;
      });
    }, speedMs);
    return () => window.clearInterval(t);
  }, [phase, food, score, speedMs, userId]);

  /* клавиатура */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, DirName> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
        w: "up",
        s: "down",
        a: "left",
        d: "right",
      };
      const d = map[e.key];
      if (d) {
        e.preventDefault();
        steer(d);
      }
      if (e.key === " ") {
        e.preventDefault();
        if (phaseRef.current === "playing") setPhase("paused");
        else if (phaseRef.current === "paused") setPhase("playing");
        else if (phaseRef.current === "idle" || phaseRef.current === "over") start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steer, start]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touchStart.current;
    touchStart.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const snakeSet = new Set(snake.map((p) => `${p.r}:${p.c}`));
  const headKey = `${snake[0].r}:${snake[0].c}`;

  return (
    <div className="mx-auto w-full max-w-[420px] select-none" style={{ color: "#fff" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">Длина</p>
          <p className="text-4xl font-extrabold tracking-tight tabular-nums">{score}</p>
          <p className="text-xs font-semibold text-white/55">Скорость растёт с длиной</p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold">
          <Trophy className="h-4 w-4 text-amber-300" strokeWidth={2.2} />
          Рекорд: {rec.best}
        </div>
      </div>

      <div
        className="relative mx-auto mt-4 aspect-square w-full rounded-[22px] bg-white/[0.06] p-2 shadow-2xl"
        style={{ touchAction: "none" }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          className="grid h-full w-full"
          style={{
            gridTemplateColumns: `repeat(${SIZE}, 1fr)`,
            gridTemplateRows: `repeat(${SIZE}, 1fr)`,
            gap: 2,
          }}
        >
          {Array.from({ length: SIZE * SIZE }, (_, i) => {
            const r = Math.floor(i / SIZE);
            const c = i % SIZE;
            const key = `${r}:${c}`;
            const isHead = key === headKey && phase !== "idle";
            const isBody = snakeSet.has(key);
            const isFood = food.r === r && food.c === c;
            return (
              <div
                key={key}
                className={cn(
                  "rounded-[4px]",
                  isFood && "game-food-pulse rounded-full",
                )}
                style={{
                  background: isFood
                    ? food.bonus
                      ? "#fbbf24"
                      : "#f43f5e"
                    : isHead
                      ? "#34d399"
                      : isBody
                        ? "#10b981"
                        : (r + c) % 2 === 0
                          ? "rgba(255,255,255,0.045)"
                          : "rgba(255,255,255,0.09)",
                  boxShadow: isFood
                    ? food.bonus
                      ? "0 0 10px rgba(251,191,36,0.8)"
                      : "0 0 8px rgba(244,63,94,0.7)"
                    : undefined,
                }}
              />
            );
          })}
        </div>

        {phase !== "playing" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-[22px] bg-black/65 px-6 text-center backdrop-blur-[2px]">
            {phase === "over" ? (
              <>
                <p className="text-2xl font-extrabold">Змейка врезалась</p>
                <p className="text-5xl font-extrabold tracking-tight">{score}</p>
                <p className="text-sm font-semibold text-white/60">Рекорд длины: {rec.best}</p>
              </>
            ) : phase === "paused" ? (
              <p className="text-2xl font-extrabold">Пауза</p>
            ) : (
              <>
                <p className="text-xl font-extrabold">Классическая змейка</p>
                <p className="max-w-[260px] text-sm font-medium text-white/60">
                  Ведите змейку свайпом, стрелками или клавишами WASD. Золотое яблоко даёт сразу +5.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (phase === "paused") setPhase("playing");
                else start();
              }}
              className="mt-3 flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-black shadow-xl transition hover:bg-white/90 active:scale-95"
            >
              {phase === "paused" ? (
                <Play className="h-4 w-4" strokeWidth={2.6} aria-hidden />
              ) : phase === "over" ? (
                <RotateCcw className="h-4 w-4" strokeWidth={2.6} aria-hidden />
              ) : (
                <Play className="h-4 w-4" strokeWidth={2.6} aria-hidden />
              )}
              {phase === "paused" ? "Продолжить" : phase === "over" ? "Играть ещё" : "Старт"}
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => (phase === "playing" ? setPhase("paused") : phase === "paused" ? setPhase("playing") : start())}
          className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold transition hover:bg-white/20 active:scale-95"
        >
          {phase === "playing" ? (
            <Pause className="h-4 w-4" strokeWidth={2.4} aria-hidden />
          ) : (
            <Play className="h-4 w-4" strokeWidth={2.4} aria-hidden />
          )}
          {phase === "playing" ? "Пауза" : phase === "paused" ? "Дальше" : "Старт"}
        </button>
      </div>

      {/* экранный крест для телефона */}
      <div className="mx-auto mt-3 grid w-[168px] grid-cols-3 gap-1.5">
        <span />
        <PadButton onPress={() => steer("up")} label="Вверх">
          <ArrowUp className="h-6 w-6" strokeWidth={2.6} aria-hidden />
        </PadButton>
        <span />
        <PadButton onPress={() => steer("left")} label="Влево">
          <ArrowLeft className="h-6 w-6" strokeWidth={2.6} aria-hidden />
        </PadButton>
        <PadButton onPress={() => steer("down")} label="Вниз">
          <ArrowDown className="h-6 w-6" strokeWidth={2.6} aria-hidden />
        </PadButton>
        <PadButton onPress={() => steer("right")} label="Вправо">
          <ArrowRight className="h-6 w-6" strokeWidth={2.6} aria-hidden />
        </PadButton>
      </div>
    </div>
  );
}

function PadButton({
  children,
  onPress,
  label,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      className="flex h-12 items-center justify-center rounded-2xl bg-white/[0.08] transition hover:bg-white/[0.16] active:scale-95"
    >
      {children}
    </button>
  );
}
