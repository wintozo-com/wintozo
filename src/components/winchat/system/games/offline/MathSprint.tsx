import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Flame, RotateCcw, Timer, Trophy, X } from "lucide-react";
import { cn } from "../../../../../utils/cn";
import { loadGameJson, saveGameJson } from "./games";

/* ================= математический спринт: 45 секунд ================= */

const ROUND_SEC = 45;

interface Task {
  text: string;
  answer: number;
  options: number[];
}

interface SprintRec {
  best: number;
  bestStreak: number;
  rounds: number;
}
const defaultRec = (): SprintRec => ({ best: 0, bestStreak: 0, rounds: 0 });

export function getMathBest(userId: string | null): string {
  const r = loadGameJson(userId, "math", defaultRec());
  return r.best > 0 ? `Рекорд: ${r.best} очков` : "Рекорда пока нет";
}

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Сложность растёт со streak: сначала +, потом − и ×. */
function makeTask(streak: number): Task {
  const tier = streak >= 12 ? 3 : streak >= 6 ? 2 : streak >= 3 ? 1 : 0;
  let a = 0;
  let b = 0;
  let answer = 0;
  let sym = "+";
  const kind = tier === 0 ? 0 : randInt(0, tier === 3 ? 2 : 1);
  if (kind === 0) {
    a = randInt(2, tier === 0 ? 20 : 60);
    b = randInt(2, tier === 0 ? 15 : 45);
    answer = a + b;
    sym = "+";
  } else if (kind === 1) {
    a = randInt(10, tier === 3 ? 99 : 60);
    b = randInt(2, a - 1);
    answer = a - b;
    sym = "−";
  } else {
    a = randInt(3, 12);
    b = randInt(3, 12);
    answer = a * b;
    sym = "×";
  }
  const options = new Set<number>([answer]);
  while (options.size < 4) {
    const delta = [1, -1, 2, -2, 10, -10, 5][randInt(0, 6)];
    const v = answer + delta;
    if (v >= 0) options.add(v);
  }
  return {
    text: `${a} ${sym} ${b} = ?`,
    answer,
    options: [...options].sort(() => Math.random() - 0.5),
  };
}

interface Props {
  userId: string | null;
}

type Phase = "idle" | "playing" | "over";

