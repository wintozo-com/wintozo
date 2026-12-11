import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Palette, RotateCcw, Trophy, Volume2, VolumeX } from "lucide-react";
import { cn } from "../../../../../utils/cn";
import { gameStorageKey } from "./games";

/* ================= темы ================= */

interface BlastTheme {
  id: string;
  name: string;
  board: string;
  empty: string;
  colors: string[];
}

const THEMES: BlastTheme[] = [
  {
    id: "classic",
    name: "Классика",
    board: "rgba(255,255,255,0.07)",
    empty: "rgba(255,255,255,0.09)",
    colors: ["#f43f5e", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#06b6d4"],
  },
  {
    id: "ocean",
    name: "Океан",
    board: "rgba(125,211,252,0.10)",
    empty: "rgba(125,211,252,0.15)",
    colors: ["#06b6d4", "#0ea5e9", "#2dd4bf", "#38bdf8", "#34d399", "#818cf8"],
  },
  {
    id: "sunset",
    name: "Закат",
    board: "rgba(255,255,255,0.08)",
    empty: "rgba(255,255,255,0.10)",
    colors: ["#f97316", "#ec4899", "#f43f5e", "#fb923c", "#facc15", "#e879f9"],
  },
  {
    id: "neon",
    name: "Неон",
    board: "rgba(255,255,255,0.06)",
    empty: "rgba(255,255,255,0.08)",
    colors: ["#00e5ff", "#76ff03", "#ff4081", "#8d6bff", "#ffea00", "#00e676"],
  },
  {
    id: "mono",
    name: "Монохром",
    board: "rgba(255,255,255,0.07)",
    empty: "rgba(255,255,255,0.11)",
    colors: ["#e5e7eb", "#9ca3af", "#f9fafb", "#6b7280", "#d1d5db", "#a1a1aa"],
  },
];

/* ================= фигуры (взвешенная генерация) ================= */

type Cell = readonly [number, number];
type Shape = Cell[];

const WEIGHTED_SHAPES: { cells: Shape; weight: number }[] = [
  { cells: [[0, 0]], weight: 2 },
  { cells: [[0, 0], [0, 1]], weight: 7 },
  { cells: [[0, 0], [0, 1], [0, 2]], weight: 10 },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], weight: 7 },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], weight: 4 },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], weight: 11 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], weight: 2 },
  { cells: [[0, 0], [0, 1], [1, 0]], weight: 8 },
  { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], weight: 8 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 2]], weight: 8 },
  { cells: [[0, 0], [0, 1], [1, 1], [2, 1]], weight: 8 },
  { cells: [[0, 0], [1, 0], [1, 1], [1, 2]], weight: 8 },
  { cells: [[0, 1], [1, 0], [1, 1], [1, 2]], weight: 6 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]], weight: 6 },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], weight: 6 },
  { cells: [[0, 0], [0, 1], [1, 1], [1, 2]], weight: 6 },
  { cells: [[0, 0], [1, 0], [1, 1]], weight: 8 },
];

function normalize(cells: Shape): Shape {
  const minR = Math.min(...cells.map((c) => c[0]));
  const minC = Math.min(...cells.map((c) => c[1]));
  return cells.map(([r, c]) => [r - minR, c - minC] as Cell);
}
function rotate(cells: Shape): Shape {
  return normalize(cells.map(([r, c]) => [c, -r] as Cell));
}
function flip(cells: Shape): Shape {
  return normalize(cells.map(([r, c]) => [r, -c] as Cell));
}
function randomShape(): Shape {
  const total = WEIGHTED_SHAPES.reduce((s, w) => s + w.weight, 0);
  let roll = Math.random() * total;
  let s = WEIGHTED_SHAPES[0].cells;
  for (const w of WEIGHTED_SHAPES) {
    roll -= w.weight;
    if (roll <= 0) {
      s = w.cells;
      break;
    }
  }
  if (Math.random() < 0.5) s = flip(s);
  const turns = Math.floor(Math.random() * 4);
  for (let i = 0; i < turns; i++) s = rotate(s);
  return s;
}

interface Piece {
  id: number;
  cells: Shape;
  color: number;
}
let pieceSeq = 1;
function randomPiece(colorCount: number): Piece {
  return { id: pieceSeq++, cells: randomShape(), color: Math.floor(Math.random() * colorCount) };
}

