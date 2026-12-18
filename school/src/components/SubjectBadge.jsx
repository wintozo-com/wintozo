import Icon from "./Icons";

/* Цветная плитка с иконкой урока */
export default function SubjectBadge({ subject, size = 48, className = "" }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden text-white ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.34),
        backgroundImage: `linear-gradient(145deg, ${subject.from}, ${subject.to})`,
        boxShadow: `0 10px 20px -10px ${subject.to}`,
      }}
    >
      <span className="absolute inset-0 bg-gradient-to-b from-white/35 to-transparent" />
      <span className="absolute -right-2 -bottom-2 h-1/2 w-1/2 rounded-full bg-white/20" />
      <Icon name={subject.icon} size={Math.round(size * 0.5)} stroke={2.1} className="relative" />
    </span>
  );
}

const AV = [
  ["#8E92FF", "#5B3DF5"],
  ["#FF93DC", "#E83DA6"],
  ["#66CCFF", "#3A7BFF"],
  ["#FFB04D", "#FF6A2B"],
  ["#4FE6CC", "#1AA3C9"],
  ["#C084FF", "#8A3DFF"],
  ["#9BE35A", "#22B573"],
  ["#FF8A9B", "#F2415F"],
];

export function Avatar({ name = "?", size = 40, className = "" }) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  const [a, b] = AV[h % AV.length];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-display font-bold text-white ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.36,
        fontSize: size * 0.4,
        backgroundImage: `linear-gradient(145deg, ${a}, ${b})`,
        boxShadow: `0 8px 16px -8px ${b}`,
      }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
