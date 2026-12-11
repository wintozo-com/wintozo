import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Trophy } from "lucide-react";
import { cn } from "../../../../../utils/cn";
import { loadGameJson, saveGameJson } from "./games";

/* ================= движок 2048 ================= */

const SIZE = 4;
type Grid = number[][];

const emptyGrid = (): Grid => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

function addRandom(g: Grid): Grid {
  const empties: [number, number][] = [];
  g.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v === 0) empties.push([r, c]);
    }),
  );
  if (!empties.length) return g;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  const next = g.map((row) => [...row]);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

/** Сдвиг одной линии влево со слияниями. Возвращает линию, очки и позиции слияний. */
function slideRow(row: number[]): { row: number[]; gained: number; merged: number[] } {
  const tiles = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  const out: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === tiles[i + 1]) {
      const v = tiles[i] * 2;
      out.push(v);
      merged.push(out.length - 1);
      gained += v;
      i++;
    } else {
      out.push(tiles[i]);
    }
  }
  while (out.length < SIZE) out.push(0);
  return { row: out, gained, merged };
}

function rotateCW(g: Grid): Grid {
  return g[0].map((_, c) => g.map((row) => row[c]).reverse());
}

type Dir = "left" | "right" | "up" | "down";

function move(g: Grid, dir: Dir): { grid: Grid; gained: number; moved: boolean; merged: [number, number][] } {
  let work = g;
  let inverseRotations = 0;
  if (dir === "right") {
    work = rotateCW(rotateCW(work));
    inverseRotations = 2;
  } else if (dir === "up") {
    work = rotateCW(rotateCW(rotateCW(work)));
    inverseRotations = 1;
  } else if (dir === "down") {
    work = rotateCW(work);
    inverseRotations = 3;
  }
  let gained = 0;
  const mergedLeft: [number, number][] = [];
  const slid = work.map((row, r) => {
    const res = slideRow(row);
    gained += res.gained;
    res.merged.forEach((c) => mergedLeft.push([r, c]));
    return res.row;
  });
  let result = slid;
  for (let i = 0; i < inverseRotations; i++) result = rotateCW(result);
  const rotatedBack = (cells: [number, number][]): [number, number][] => {
    let pts = cells;
    for (let i = 0; i < inverseRotations; i++)
      pts = pts.map(([r, c]) => [c, SIZE - 1 - r] as [number, number]);
    return pts;
  };
  const moved = slid.some((row, r) => row.some((v, c) => v !== work[r][c]));
  return { grid: result, gained, moved, merged: rotatedBack(mergedLeft) };
}

function hasMoves(g: Grid): boolean {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (g[r][c] === 0) return true;
      if (c + 1 < SIZE && g[r][c] === g[r][c + 1]) return true;
      if (r + 1 < SIZE && g[r][c] === g[r + 1][c]) return true;
    }
  return false;
}

const TILE_STYLE: Record<number, { bg: string; fg: string; glow?: boolean }> = {
  2: { bg: "#3b4a6b", fg: "#dbe7ff" },
  4: { bg: "#47618f", fg: "#eaf2ff" },
  8: { bg: "#e8833a", fg: "#fff7ee" },
  16: { bg: "#f0603a", fg: "#fff7ee" },
  32: { bg: "#e83a5a", fg: "#fff0f3" },
  64: { bg: "#c22e6d", fg: "#fff0f6" },
  128: { bg: "#d9a521", fg: "#fffbe8" },
  256: { bg: "#b8a612", fg: "#fffbe8" },
  512: { bg: "#7ab648", fg: "#f4ffe8" },
  1024: { bg: "#2ea86a", fg: "#eafff2" },
  2048: { bg: "#17b890", fg: "#eafffa", glow: true },
};

/* ================= рекорды ================= */

interface Rec2048 {
  best: number;
  bestTile: number;
  wins: number;
}
const defaultRec = (): Rec2048 => ({ best: 0, bestTile: 0, wins: 0 });

export function get2048Best(userId: string | null): string {
  const r = loadGameJson(userId, "2048", defaultRec());
  if (r.best <= 0) return "Рекорда пока нет";
  return `Рекорд: ${r.best} · плитка ${r.bestTile}`;
}

/* ================= компонент ================= */

interface Props {
  userId: string | null;
}