/* ================= рекорды (формат прежний — старые рекорды сохраняются) ================= */

interface BlastRecords {
  best: number;
  games: number;
  bestCombo: number;
  bestLines: number;
}
type RecordsMap = Record<string, BlastRecords>;
const emptyRecord = (): BlastRecords => ({ best: 0, games: 0, bestCombo: 0, bestLines: 0 });

function loadRecords(userId: string | null): RecordsMap {
  try {
    const raw = localStorage.getItem(gameStorageKey(userId, "blockblast"));
    const parsed = raw ? (JSON.parse(raw) as RecordsMap) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function saveRecords(userId: string | null, records: RecordsMap): void {
  try {
    localStorage.setItem(gameStorageKey(userId, "blockblast"), JSON.stringify(records));
  } catch {
    /* нет места */
  }
}
/** Лучший результат по всем темам — для меню игр. */
export function getBlockBlastBest(userId: string | null): number {
  return Object.values(loadRecords(userId)).reduce((m, r) => Math.max(m, r.best || 0), 0);
}

/* ================= поле ================= */

const SIZE = 8;
const GAP = 4;
type Board = (number | null)[][];

const emptyBoard = (): Board => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

function canPlace(board: Board, cells: Shape, originR: number, originC: number): boolean {
  return cells.every(([dr, dc]) => {
    const r = originR + dr;
    const c = originC + dc;
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r][c] === null;
  });
}
function fitsAnywhere(board: Board, piece: Piece): boolean {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) if (canPlace(board, piece.cells, r, c)) return true;
  return false;
}
function shapeSize(cells: Shape) {
  return {
    rows: Math.max(...cells.map((c) => c[0])) + 1,
    cols: Math.max(...cells.map((c) => c[1])) + 1,
  };
}
/** Полные строки/столбцы на доске после установки фигуры. */
function findFullLines(board: Board): { rows: number[]; cols: number[] } {
  const rows = board.map((row, i) => (row.every((v) => v !== null) ? i : -1)).filter((i) => i >= 0);
  const cols: number[] = [];
  for (let c = 0; c < SIZE; c++) if (board.every((row) => row[c] !== null)) cols.push(c);
  return { rows, cols };
}
function boardWith(piece: Piece, originR: number, originC: number, board: Board): Board {
  const next = board.map((row) => [...row]);
  piece.cells.forEach(([dr, dc]) => {
    next[originR + dr][originC + dc] = piece.color;
  });
  return next;
}
/** Насколько щедрый лоток: хотя бы одна фигура обязана влезать на текущую доску. */
function refillTray(board: Board, colorCount: number): Piece[] {
  for (let attempt = 0; attempt < 40; attempt++) {
    const trio = [randomPiece(colorCount), randomPiece(colorCount), randomPiece(colorCount)];
    if (trio.some((p) => fitsAnywhere(board, p))) return trio;
  }
  // крайняя милость: маленькие фигуры, которые влезут почти всегда
  const mercy: Shape[] = [[[0, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0]]];
  return mercy.map((cells) => ({
    id: pieceSeq++,
    cells,
    color: Math.floor(Math.random() * colorCount),
  }));
}

/* ================= звук (крошечный синтезатор, без файлов) ================= */

function useBlastSound(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  return useCallback(
    (kind: "place" | "clear" | "bad" | "over" | "record", lines = 0) => {
      if (!enabled) return;
      try {
        ctxRef.current ??= new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        const ctx = ctxRef.current;
        if (ctx.state === "suspended") void ctx.resume();
        const tone = (freq: number, delay: number, dur = 0.09, vol = 0.06) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = freq;
          const t = ctx.currentTime + delay;
          gain.gain.setValueAtTime(vol, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        };
        if (kind === "place") tone(240, 0);
        else if (kind === "bad") tone(120, 0, 0.12, 0.05);
        else if (kind === "clear") {
          const base = [440, 554, 659, 880];
          const n = Math.min(4, 1 + lines);
          for (let i = 0; i < n; i++) tone(base[i], i * 0.06, 0.12, 0.07);
        } else if (kind === "record") {
          [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.16, 0.07));
        } else {
          [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.11, 0.16, 0.06));
        }
      } catch {
        /* звук необязателен */
      }
    },
    [enabled],
  );
}

