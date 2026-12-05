import { avatarGradient, initials } from "../../lib/utils";

/** Мини-аватар с градиентом (соцсеть). */
export function MiniAvatar({
  url,
  name,
  seed,
  size = 44,
  radius = 15,
}: {
  url?: string | null;
  name: string;
  seed?: string;
  size?: number;
  radius?: number;
}) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        fontWeight: 700,
        color: "#fff",
        fontSize: Math.round(size * 0.36),
        background: url ? "#0a0d14" : avatarGradient(seed || name || "winchat"),
      }}
    >
      {url ? (
        <img src={url} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
