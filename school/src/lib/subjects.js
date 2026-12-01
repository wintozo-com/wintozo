// Цвета уроков: [светлый, насыщенный]
export const PALETTE = {
  coral: ["#FF8A9B", "#F2415F"],
  tangerine: ["#FFB04D", "#FF6A2B"],
  sun: ["#FFD34D", "#FF9F1C"],
  lime: ["#9BE35A", "#22B573"],
  mint: ["#4FE6CC", "#1AA3C9"],
  sky: ["#66CCFF", "#3A7BFF"],
  indigo: ["#8E92FF", "#5B3DF5"],
  violet: ["#C084FF", "#8A3DFF"],
  pink: ["#FF93DC", "#E83DA6"],
};
export const PALETTE_KEYS = Object.keys(PALETTE);

// Иконки, которые можно выбрать для своего урока
export const PICKABLE_ICONS = ["star", "rocket", "flask", "globe", "code", "bulb", "leaf", "heart", "trophy", "book", "note", "palette"];

// Базовые уроки
export const PRESET_SUBJECTS = [
  { title: "Внеурочка", icon: "rocket", color: "indigo" },
  { title: "История", icon: "column", color: "sun" },
  { title: "Математика", icon: "calc", color: "sky" },
  { title: "Русский язык", icon: "letter", color: "coral" },
  { title: "Литература", icon: "bookopen", color: "violet" },
  { title: "ИЗО", icon: "palette", color: "pink" },
  { title: "Труд", icon: "hammer", color: "lime" },
  { title: "Музыка", icon: "note", color: "mint" },
  { title: "Физкультура", icon: "ball", color: "tangerine" },
];

const norm = (s) => String(s || "").trim().toLowerCase();

const hash = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

// Склеиваем базовые и созданные админом уроки
export function mergeLessons(customRows = []) {
  const presets = PRESET_SUBJECTS.map((s) => ({ ...s, preset: true, id: `preset-${s.title}` }));
  const customs = customRows
    .filter((r) => r.title)
    .map((r) => ({
      id: r.id,
      title: r.title,
      icon: r.icon || "star",
      color: PALETTE[r.color] ? r.color : PALETTE_KEYS[hash(r.title) % PALETTE_KEYS.length],
      preset: false,
    }));
  return [...presets, ...customs];
}

// Найти оформление урока по названию
export function resolveSubject(title, lessons) {
  const found = (lessons || mergeLessons()).find((l) => norm(l.title) === norm(title));
  const base = found || {
    title,
    icon: "star",
    color: PALETTE_KEYS[hash(norm(title)) % PALETTE_KEYS.length],
  };
  const [from, to] = PALETTE[base.color] || PALETTE.indigo;
  return { ...base, from, to };
}
