import { Gem, Heart, Sparkles, Star, ThumbsDown, ThumbsUp, Zap, Flame, type LucideIcon } from "lucide-react";
import { useId } from "react";

/** Фирменный логотип WinChat: стеклянный пузырь с волной «W». */
export function Logo({ size = 48, glow = false }: { size?: number; glow?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={glow ? "wc-logo wc-logo-glow" : "wc-logo"}
      role="img"
      aria-label="WinChat"
    >
      <defs>
        <linearGradient id={`${id}a`} x1="8" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--accent-2)" }} />
          <stop offset=".55" style={{ stopColor: "var(--accent)" }} />
          <stop offset="1" style={{ stopColor: "var(--accent-3)" }} />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M32 5C16.8 5 5 15.9 5 29.4c0 6.5 2.7 12.3 7.2 16.5L9.6 57.4l12-5c3.2 1 6.7 1.5 10.4 1.5 15.2 0 27-10.9 27-24.5S47.2 5 32 5Z"
        fill={`url(#${id}a)`}
      />
      <path
        d="M32 5C16.8 5 5 15.9 5 29.4c0 2.5.4 4.9 1.2 7.1C14 30 22 28 32 28s18 2 25.8 8.5c.8-2.2 1.2-4.6 1.2-7.1C59 15.9 47.2 5 32 5Z"
        fill={`url(#${id}b)`}
        opacity=".7"
      />
      <path
        d="M17.5 23.5 23.8 38 32 26l8.2 12 6.3-14.5"
        fill="none"
        stroke="#fff"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VerifiedBadge({ size = 16 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="wc-verified" role="img" aria-label="Подтверждённый аккаунт">
      <defs>
        <linearGradient id={id} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--accent-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--accent)" }} />
        </linearGradient>
      </defs>
      <path
        d="M12 1.6l2.5 1.8 3.1-.1.95 2.95 2.5 1.85-.95 2.95.95 2.95-2.5 1.85-.95 2.95-3.1-.1L12 22.4l-2.5-1.8-3.1.1-.95-2.95-2.5-1.85.95-2.95-.95-2.95 2.5-1.85.95-2.95 3.1.1z"
        fill={`url(#${id})`}
      />
      <path d="M8 12.3l2.7 2.7L16.2 9.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type ReactionDef = { key: string; label: string; Icon: LucideIcon; color: string; filled: boolean };

/** Реакции — только SVG-иконки (никаких эмодзи). */
export const REACTIONS: ReactionDef[] = [
  { key: "heart", label: "Сердце", Icon: Heart, color: "#ff5c8a", filled: true },
  { key: "like", label: "Нравится", Icon: ThumbsUp, color: "#5aa8ff", filled: true },
  { key: "dislike", label: "Не нравится", Icon: ThumbsDown, color: "#a3acd0", filled: true },
  { key: "flame", label: "Огонь", Icon: Flame, color: "#ff8a3d", filled: true },
  { key: "star", label: "Звезда", Icon: Star, color: "#ffd25a", filled: true },
  { key: "bolt", label: "Молния", Icon: Zap, color: "#ffe14d", filled: true },
  { key: "sparkles", label: "Искры", Icon: Sparkles, color: "#c58bff", filled: true },
  { key: "gem", label: "Кристалл", Icon: Gem, color: "#4fe3ff", filled: true },
];

export function ReactionIcon({ k, size = 16 }: { k: string; size?: number }) {
  const def = REACTIONS.find((r) => r.key === k);
  if (!def) return null;
  const { Icon } = def;
  return <Icon size={size} color={def.color} fill={def.filled ? def.color : "none"} fillOpacity={0.28} strokeWidth={2} />;
}
