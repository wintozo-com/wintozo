/**
 * Логи, относящиеся только к звонкам.
 *
 * В отличие от общего devLog, здесь Store только короткие строки на английском
 * без времени и уровня — их можно показывать крупным текстом поверх звонка.
 */

const MAX_LINES = 500;

let lines: string[] = [];
const listeners = new Set<() => void>();

/** Добавить строку в лог звонков. */
export function pushCallLog(message: string): void {
  const text = String(message ?? "").replace(/\s+/g, " ").trim();
  if (!text) return;
  lines.push(text);
  if (lines.length > MAX_LINES) lines = lines.slice(-MAX_LINES);
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* no-op */
    }
  });
}

/** Все строки лога звонков (копия). */
export function getCallLogLines(): string[] {
  return [...lines];
}

/** Подписка на новые строки. */
export function subscribeCallLogs(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
