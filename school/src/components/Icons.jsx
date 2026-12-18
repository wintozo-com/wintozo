// Все иконки приложения - чистый SVG, никаких эмодзи.

const P = {
  // --- навигация и интерфейс ---
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="4.2" />
      <path d="M8 3v4M16 3v4M3.5 10.2h17" />
      <circle cx="8.6" cy="14.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="14.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="8.6" cy="17.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17.4" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  homework: (
    <>
      <path d="M6.5 3.5h9a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
      <path d="M8.5 8.5h6M8.5 12h6" />
      <path d="M8.6 16l1.5 1.5 3-3" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20" />
      <circle cx="15" cy="7" r="2.5" />
      <circle cx="9" cy="17" r="2.5" />
    </>
  ),
  chat: (
    <>
      <path d="M6 4.5h12A3 3 0 0 1 21 7.5v6.5a3 3 0 0 1-3 3h-6l-4.5 3.5V17H6a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3z" />
      <path d="M8 9.5h8M8 12.8h5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l.9 11.6A2 2 0 0 0 8.9 20.5h6.2a2 2 0 0 0 2-1.9L18 7" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </>
  ),
  pencil: (
    <>
      <path d="M4 20l.9-3.9L16.2 4.8a2.1 2.1 0 0 1 3 3L7.9 19.1z" />
      <path d="M14.5 6.5l3 3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7.5 2.7v5.6c0 4.4-3 8-7.5 9.2-4.5-1.2-7.5-4.8-7.5-9.2V5.7z" />
      <path d="M8.6 12l2.4 2.4 4.4-4.6" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  chevL: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  chevR: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  chevU: <path d="M5.5 14.5L12 8l6.5 6.5" />,
  chevD: <path d="M5.5 9.5L12 16l6.5-6.5" />,
  logout: (
    <>
      <path d="M9.5 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h2.5" />
      <path d="M15 8l4 4-4 4M19 12H9.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.6A8 8 0 0 1 9.4 4 8 8 0 1 0 20 14.6z" />,
  auto: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </>
  ),
  send: (
    <>
      <path d="M21 3L3.2 10.4l7.2 3.2 3.2 7.2z" />
      <path d="M21 3L10.4 13.6" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5v-5a6 6 0 1 1 12 0v5l1.7 3.2H4.3z" />
      <path d="M10 20.2a2.1 2.1 0 0 0 4 0" />
      <path d="M12 5.5v-1" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="3.2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.2" r="3.9" />
      <path d="M4.5 20.2c.8-3.7 3.8-5.7 7.5-5.7s6.7 2 7.5 5.7" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 3.5l1.9 5.2 5.1 1.9-5.1 1.9L11 17.7l-1.9-5.2L4 10.6l5.1-1.9z" />
      <path d="M19 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.3-4M4 4v3.6h3.6" />
      <path d="M4 13a8 8 0 0 0 14.3 4M20 20v-3.6h-3.6" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4l9.3 16H2.7z" />
      <path d="M12 10v4.2M12 17.3v.1" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="3" />
      <path d="M15.5 8.5V7A3 3 0 0 0 12.5 4H7A3 3 0 0 0 4 7v5.5A3 3 0 0 0 7 15.5h1.5" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="6" rx="7.5" ry="3" />
      <path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" />
      <path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
      <path d="M4 4l16 16" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3.8l8.5 4.4L12 12.6 3.5 8.2z" />
      <path d="M3.5 12.2l8.5 4.4 8.5-4.4M3.5 16.2l8.5 4.4 8.5-4.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.2 2" />
    </>
  ),
  textsize: (
    <>
      <path d="M3.5 19l5-13 5 13M5.5 14h6" />
      <path d="M15.2 19l2.9-7.4 2.9 7.4M16.4 16.6h3.4" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.2M12 7.9v.1" />
    </>
  ),
  inbox: (
    <>
      <path d="M3.5 13.5l2.4-7.2A2 2 0 0 1 7.8 5h8.4a2 2 0 0 1 1.9 1.3l2.4 7.2" />
      <path d="M3.5 13.5V18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4.5h-5l-1.2 2.2h-5.6L8.5 13.5z" />
    </>
  ),
  wifiOff: (
    <>
      <path d="M2.5 9.2A15 15 0 0 1 12 5.5c2.5 0 4.7.6 6.8 1.7M5.6 12.6A10 10 0 0 1 12 10c1 0 1.9.1 2.8.4M8.7 15.9A5 5 0 0 1 12 14.7" />
      <path d="M12 19v.1M4 4l16 16" />
    </>
  ),
  sort: (
    <>
      <path d="M7 5v14M7 5L4 8M7 5l3 3" />
      <path d="M17 19V5M17 19l-3-3M17 19l3-3" />
    </>
  ),

  // --- иконки уроков ---
  rocket: (
    <>
      <path d="M12 3c3.6 2.1 5.6 5.7 5.6 9.6L15 16.2H9l-2.6-3.6C6.4 8.7 8.4 5.1 12 3z" />
      <circle cx="12" cy="10" r="1.9" />
      <path d="M9 16.2l-2.4 1.2.4-3.3M15 16.2l2.4 1.2-.4-3.3M10.6 18.8L12 21l1.4-2.2" />
    </>
  ),
  column: (
    <>
      <path d="M3.5 9L12 4l8.5 5z" />
      <path d="M6 11.5v6M10 11.5v6M14 11.5v6M18 11.5v6M4 20h16M4.8 17.5h14.4" />
    </>
  ),
  calc: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="3.6" />
      <path d="M8.5 7.5h7" />
      <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="16" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="16" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  letter: (
    <>
      <path d="M16.5 4.5h-5a3.7 3.7 0 0 0 0 7.4h5M16.5 4.5V20M16.5 11.9L9.5 20" />
    </>
  ),
  bookopen: (
    <>
      <path d="M12 6.6C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.6 2-1.6 5-2.1 8.5-1.6V5C17 4.5 14 5 12 6.6z" />
      <path d="M12 6.6v13" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.5 0 2.1-1.100 1.6-2.300-.5-1.200.2-2.400 1.500-2.400H17a3.500 3.500 0 0 0 3.500-3.500C20.500 7 16.800 3.500 12 3.500z" />
      <circle cx="7.8" cy="11.2" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="7.6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="8" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  hammer: (
    <>
      <path d="M13.1 5.3l5.6 5.6-2.8 2.8-5.600-5.600z" />
      <path d="M13.1 10.9L5.2 18.8" />
    </>
  ),
  note: (
    <>
      <path d="M9 18V6.2l10-2V16" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  ball: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5v17M5.8 5.8c2.600 2.200 2.600 10.200 0 12.400M18.200 5.800c-2.600 2.200-2.600 10.200 0 12.400" />
    </>
  ),
  star: <path d="M12 3.5l2.6 5.4 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z" />,
  flask: (
    <>
      <path d="M9.500 3.500h5M10.500 3.500v6L5 18.500a2 2 0 0 0 1.700 3h10.600a2 2 0 0 0 1.700-3L13.500 9.500v-6" />
      <path d="M8 15h8" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.500 12h17M12 3.500c3 2.800 3 14.200 0 17M12 3.500c-3 2.800-3 14.200 0 17" />
    </>
  ),
  code: <path d="M8.500 7L4 12l4.500 5M15.500 7L20 12l-4.500 5M13.500 5l-3 14" />,
  bulb: (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3.500a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2V17h5v-.6c0-.8.400-1.500 1-2A6 6 0 0 0 12 3.500z" />
    </>
  ),
  leaf: (
    <>
      <path d="M5 19c0-8 4-13.500 14.500-14.500C19.500 14 14 19 5 19z" />
      <path d="M5 19c2-4 5-7 9-9" />
    </>
  ),
  heart: <path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z" />,
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" />
      <path d="M12 13v4M8.500 20h7M10 17h4" />
    </>
  ),
  book: (
    <>
      <path d="M6.500 3.500H18a1.500 1.500 0 0 1 1.500 1.500v14A1.500 1.500 0 0 1 18 20.500H7A2.500 2.500 0 0 1 4.500 18V5.500a2 2 0 0 1 2-2z" />
      <path d="M4.500 18A2.500 2.500 0 0 1 7 15.500h12.500M9 8h6" />
    </>
  ),
};

export const ICON_NAMES = Object.keys(P);

export default function Icon({ name, size = 24, stroke = 1.9, className = "", style }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {P[name] || P.star}
    </svg>
  );
}
