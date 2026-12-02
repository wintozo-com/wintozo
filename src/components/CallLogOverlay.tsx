import { useEffect, useRef, useState } from "react";
import { getCallLogLines, subscribeCallLogs } from "../lib/callLogs";

/**
 * Small call-related logs in the bottom-left corner.
 * White text on black background. Rendered only while call UI is active.
 */
export default function CallLogOverlay() {
  const [lines, setLines] = useState<string[]>(() => getCallLogLines());
  const boxRef = useRef<HTMLPreElement>(null);

  useEffect(() => subscribeCallLogs(() => setLines(getCallLogLines())), []);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, [lines]);

  return (
    <pre
      ref={boxRef}
      title="Call logs — select and copy"
      className="cordy-call-log absolute bottom-0 left-0 z-[140] h-1/3 w-1/3 select-text overflow-y-auto overflow-x-hidden overscroll-contain whitespace-pre-wrap break-words bg-black px-2 py-2 text-left font-mono text-[clamp(9px,0.7vw,12px)] leading-[1.2] text-white"
    >
      {lines.join("\n")}
    </pre>
  );
}
