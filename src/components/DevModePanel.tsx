import { useEffect, useState } from "react";
import { Bug, Check, Copy, Download, Loader2, Power, Terminal, Trash2 } from "lucide-react";
import { cn } from "../utils/cn";
import {
  clearLogs,
  getLogLines,
  getLogText,
  saveLogs,
  subscribeLogs,
} from "../lib/devLogs";
import {
  isMonoEnabled,
  setDevMode,
  setMonoEnabled,
  subscribeDevMode,
} from "../lib/devMode";
import {
  getFeatureFlags,
  setFeatureFlag,
  subscribeFeatureFlags,
  type FeatureFlags,
} from "../lib/featureFlags";
import { navigate } from "../lib/router";

interface Props {
  className?: string;
  you?: boolean;
  isAdmin?: boolean;
  onOpenTerminal?: () => void;
}

export default function DevModePanel({ className, you = false, isAdmin = false, onOpenTerminal }: Props) {
  const [mono, setMono] = useState<boolean>(() => isMonoEnabled());
  const [lines, setLines] = useState<string[]>(() => getLogLines().slice(-200));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [flags, setFlags] = useState<FeatureFlags>(() => getFeatureFlags());
  const [routeInput, setRouteInput] = useState("");

  useEffect(() => subscribeLogs(() => setLines(getLogLines().slice(-200))), []);
  useEffect(() => subscribeDevMode(() => setMono(isMonoEnabled())), []);
  useEffect(() => subscribeFeatureFlags(() => setFlags(getFeatureFlags())), []);

  async function handleSave() {
    setBusy(true);
    setStatus(null);
    try {
      const res = await saveLogs();
      setStatus({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    const text = getLogText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* no-op */
      }
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function goRoute() {
    const raw = routeInput.trim();
    if (!raw) return;
    const path = raw.startsWith("/") ? raw : `/${raw}`;
    navigate(path);
  }

  const card = you
    ? "border-[var(--you-outline-variant)] bg-[var(--you-surface-high)]"
    : "border-black/8 bg-white/60";

  return (
    <div className={cn("space-y-3", className)}>
      <div
        className={cn(
          "flex items-center gap-3 rounded-2xl border p-4",
          you ? card : "border-black/8 bg-gradient-to-br from-black/[0.04] to-black/[0.01]"
        )}
      >
        <span
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
            you ? "bg-[var(--you-primary)] text-[var(--you-on-primary)]" : "bg-ink text-white"
          )}
        >
          <Bug className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-extrabold tracking-tight">Dev mode</p>
          <p className="text-[11px] font-medium leading-snug text-black/45">
            Hidden tools, flags, logs and diagnostics.
          </p>
        </div>
      </div>

      {isAdmin && onOpenTerminal && (
        <button
          type="button"
          onClick={onOpenTerminal}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition active:scale-[0.99]",
            you ? "bg-[var(--you-primary)] text-[var(--you-on-primary)]" : "bg-emerald-600 text-white hover:bg-emerald-700"
          )}
        >
          <Terminal className="h-4 w-4" />
          Open Admin Terminal
        </button>
      )}

      <div className={cn("overflow-hidden rounded-2xl border", card)}>
        <div className="border-b border-black/5 px-4 py-2.5">
          <p className="text-[12px] font-bold text-black/50">Feature flags</p>
        </div>
        <div className="space-y-2 p-3">
          <label className="flex items-center justify-between gap-3 rounded-xl border border-black/5 bg-white/70 px-3 py-3">
            <span className="min-w-0">
              <span className="block text-[13px] font-bold text-ink">is_cordy_messenger_active</span>
              <span className="block text-[11px] font-medium text-black/40">Shows the Chats (messenger) tab in WinChat Open.</span>
            </span>
            <input
              type="checkbox"
              checked={flags.is_cordy_messenger_active}
              onChange={(e) => setFlags(setFeatureFlag("is_cordy_messenger_active", e.target.checked))}
              className="h-5 w-5 accent-emerald-600"
            />
          </label>

          <div className="rounded-xl border border-black/5 bg-white/70 p-3">
            <p className="text-[13px] font-bold text-ink">Go to route</p>
            <p className="mt-0.5 text-[11px] font-medium text-black/40">Enter a route like /chats or /settings.</p>
            <div className="mt-2 flex gap-2">
              <input
                value={routeInput}
                onChange={(e) => setRouteInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") goRoute(); }}
                placeholder="/chats"
                className="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-black/25"
              />
              <button
                type="button"
                onClick={goRoute}
                className="rounded-xl bg-ink px-3 py-2 text-sm font-bold text-white transition hover:bg-black active:scale-[0.99]"
              >
                Go
              </button>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setMonoEnabled(!mono)}
        className={cn(
          "flex w-full items-center gap-3 rounded-2xl border px-4 py-4 text-left transition active:scale-[0.99]",
          card,
          "hover:bg-black/[0.02]"
        )}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/5 text-ink">
          <span className="h-4 w-4 rounded-full border-2 border-current bg-gradient-to-br from-white to-black" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold text-ink">Monochrome UI</span>
          <span className="block text-[11px] font-medium text-black/40">Black and white interface mode.</span>
        </span>
        <span
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition",
            mono ? "bg-ink" : "bg-black/15"
          )}
          aria-hidden="true"
        >
          <span
            className={cn(
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all",
              mono ? "left-[22px]" : "left-0.5"
            )}
          />
        </span>
      </button>

      <div className={cn("overflow-hidden rounded-2xl border", card)}>
        <div className="flex items-center justify-between gap-2 border-b border-black/5 px-4 py-2.5">
          <span className="text-[12px] font-bold text-black/50">
            Logs {lines.length ? `(${Math.min(lines.length, 200)})` : "(empty)"}
          </span>
          <button
            type="button"
            onClick={() => { clearLogs(); setStatus(null); }}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-black/45 transition hover:bg-black/5 hover:text-ink"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
        <pre className="max-h-56 overflow-y-auto px-4 py-3 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap break-words text-black/65">
          {lines.length ? lines.join("\n") : "No logs yet."}
        </pre>
      </div>

      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={busy}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition active:scale-[0.99] disabled:opacity-50",
          you ? "bg-[var(--you-primary)] text-[var(--you-on-primary)]" : "bg-ink text-white hover:bg-black"
        )}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        Save logs
      </button>

      <button
        type="button"
        onClick={() => void handleCopy()}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-[13px] font-bold transition active:scale-[0.99]",
          card,
          "text-ink hover:bg-black/[0.03]"
        )}
      >
        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        {copied ? "Copied" : "Copy logs"}
      </button>

      {status && (
        <p
          className={cn(
            "rounded-xl border px-3.5 py-2.5 font-mono text-[11px] font-semibold break-all",
            status.ok ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700" : "border-red-500/25 bg-red-500/5 text-red-600"
          )}
        >
          {status.text}
        </p>
      )}

      <button
        type="button"
        onClick={() => setDevMode(false)}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 py-2.5 text-[13px] font-bold text-red-600 transition hover:bg-red-500/5 active:scale-[0.99]"
      >
        <Power className="h-4 w-4" />
        Disable dev mode
      </button>
    </div>
  );
}
