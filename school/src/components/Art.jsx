import { useId } from "react";

const clean = (s) => s.replace(/[^a-zA-Z0-9_-]/g, "");

/* Логотип Cordy: тетрадка со звездой на градиентной плитке */
export function LogoMark({ size = 64, className = "" }) {
  const id = clean(useId());
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lg-${id}`} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8B6BFF" />
          <stop offset="0.55" stopColor="#B05CFF" />
          <stop offset="1" stopColor="#FF6FA8" />
        </linearGradient>
        <linearGradient id={`lp-${id}`} x1="20" y1="14" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E9E2FF" />
        </linearGradient>
      </defs>
      <clipPath id={`lc-${id}`}>
        <rect width="64" height="64" rx="20" />
      </clipPath>
      <rect width="64" height="64" rx="20" fill={`url(#lg-${id})`} />
      <g clipPath={`url(#lc-${id})`}>
        <circle cx="52" cy="10" r="14" fill="#fff" opacity="0.14" />
        <circle cx="8" cy="58" r="16" fill="#fff" opacity="0.10" />
      </g>
      {/* тетрадь */}
      <rect x="17" y="13" width="30" height="38" rx="7" fill="#3A1F9E" opacity="0.28" transform="translate(2 3)" />
      <rect x="17" y="13" width="30" height="38" rx="7" fill={`url(#lp-${id})`} />
      <rect x="17" y="13" width="7" height="38" rx="3.5" fill="#6E4DF0" opacity="0.9" />
      <circle cx="20.5" cy="21" r="1.4" fill="#fff" />
      <circle cx="20.5" cy="32" r="1.4" fill="#fff" />
      <circle cx="20.5" cy="43" r="1.4" fill="#fff" />
      <path d="M29 41h12M29 46h7" stroke="#B9A6FF" strokeWidth="2.4" strokeLinecap="round" />
      {/* звезда */}
      <path
        d="M35 20.5l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"
        fill="#FFC83D"
        stroke="#FF9F1C"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* Декор для большой карточки на экране расписания */
export function HeroArt({ className = "" }) {
  return (
    <svg viewBox="0 0 170 150" className={className} aria-hidden="true">
      <circle cx="108" cy="78" r="58" fill="#fff" opacity="0.10" />
      <circle cx="108" cy="78" r="38" fill="#fff" opacity="0.12" />
      <path
        d="M8 118c14-14 24 6 38-8s22-12 34-4"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.45"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g transform="rotate(-32 100 78)">
        <rect x="52" y="68" width="14" height="20" rx="4" fill="#FF8FB1" />
        <rect x="64" y="68" width="62" height="20" fill="#FFD75E" />
        <rect x="64" y="68" width="62" height="6" fill="#FFE897" />
        <rect x="64" y="82" width="62" height="6" fill="#F5B93A" />
        <rect x="64" y="66" width="5" height="24" fill="#C9CEDA" />
        <path d="M126 68l24 10-24 10z" fill="#FFEBC9" />
        <path d="M142 74.500l8 3.500-8 3.500z" fill="#35296F" />
      </g>
      <path d="M32 26l2.600 7 7 2.600-7 2.600L32 45l-2.600-6.800-7-2.600 7-2.600z" fill="#fff" opacity="0.9" />
      <path d="M142 20l1.800 4.800 4.800 1.800-4.800 1.800-1.800 4.800-1.800-4.800-4.800-1.800 4.800-1.800z" fill="#fff" opacity="0.8" />
      <circle cx="150" cy="118" r="4" fill="#fff" opacity="0.55" />
      <circle cx="20" cy="76" r="3" fill="#fff" opacity="0.5" />
    </svg>
  );
}

/* Иллюстрация пустого состояния: улыбающийся календарь */
export function EmptyArt({ className = "", mood = "happy" }) {
  const id = clean(useId());
  return (
    <svg viewBox="0 0 180 150" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`ea-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--a1)" />
          <stop offset="1" stopColor="var(--a2)" />
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="130" rx="52" ry="8" fill="var(--a1)" opacity="0.14" />
      <circle cx="90" cy="68" r="56" fill="var(--a1)" opacity="0.08" />
      <rect x="44" y="30" width="92" height="88" rx="22" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="2" />
      <path d="M44 52a22 22 0 0 1 22-22h48a22 22 0 0 1 22 22v4H44z" fill={`url(#ea-${id})`} />
      <rect x="66" y="20" width="9" height="20" rx="4.500" fill="var(--ink)" opacity="0.85" />
      <rect x="105" y="20" width="9" height="20" rx="4.500" fill="var(--ink)" opacity="0.85" />
      {mood === "happy" ? (
        <>
          <path d="M68 82q5-6 10 0M102 82q5-6 10 0" fill="none" stroke="var(--ink)" strokeWidth="3.500" strokeLinecap="round" />
          <path d="M78 96q12 12 24 0" fill="none" stroke="var(--ink)" strokeWidth="3.500" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="73" cy="82" r="4" fill="var(--ink)" />
          <circle cx="107" cy="82" r="4" fill="var(--ink)" />
          <path d="M80 100q10-7 20 0" fill="none" stroke="var(--ink)" strokeWidth="3.500" strokeLinecap="round" />
        </>
      )}
      <circle cx="60" cy="94" r="5" fill="#FF8FB1" opacity="0.45" />
      <circle cx="120" cy="94" r="5" fill="#FF8FB1" opacity="0.45" />
      <path d="M150 38l2.600 6.600 6.600 2.600-6.600 2.600L150 57l-2.600-6.600-6.600-2.600 6.600-2.600z" fill="#FFC83D" />
      <path d="M26 62l1.800 4.600 4.600 1.800-4.600 1.800L26 75l-1.800-4.800-4.600-1.800 4.600-1.800z" fill="var(--a2)" opacity="0.8" />
      <circle cx="154" cy="96" r="3.500" fill="var(--a1)" opacity="0.5" />
      <circle cx="30" cy="104" r="3" fill="#FFC83D" opacity="0.8" />
    </svg>
  );
}

/* Иллюстрация для настройки базы данных */
export function SetupArt({ className = "" }) {
  const id = clean(useId());
  return (
    <svg viewBox="0 0 180 140" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`sa-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--a2)" />
          <stop offset="1" stopColor="var(--a1)" />
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="124" rx="56" ry="8" fill="var(--a1)" opacity="0.14" />
      <path d="M52 40v56c0 9 17 16 38 16s38-7 38-16V40z" fill={`url(#sa-${id})`} />
      <ellipse cx="90" cy="40" rx="38" ry="14" fill="#fff" opacity="0.35" />
      <path d="M52 62c0 9 17 16 38 16s38-7 38-16M52 84c0 9 17 16 38 16s38-7 38-16" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" />
      <circle cx="116" cy="92" r="3" fill="#fff" />
      <circle cx="116" cy="70" r="3" fill="#fff" />
      <path d="M142 34l2.400 6 6 2.400-6 2.400-2.400 6-2.400-6-6-2.400 6-2.400z" fill="#FFC83D" />
      <path d="M30 56l1.800 4.600 4.600 1.800-4.600 1.800L30 69l-1.800-4.800-4.600-1.800 4.600-1.800z" fill="var(--a2)" />
      <circle cx="148" cy="90" r="4" fill="var(--a1)" opacity="0.5" />
    </svg>
  );
}