export default function Game2048({ userId }: Props) {
  const [grid, setGrid] = useState<Grid>(() => addRandom(addRandom(emptyGrid())));
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [won, setWon] = useState(false);
  const [mergedKeys, setMergedKeys] = useState<Set<string>>(new Set());
  const [rec, setRec] = useState<Rec2048>(() => loadGameJson(userId, "2048", defaultRec()));
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const wonCounted = useRef(false);

  const persist = useCallback(
    (next: Rec2048) => {
      setRec(next);
      saveGameJson(userId, "2048", next);
    },
    [userId],
  );

  const newGame = useCallback(() => {
    setGrid(addRandom(addRandom(emptyGrid())));
    setScore(0);
    setOver(false);
    setWon(false);
    setMergedKeys(new Set());
    wonCounted.current = false;
  }, []);

  const doMove = useCallback(
    (dir: Dir) => {
      if (over) return;
      setGrid((prev) => {
        const res = move(prev, dir);
        if (!res.moved) return prev;
        const next = addRandom(res.grid);
        const nextScore = score + res.gained;
        setScore(nextScore);
        setMergedKeys(new Set(res.merged.map(([r, c]) => `${r}:${c}`)));
        const maxTile = Math.max(...next.flat());
        persist({
          best: Math.max(rec.best, nextScore),
          bestTile: Math.max(rec.bestTile, maxTile),
          wins: rec.wins + (!wonCounted.current && maxTile >= 2048 ? 1 : 0),
        });
        if (maxTile >= 2048 && !wonCounted.current) {
          wonCounted.current = true;
          setWon(true);
        }
        if (!hasMoves(next)) setOver(true);
        return next;
      });
    },
    [over, score, rec.best, rec.bestTile, rec.wins, persist],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        doMove(dir);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doMove]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  return (
    <div className="mx-auto w-full max-w-[420px] select-none" style={{ color: "#fff" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">Счёт</p>
          <p className="text-4xl font-extrabold tracking-tight tabular-nums">{score}</p>
          <p className="text-xs font-semibold text-white/55">
            Самая большая плитка: {Math.max(0, ...grid.flat())}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold">
            <Trophy className="h-4 w-4 text-amber-300" strokeWidth={2.2} />
            Рекорд: {rec.best}
          </div>
          <button
            type="button"
            onClick={newGame}
            className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold transition hover:bg-white/20 active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.4} />
            Заново
          </button>
        </div>
      </div>

      <p className="mt-3 text-sm font-medium text-white/55">
        Двигайте плитки свайпом или стрелками. Одинаковые числа сливаются — соберите плитку 2048.
      </p>

      <div
        className="relative mx-auto mt-4 w-full rounded-[22px] bg-white/[0.07] p-2.5 shadow-2xl"
        style={{ touchAction: "none" }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="grid grid-cols-4 gap-2.5">
          {grid.map((row, r) =>
            row.map((v, c) => {
              const key = `${r}:${c}`;
              const isNew = v !== 0 && !mergedKeys.has(key);
              return (
                <div
                  key={key}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-[14px] text-2xl font-extrabold tabular-nums sm:text-3xl",
                    v !== 0 && "game-tile-in",
                    mergedKeys.has(key) && "game-tile-merge",
                    v === 0 && "bg-white/[0.06]",
                  )}
                  style={v !== 0 ? undefined : undefined}
                >
                  {v !== 0 && (
                    <span
                      className={cn("flex h-full w-full items-center justify-center rounded-[14px]", isNew && "game-tile-in", mergedKeys.has(key) && "game-tile-merge")}
                      style={{
                        background: TILE_STYLE[v]?.bg ?? "#17b890",
                        color: TILE_STYLE[v]?.fg ?? "#fff",
                        boxShadow: TILE_STYLE[v]?.glow ? "0 0 18px rgba(23,184,144,0.55)" : undefined,
                      }}
                    >
                      {v}
                    </span>
                  )}
                </div>
              );
            }),
          )}
        </div>

        {(over || won) && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-[22px] bg-black/70 text-center backdrop-blur-[2px]">
            <p className="text-2xl font-extrabold">{over ? "Ходов больше нет" : "Плитка 2048 собрана!"}</p>
            <p className="text-5xl font-extrabold tracking-tight">{score}</p>
            <p className="text-sm font-semibold text-white/60">Рекорд: {rec.best}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={newGame}
                className="rounded-full bg-white px-6 py-3 text-sm font-extrabold text-black shadow-xl transition hover:bg-white/90 active:scale-95"
              >
                Новая игра
              </button>
              {won && !over && (
                <button
                  type="button"
                  onClick={() => setWon(false)}
                  className="rounded-full bg-white/15 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-white/25 active:scale-95"
                >
                  Продолжить
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* экранные стрелки для тех, кому неудобно свайпать */}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {(["left", "up", "down", "right"] as Dir[]).map((d) => (
          <button
            key={d}
            type="button"
            aria-label={d}
            onClick={() => doMove(d)}
            className="flex h-12 items-center justify-center rounded-2xl bg-white/[0.08] text-xl font-extrabold transition hover:bg-white/[0.16] active:scale-95"
          >
            {d === "left" ? (
              <ArrowLeft className="h-6 w-6" strokeWidth={2.6} aria-hidden />
            ) : d === "right" ? (
              <ArrowRight className="h-6 w-6" strokeWidth={2.6} aria-hidden />
            ) : d === "up" ? (
              <ArrowUp className="h-6 w-6" strokeWidth={2.6} aria-hidden />
            ) : (
              <ArrowDown className="h-6 w-6" strokeWidth={2.6} aria-hidden />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