/* ================= компонент ================= */

interface Props {
  userId: string | null;
}

interface DragPreview {
  origin: { r: number; c: number } | null;
  valid: boolean;
  clearKeys: Set<string>;
  gain: number;
}

export default function BlockBlast({ userId }: Props) {
  const [themeId, setThemeId] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(gameStorageKey(userId, "blockblast_theme"));
      return THEMES.some((t) => t.id === raw) ? (raw as string) : THEMES[0].id;
    } catch {
      return THEMES[0].id;
    }
  });
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  const [soundOn, setSoundOn] = useState(() => {
    try {
      return localStorage.getItem(gameStorageKey(userId, "blockblast_sound")) !== "0";
    } catch {
      return true;
    }
  });
  const playSound = useBlastSound(soundOn);

  const [board, setBoard] = useState<Board>(emptyBoard);
  const [tray, setTray] = useState<(Piece | null)[]>(() => refillTray(emptyBoard(), theme.colors.length));
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestComboRun, setBestComboRun] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [isRecord, setIsRecord] = useState(false);
  const [lastGain, setLastGain] = useState<number | null>(null);
  const [busy, setBusy] = useState(false); // идёт анимация очистки
  const [clearingKeys, setClearingKeys] = useState<Set<string>>(new Set());
  const [placedKeys, setPlacedKeys] = useState<Set<string>>(new Set());

  const [records, setRecords] = useState<RecordsMap>(() => loadRecords(userId));
  const recordsRef = useRef(records);
  const record = records[theme.id] ?? emptyRecord();

  const gridRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef(tray);
  trayRef.current = tray;
  const boardRefState = useRef(board);
  boardRefState.current = board;
  const countedRef = useRef(false);
  const commitTimer = useRef<number | null>(null);
  const [cellPx, setCellPx] = useState(40);

  /* точный размер клетки по фактической сетке (без padding родителя) */
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setCellPx((w - GAP * (SIZE - 1)) / SIZE);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const updateRecord = useCallback(
    (mutator: (prev: BlastRecords) => BlastRecords) => {
      const next = {
        ...recordsRef.current,
        [theme.id]: mutator(recordsRef.current[theme.id] ?? emptyRecord()),
      };
      recordsRef.current = next;
      setRecords(next);
      saveRecords(userId, next);
    },
    [theme.id, userId],
  );

  useEffect(() => {
    try {
      localStorage.setItem(gameStorageKey(userId, "blockblast_theme"), themeId);
    } catch {
      /* no-op */
    }
  }, [themeId, userId]);

  useEffect(() => {
    try {
      localStorage.setItem(gameStorageKey(userId, "blockblast_sound"), soundOn ? "1" : "0");
    } catch {
      /* no-op */
    }
  }, [soundOn, userId]);

  /* всплывающий прирост очков */
  useEffect(() => {
    if (lastGain === null) return;
    const t = window.setTimeout(() => setLastGain(null), 1100);
    return () => window.clearTimeout(t);
  }, [lastGain]);

  useEffect(
    () => () => {
      if (commitTimer.current) window.clearTimeout(commitTimer.current);
    },
    [],
  );

  const newGame = useCallback(() => {
    if (commitTimer.current) window.clearTimeout(commitTimer.current);
    const fresh = emptyBoard();
    setBoard(fresh);
    setTray(refillTray(fresh, theme.colors.length));
    setScore(0);
    setLines(0);
    setCombo(0);
    setBestComboRun(0);
    setGameOver(false);
    setIsRecord(false);
    setLastGain(null);
    setBusy(false);
    setClearingKeys(new Set());
    setPlacedKeys(new Set());
    setSelectedId(null);
    setDrag(null);
    countedRef.current = false;
  }, [theme.colors.length]);

  /* проигрыш: ни одна оставшаяся фигура не помещается */
  useEffect(() => {
    if (gameOver || busy) return;
    const left = tray.filter(Boolean) as Piece[];
    if (!left.length) return;
    if (!left.some((p) => fitsAnywhere(board, p))) {
      setGameOver(true);
      const scoreNow = score;
      setIsRecord(scoreNow > 0 && scoreNow >= (recordsRef.current[theme.id]?.best ?? 0));
      playSound(scoreNow >= (recordsRef.current[theme.id]?.best ?? 0) && scoreNow > 0 ? "record" : "over");
      if (!countedRef.current) {
        countedRef.current = true;
        updateRecord((prev) => ({
          ...prev,
          games: prev.games + 1,
          bestCombo: Math.max(prev.bestCombo, bestComboRun),
          bestLines: Math.max(prev.bestLines, lines),
        }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, tray, gameOver, busy]);

  /** Очки за установку: клетки + линии + серия ходов с очисткой подряд. */
  const calcGain = useCallback(
    (cellCount: number, clearedLines: number, nextCombo: number) =>
      cellCount +
      clearedLines * 10 +
      (clearedLines > 1 ? (clearedLines - 1) * 15 : 0) +
      (nextCombo > 1 ? (nextCombo - 1) * 10 : 0),
    [],
  );

  const placePiece = useCallback(
    (piece: Piece, originR: number, originC: number) => {
      if (busy) return false;
      const current = boardRefState.current;
      if (!canPlace(current, piece.cells, originR, originC)) {
        playSound("bad");
        return false;
      }
      const placed = boardWith(piece, originR, originC, current);
      const { rows, cols } = findFullLines(placed);
      const clearedLines = rows.length + cols.length;
      const nextCombo = clearedLines > 0 ? combo + 1 : 0;
      const gained = calcGain(piece.cells.length, clearedLines, nextCombo);

      const placedKeySet = new Set(
        piece.cells.map(([dr, dc]) => `${originR + dr}:${originC + dc}`),
      );
      setPlacedKeys(placedKeySet);
      setCombo(nextCombo);
      if (nextCombo > bestComboRun) setBestComboRun(nextCombo);
      setSelectedId(null);

      const finish = (finalBoard: Board) => {
        setBoard(finalBoard);
        setScore((s) => {
          const total = s + gained;
          if (total > (recordsRef.current[theme.id]?.best ?? 0)) {
            updateRecord((prev) => ({ ...prev, best: total }));
          }
          return total;
        });
        setLastGain(gained);
        if (clearedLines > 0) setLines((l) => l + clearedLines);
        setTray((prev) => {
          const updated = prev.map((p) => (p?.id === piece.id ? null : p));
          if (updated.every((p) => p === null)) return refillTray(finalBoard, theme.colors.length);
          return updated;
        });
        setBusy(false);
      };

      if (clearedLines > 0) {
        // сначала вспышка очищаемых клеток, потом они исчезают
        const keys = new Set<string>();
        rows.forEach((r) => placed[r].forEach((_, c) => keys.add(`${r}:${c}`)));
        cols.forEach((c) => placed.forEach((_, r) => keys.add(`${r}:${c}`)));
        setBoard(placed);
        setClearingKeys(keys);
        setBusy(true);
        playSound("clear", clearedLines);
        const cleaned = placed.map((row) => [...row]);
        rows.forEach((r) => cleaned[r].fill(null));
        cols.forEach((c) =>
          cleaned.forEach((row) => {
            row[c] = null;
          }),
        );
        commitTimer.current = window.setTimeout(() => {
          setClearingKeys(new Set());
          finish(cleaned);
        }, 240);
      } else {
        playSound("place");
        finish(placed);
      }
      return true;
    },
    [busy, combo, bestComboRun, calcGain, playSound, theme.colors.length, theme.id, updateRecord],
  );

  /* ---------- перетаскивание: фигура летит за пальцем, призрак — точно под ней ---------- */

  interface DragState {
    pieceId: number;
    x: number;
    y: number;
    lift: number;
    preview: DragPreview;
  }
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;

  const emptyPreview = (): DragPreview => ({
    origin: null,
    valid: false,
    clearKeys: new Set(),
    gain: 0,
  });

  const previewFor = useCallback(
    (piece: Piece, x: number, y: number, lift: number): DragPreview => {
      const el = gridRef.current;
      if (!el) return emptyPreview();
      const rect = el.getBoundingClientRect();
      const step = cellPx + GAP;
      const { rows, cols } = shapeSize(piece.cells);
      const floatLeft = x - (cols * cellPx + (cols - 1) * GAP) / 2;
      const floatTop = y - (rows * cellPx + (rows - 1) * GAP) / 2 - lift;
      const c = Math.round((floatLeft - rect.left) / step);
      const r = Math.round((floatTop - rect.top) / step);
      const valid = canPlace(boardRefState.current, piece.cells, r, c);
      if (!valid) return { origin: { r, c }, valid: false, clearKeys: new Set(), gain: 0 };
      const placed = boardWith(piece, r, c, boardRefState.current);
      const { rows: fr, cols: fc } = findFullLines(placed);
      const keys = new Set<string>();
      fr.forEach((row) => placed[row].forEach((_, cc) => keys.add(`${row}:${cc}`)));
      fc.forEach((col) => placed.forEach((_, rr) => keys.add(`${rr}:${col}`)));
      const nextCombo = fr.length + fc.length > 0 ? combo + 1 : 0;
      return {
        origin: { r, c },
        valid: true,
        clearKeys: keys,
        gain: calcGain(piece.cells.length, fr.length + fc.length, nextCombo),
      };
    },
    [cellPx, calcGain, combo],
  );

  const onPiecePointerDown = (piece: Piece) => (e: React.PointerEvent) => {
    if (gameOver || busy) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setSelectedId(piece.id);
    const lift = e.pointerType === "touch" ? 72 : 0;
    setDrag({
      pieceId: piece.id,
      x: e.clientX,
      y: e.clientY,
      lift,
      preview: previewFor(piece, e.clientX, e.clientY, lift),
    });
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      const piece = trayRef.current.find((p) => p?.id === d?.pieceId);
      if (!piece || !d) return;
      setDrag({
        pieceId: piece.id,
        x: e.clientX,
        y: e.clientY,
        lift: d.lift,
        preview: previewFor(piece, e.clientX, e.clientY, d.lift),
      });
    };
    const up = () => {
      const d = dragRef.current;
      const piece = trayRef.current.find((p) => p?.id === d?.pieceId);
      if (d && piece && d.preview.origin && d.preview.valid) {
        placePiece(piece, d.preview.origin.r, d.preview.origin.c);
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null, previewFor, placePiece]);

  /* клик по полю при выбранной фигуре (запасной вариант управления) */
  const onBoardClick = (e: React.MouseEvent) => {
    if (gameOver || busy || !selectedId) return;
    const piece = tray.find((p) => p?.id === selectedId);
    const el = gridRef.current;
    if (!piece || !el) return;
    const rect = el.getBoundingClientRect();
    const step = cellPx + GAP;
    const { rows, cols } = shapeSize(piece.cells);
    const c = Math.round((e.clientX - rect.left) / step - cols / 2);
    const r = Math.round((e.clientY - rect.top) / step - rows / 2);
    placePiece(piece, r, c);
  };

  const ghostKeys = useMemo(() => {
    const set = new Set<string>();
    const piece = drag ? tray.find((p) => p?.id === drag.pieceId) : null;
    if (piece && drag?.preview.origin) {
      piece.cells.forEach(([dr, dc]) =>
        set.add(`${drag.preview.origin!.r + dr}:${drag.preview.origin!.c + dc}`),
      );
    }
    return set;
  }, [drag, tray]);

  const dragPiece = drag ? (tray.find((p) => p?.id === drag.pieceId) ?? null) : null;
  const dragValid = drag?.preview.valid ?? false;
  const dragGain = drag?.preview.gain ?? 0;
  const dragLines = drag ? drag.preview.clearKeys.size : 0;

  /* фигура заданной клеткой: в лотке — ужатая под слот, в полёте — ровно как на поле */
  const renderMini = (piece: Piece, cell: number, gapPx = 2) => {
    const { rows, cols } = shapeSize(piece.cells);
    const grid = Array.from({ length: rows }, () => Array(cols).fill(false) as boolean[]);
    piece.cells.forEach(([r, c]) => {
      grid[r][c] = true;
    });
    return (
      <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gap: gapPx }}>
        {grid.flatMap((row, r) =>
          row.map((on, c) => (
            <span
              key={`${r}-${c}`}
              className="rounded-[4px]"
              style={{
                width: cell,
                height: cell,
                background: on ? theme.colors[piece.color] : "transparent",
                boxShadow: on ? "inset 0 -2px 0 rgba(0,0,0,0.25)" : undefined,
              }}
            />
          )),
        )}
      </div>
    );
  };

  const fitsMap = useMemo(() => {
    const map = new Map<number, boolean>();
    tray.forEach((p) => {
      if (p) map.set(p.id, fitsAnywhere(board, p));
    });
    return map;
  }, [tray, board]);

  return (
    <div className="mx-auto w-full max-w-[420px] select-none" style={{ color: "#fff" }}>
      {/* верхняя панель */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">Счёт</p>
          <div className="relative flex items-baseline gap-2">
            <p className="text-4xl font-extrabold tracking-tight tabular-nums">{score}</p>
            {lastGain !== null && (
              <span className="game-pop-gain absolute left-full ml-2 text-base font-extrabold text-amber-300">
                +{lastGain}
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-white/55">
            Линий за игру: {lines}
            {combo > 1 && (
              <span className="game-combo-pulse ml-2 inline-block text-amber-300">Комбо ×{combo}</span>
            )}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold">
            <Trophy className="h-4 w-4 text-amber-300" strokeWidth={2.2} />
            Рекорд: {record.best}
          </div>
          <p className="text-[11px] font-medium text-white/45">
            Игр: {record.games}
            {record.bestCombo > 0 && ` · лучшее комбо ×${record.bestCombo}`}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              aria-label={soundOn ? "Выключить звук" : "Включить звук"}
              className="flex items-center rounded-full bg-white/10 px-2.5 py-1.5 transition hover:bg-white/20 active:scale-95"
            >
              {soundOn ? (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden />
              )}
            </button>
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
      </div>

      {/* переключатель тем */}
      <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
        <Palette className="h-4 w-4 shrink-0 text-white/50" strokeWidth={2.2} aria-hidden />
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setThemeId(t.id)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-95",
              t.id === themeId ? "bg-white text-black" : "bg-white/10 text-white/75 hover:bg-white/20",
            )}
          >
            <span className="flex -space-x-1" aria-hidden>
              {t.colors.slice(0, 3).map((col) => (
                <span key={col} className="h-2.5 w-2.5 rounded-full ring-1 ring-black/30" style={{ background: col }} />
              ))}
            </span>
            {t.name}
          </button>
        ))}
      </div>

      {/* предварительный результат установки */}
      <div className="mt-2 flex h-6 items-center justify-center">
        {drag && dragValid ? (
          <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-black">
            +{dragGain}
            {dragLines > 0 ? " · линия очистится!" : ""}
          </span>
        ) : drag ? (
          <span className="text-xs font-semibold text-white/40">Сюда фигура не встанет</span>
        ) : null}
      </div>

      {/* игровое поле */}
      <div
        className="relative mx-auto w-full rounded-[22px] p-2 shadow-2xl"
        style={{ background: theme.board, touchAction: "none" }}
        onClick={onBoardClick}
      >
        <div
          ref={gridRef}
          className="grid aspect-square w-full"
          style={{
            gridTemplateColumns: `repeat(${SIZE}, 1fr)`,
            gridTemplateRows: `repeat(${SIZE}, 1fr)`,
            gap: GAP,
          }}
        >
          {board.map((row, r) =>
            row.map((v, c) => {
              const key = `${r}:${c}`;
              const isGhost = ghostKeys.has(key);
              const isClearing = clearingKeys.has(key);
              const isPreviewClear = dragValid && drag?.preview.clearKeys.has(key);
              const ghostColor = isGhost && dragPiece ? theme.colors[dragPiece.color] : null;
              return (
                <div
                  key={key}
                  className={cn(
                    "rounded-[7px]",
                    isClearing && "game-cell-clearing",
                    !isClearing && placedKeys.has(key) && v !== null && "game-cell-pop",
                  )}
                  style={{
                    background: v !== null ? theme.colors[v] : ghostColor ?? theme.empty,
                    boxShadow:
                      v !== null
                        ? isPreviewClear
                          ? "inset 0 0 0 2px rgba(255,255,255,0.9), inset 0 -3px 0 rgba(0,0,0,0.25)"
                          : "inset 0 -3px 0 rgba(0,0,0,0.25), inset 0 2px 0 rgba(255,255,255,0.25)"
                        : dragValid && isGhost
                          ? "inset 0 0 0 2px rgba(255,255,255,0.65)"
                          : drag && isGhost
                            ? "inset 0 0 0 2px rgba(244,63,94,0.7)"
                            : undefined,
                    opacity: isGhost && v === null ? 0.8 : 1,
                    filter: isPreviewClear ? "brightness(1.35)" : undefined,
                  }}
                />
              );
            }),
          )}
        </div>

        <div
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center rounded-[22px] bg-black/70 text-center backdrop-blur-[2px] transition-opacity duration-300",
            gameOver ? "opacity-100" : "opacity-0",
          )}
          aria-hidden={!gameOver}
        >
          {gameOver && (
            <div className="flex flex-col items-center gap-2 px-6">
              <p className="text-2xl font-extrabold">Игра окончена</p>
              <p className="text-5xl font-extrabold tracking-tight">{score}</p>
              {isRecord ? (
                <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-black">
                  Новый рекорд темы «{theme.name}»
                </span>
              ) : (
                <p className="text-sm font-semibold text-white/60">
                  Рекорд темы «{theme.name}»: {record.best}
                </p>
              )}
              <p className="text-xs font-medium text-white/50">
                Линий очищено: {lines} · лучшее комбо: ×{Math.max(bestComboRun, record.bestCombo)}
              </p>
              <button
                type="button"
                onClick={newGame}
                className="mt-3 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-black shadow-xl transition hover:bg-white/90 active:scale-95"
              >
                Играть ещё
              </button>
            </div>
          )}
        </div>
      </div>

      {/* лоток с фигурами */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        {tray.map((piece, i) => {
          const fits = piece ? (fitsMap.get(piece.id) ?? true) : false;
          return (
            <div
              key={piece?.id ?? `empty-${i}`}
              className={cn(
                "flex h-[96px] items-center justify-center rounded-[20px] transition",
                piece && selectedId === piece.id && !drag
                  ? "bg-white/15 ring-2 ring-white/60"
                  : "bg-white/[0.06]",
                piece && drag?.pieceId === piece.id && "opacity-30",
              )}
            >
              {piece && (
                <button
                  type="button"
                  aria-label="Фигура"
                  onPointerDown={onPiecePointerDown(piece)}
                  className={cn("cursor-grab touch-none p-2 active:cursor-grabbing", !fits && "opacity-35 saturate-0")}
                  style={{ WebkitTapHighlightColor: "transparent" }}
                >
                  {renderMini(
                    piece,
                    Math.max(
                      11,
                      Math.min(26, Math.floor(84 / Math.max(...Object.values(shapeSize(piece.cells))))),
                    ),
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed font-medium text-white/45">
        Тяните фигуру на поле: призрак покажет, куда она встанет, а подсвеченные
        линии вот-вот очистятся. Притухшие фигуры уже никуда не помещаются.
      </p>

      {/* Перетаскиваемая фигура — порталом прямо в body: иначе предок с
          transform/backdrop-filter (анимация открытия чата, темы You/Glass)
          становится containing block для position:fixed, и фигура уезжает
          в угол экрана, хотя призрак на поле остаётся на месте. */}
      {drag &&
        dragPiece &&
        (() => {
          const { rows, cols } = shapeSize(dragPiece.cells);
          const pieceW = cols * cellPx + (cols - 1) * GAP;
          const pieceH = rows * cellPx + (rows - 1) * GAP;
          const left = drag.x - pieceW / 2;
          const top = drag.y - pieceH / 2 - drag.lift;
          return createPortal(
            <div
              className="pointer-events-none fixed top-0 left-0 z-[9999]"
              style={{
                transform: `translate3d(${left}px, ${top}px, 0)`,
                willChange: "transform",
              }}
            >
              {renderMini(dragPiece, Math.max(14, Math.round(cellPx)), GAP)}
            </div>,
            document.body,
          );
        })()}
    </div>
  );
}