export default function MathSprint({ userId }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [task, setTask] = useState<Task>(() => makeTask(0));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreakRun, setBestStreakRun] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SEC);
  const [picked, setPicked] = useState<number | null>(null);
  const [rec, setRec] = useState<SprintRec>(() => loadGameJson(userId, "math", defaultRec()));
  const lockRef = useRef(false);
  const stateRef = useRef({ score, streak, bestStreakRun, answered });
  stateRef.current = { score, streak, bestStreakRun, answered };

  const finish = useCallback(() => {
    const s = stateRef.current;
    setPhase("over");
    setRec((prev) => {
      const next: SprintRec = {
        best: Math.max(prev.best, s.score),
        bestStreak: Math.max(prev.bestStreak, s.bestStreakRun),
        rounds: prev.rounds + 1,
      };
      saveGameJson(userId, "math", next);
      return next;
    });
  }, [userId]);

  useEffect(() => {
    if (phase !== "playing") return;
    const t = window.setInterval(() => {
      setTimeLeft((v) => {
        if (v <= 0.1) {
          window.clearInterval(t);
          finish();
          return 0;
        }
        return Math.round((v - 0.1) * 10) / 10;
      });
    }, 100);
    return () => window.clearInterval(t);
  }, [phase, finish]);

  const start = () => {
    setTask(makeTask(0));
    setScore(0);
    setStreak(0);
    setBestStreakRun(0);
    setAnswered(0);
    setTimeLeft(ROUND_SEC);
    setPicked(null);
    lockRef.current = false;
    setPhase("playing");
  };

  const answer = (value: number) => {
    if (phase !== "playing" || lockRef.current) return;
    lockRef.current = true;
    setPicked(value);
    const correct = value === task.answer;
    if (correct) {
      const newStreak = streak + 1;
      const mult = newStreak >= 10 ? 3 : newStreak >= 5 ? 2 : 1;
      setScore((s) => s + 10 * mult);
      setStreak(newStreak);
      setBestStreakRun((b) => Math.max(b, newStreak));
      setAnswered((n) => n + 1);
    } else {
      setStreak(0);
    }
    window.setTimeout(() => {
      setPicked(null);
      setTask(makeTask(correct ? streak + 1 : 0));
      lockRef.current = false;
    }, 260);
  };

  const mult = streak >= 10 ? 3 : streak >= 5 ? 2 : 1;

  return (
    <div className="mx-auto w-full max-w-[420px] select-none" style={{ color: "#fff" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">Счёт</p>
          <p className="text-4xl font-extrabold tracking-tight tabular-nums">{score}</p>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-white/55">
            <Flame className={cn("h-3.5 w-3.5", streak >= 3 ? "text-orange-400" : "text-white/40")} strokeWidth={2.4} aria-hidden />
            Серия: {streak}
            {mult > 1 && <span className="text-amber-300">· очки ×{mult}</span>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold tabular-nums",
              timeLeft <= 10 && phase === "playing" ? "bg-red-500/25 text-red-200" : "bg-white/10",
            )}
          >
            <Timer className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            {Math.ceil(timeLeft)} сек
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold">
            <Trophy className="h-3.5 w-3.5 text-amber-300" strokeWidth={2.2} />
            Рекорд: {rec.best}
          </div>
        </div>
      </div>

      {/* полоса времени */}
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-100 ease-linear",
            timeLeft <= 10 ? "bg-red-400" : "bg-gradient-to-r from-sky-400 to-emerald-400",
          )}
          style={{ width: `${(timeLeft / ROUND_SEC) * 100}%` }}
        />
      </div>

      <div className="relative mt-4">
        <div className="flex min-h-[110px] flex-col items-center justify-center rounded-[26px] bg-white/[0.07] px-4 py-6 ring-1 ring-white/[0.06]">
          <p className="text-5xl font-extrabold tracking-tight tabular-nums">{task.text}</p>
          <p className="mt-2 text-xs font-semibold text-white/50">
            Верных ответов: {answered}
            {phase === "playing" && streak >= 3 && " · сложность растёт с серией!"}
          </p>
        </div>

        {phase !== "playing" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-[26px] bg-black/70 px-6 text-center backdrop-blur-[2px]">
            {phase === "over" ? (
              <>
                <p className="text-2xl font-extrabold">Время вышло!</p>
                <p className="text-5xl font-extrabold tracking-tight">{score}</p>
                <p className="text-sm font-semibold text-white/60">
                  Верных: {answered} · лучшая серия: {bestStreakRun} · рекорд: {rec.best}
                </p>
              </>
            ) : (
              <>
                <p className="text-xl font-extrabold">Математический спринт</p>
                <p className="max-w-[280px] text-sm font-medium text-white/60">
                  За {ROUND_SEC} секунд отвечайте на примеры как можно быстрее.
                  Серия из 5 верных удваивает очки, из 10 — утраивает.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={start}
              className="mt-3 flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-black shadow-xl transition hover:bg-white/90 active:scale-95"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={2.6} aria-hidden />
              {phase === "over" ? "Ещё раунд" : "Старт"}
            </button>
          </div>
        )}
      </div>

      {/* варианты ответа */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {task.options.map((opt) => {
          const isPicked = picked === opt;
          const isRight = opt === task.answer;
          return (
            <button
              key={opt}
              type="button"
              disabled={phase !== "playing"}
              onClick={() => answer(opt)}
              className={cn(
                "flex h-16 items-center justify-center gap-2 rounded-[20px] text-2xl font-extrabold tabular-nums transition active:scale-95",
                isPicked && isRight && "bg-emerald-400 text-black",
                isPicked && !isRight && "bg-red-500 text-white",
                !isPicked && "bg-white/[0.08] hover:bg-white/[0.16]",
                phase !== "playing" && "opacity-60",
              )}
            >
              {isPicked && isRight && <Check className="h-5 w-5" strokeWidth={3} aria-hidden />}
              {isPicked && !isRight && <X className="h-5 w-5" strokeWidth={3} aria-hidden />}
              {opt}
            </button>
          );
        })}
      </div>

      <p className="mt-4 text-center text-xs font-medium text-white/45">
        Ошибка не заканчивается раунд — просто сбрасывает серию. Удачи!
      </p>
    </div>
  );
}
