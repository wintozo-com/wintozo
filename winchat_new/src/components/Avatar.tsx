import { useState } from "react";
import { Bookmark } from "lucide-react";
import { avatarGradient, initials } from "@/lib/utils";

export default function Avatar({
  name,
  src,
  size = 44,
  online,
  saved,
  square,
}: {
  name: string;
  src?: string | null;
  size?: number;
  online?: boolean;
  saved?: boolean;
  square?: boolean;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const showImg = !!src && broken !== src;
  return (
    <span
      className="wc-avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, size * 0.37),
        background: saved ? "linear-gradient(135deg, var(--accent-2), var(--accent-3))" : showImg ? "transparent" : avatarGradient(name),
        borderRadius: square ? "28%" : undefined,
      }}
    >
      {saved ? (
        <Bookmark size={size * 0.46} fill="currentColor" strokeWidth={1.6} />
      ) : showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src!} alt={name} draggable={false} onError={() => setBroken(src!)} />
      ) : (
        initials(name)
      )}
      {online && <i className="wc-online" style={{ width: Math.max(9, size * 0.26), height: Math.max(9, size * 0.26) }} />}
    </span>
  );
}
