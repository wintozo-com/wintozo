import { Crown, Flame, Gem, Ghost, Gift, Heart, Moon, Rocket, Star, Sun, ThumbsUp, Zap, type LucideIcon } from "lucide-react";
import { useId } from "react";

type IconSticker = { id: string; name: string; Icon: LucideIcon; from: string; to: string };
type WordSticker = { id: string; text: string; from: string; to: string };

const ICONS: IconSticker[] = [
  { id: "heart", name: "Сердце", Icon: Heart, from: "#ff7aa8", to: "#e6204f" },
  { id: "like", name: "Класс", Icon: ThumbsUp, from: "#6cc4ff", to: "#2c5cff" },
  { id: "flame", name: "Огонь", Icon: Flame, from: "#ffb347", to: "#ff3d2e" },
  { id: "star", name: "Звезда", Icon: Star, from: "#ffe27a", to: "#ff9f1a" },
  { id: "rocket", name: "Ракета", Icon: Rocket, from: "#b79cff", to: "#5a3bff" },
  { id: "bolt", name: "Молния", Icon: Zap, from: "#fff07a", to: "#ff8f1f" },
  { id: "crown", name: "Корона", Icon: Crown, from: "#ffd76a", to: "#d98a00" },
  { id: "gem", name: "Кристалл", Icon: Gem, from: "#7af2ff", to: "#2a7bff" },
  { id: "moon", name: "Луна", Icon: Moon, from: "#8e9bff", to: "#3b2a9e" },
  { id: "sun", name: "Солнце", Icon: Sun, from: "#ffd26a", to: "#ff6a3d" },
  { id: "ghost", name: "Призрак", Icon: Ghost, from: "#c7a6ff", to: "#6a4bd6" },
  { id: "gift", name: "Подарок", Icon: Gift, from: "#ff8fb1", to: "#c2185b" },
];

const WORDS: WordSticker[] = [
  { id: "hello", text: "Привет", from: "#7aa2ff", to: "#5b3bff" },
  { id: "cool", text: "Круто", from: "#ffb347", to: "#ff3d6e" },
  { id: "thanks", text: "Спасибо", from: "#5ef0c0", to: "#0f9d8a" },
  { id: "ok", text: "Ок", from: "#a0e86b", to: "#2e9e4f" },
  { id: "yay", text: "Ура!", from: "#ff7ad9", to: "#8a3bff" },
  { id: "love", text: "Люблю", from: "#ff86a8", to: "#e0245e" },
  { id: "wow", text: "Вау", from: "#ffe27a", to: "#ff8a1f" },
  { id: "bye", text: "Пока", from: "#8ec5ff", to: "#3a63e0" },
];

export const STICKER_PACKS = [
  { id: "orbit", name: "Орбита", ids: ICONS.map((i) => `orbit:${i.id}`) },
  { id: "words", name: "Слова", ids: WORDS.map((w) => `words:${w.id}`) },
];

export function Sticker({ id, size = 150 }: { id: string; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const [pack, key] = id.split(":");
  const g = `g${uid}`;

  if (pack === "orbit") {
    const def = ICONS.find((i) => i.id === key);
    if (!def) return <UnknownSticker size={size} />;
    const { Icon } = def;
    return (
      <svg className="wc-sticker" viewBox="0 0 128 128" width={size} height={size} role="img" aria-label={def.name}>
        <defs>
          <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={def.from} />
            <stop offset="1" stopColor={def.to} />
          </linearGradient>
          <radialGradient id={`${g}s`} cx=".3" cy=".18" r=".9">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" />
            <stop offset=".55" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="8" y="8" width="112" height="112" rx="36" fill={`url(#${g})`} />
        <rect x="8" y="8" width="112" height="112" rx="36" fill={`url(#${g}s)`} />
        <rect x="8.75" y="8.75" width="110.5" height="110.5" rx="35.5" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="1.5" />
        <Icon x={28} y={30} width={72} height={72} color="#000" strokeOpacity={0.18} fill="#000" fillOpacity={0.16} strokeWidth={1.6} />
        <Icon x={28} y={26} width={72} height={72} color="#fff" fill="#fff" fillOpacity={0.94} strokeWidth={1.4} strokeLinejoin="round" />
      </svg>
    );
  }

  if (pack === "words") {
    const def = WORDS.find((w) => w.id === key);
    if (!def) return <UnknownSticker size={size} />;
    const fs = def.text.length <= 3 ? 38 : def.text.length <= 5 ? 31 : def.text.length <= 6 ? 27 : 23;
    return (
      <svg className="wc-sticker" viewBox="0 0 128 128" width={size} height={size} role="img" aria-label={def.text}>
        <defs>
          <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={def.from} />
            <stop offset="1" stopColor={def.to} />
          </linearGradient>
          <linearGradient id={`${g}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".5" />
            <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M22 14h84a14 14 0 0 1 14 14v52a14 14 0 0 1-14 14H70l-22 20 3-20H22A14 14 0 0 1 8 80V28a14 14 0 0 1 14-14Z"
          fill={`url(#${g})`}
        />
        <path
          d="M22 14h84a14 14 0 0 1 14 14v52a14 14 0 0 1-14 14H70l-22 20 3-20H22A14 14 0 0 1 8 80V28a14 14 0 0 1 14-14Z"
          fill={`url(#${g}s)`}
        />
        <text
          x="64"
          y="62"
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={fs}
          fontWeight={800}
          fill="#fff"
          stroke="rgba(0,0,0,.18)"
          strokeWidth="3"
          paintOrder="stroke"
          style={{ fontFamily: "var(--font)" }}
        >
          {def.text}
        </text>
      </svg>
    );
  }
  return <UnknownSticker size={size} />;
}

function UnknownSticker({ size }: { size: number }) {
  return (
    <svg className="wc-sticker" viewBox="0 0 128 128" width={size} height={size}>
      <rect x="8" y="8" width="112" height="112" rx="36" fill="rgba(128,128,160,.3)" />
    </svg>
  );
}
