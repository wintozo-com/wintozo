import Icon from "./Icons";

export const TABS = [
  { id: "schedule", label: "Расписание", icon: "calendar" },
  { id: "bells", label: "Звонки", icon: "bell" },
  { id: "homework", label: "ДЗ", icon: "homework" },
  { id: "chat", label: "Чат", icon: "chat" },
  { id: "settings", label: "Настройки", icon: "settings" },
];

/* Плавающая стеклянная панель навигации с «живой» плашкой */
export default function BottomNav({ tab, onChange, badges = {} }) {
  const index = Math.max(0, TABS.findIndex((t) => t.id === tab));

  return (
    <>
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[35] h-24 bg-gradient-to-t from-bg via-bg/85 to-transparent" />
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
      <div
        className="bottom-nav glass-strong pointer-events-auto relative grid w-full max-w-[430px] rounded-[30px] border border-line p-1.5"
        style={{ boxShadow: "var(--shadow-pop)", gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }}
      >
        {/* скользящая плашка */}
        <span
          className="grad-accent absolute top-1.5 bottom-1.5 left-1.5 rounded-[24px] transition-transform duration-500 ease-[cubic-bezier(0.3,1.25,0.5,1)]"
          style={{
            width: `calc((100% - 0.75rem) / ${TABS.length})`,
            transform: `translateX(${index * 100}%)`,
            boxShadow: "0 12px 24px -10px color-mix(in srgb, var(--a1) 80%, transparent), inset 0 1px 0 rgba(255,255,255,.4)",
          }}
        />
        {TABS.map((t) => {
          const active = t.id === tab;
          const badge = badges[t.id];
          return (
            <button
              key={t.id}
              onClick={() => onChange(t.id)}
              aria-current={active ? "page" : undefined}
              className={`relative z-10 flex flex-col items-center gap-0.5 rounded-[24px] px-1 pt-2.5 pb-2 transition-colors duration-300 ${
                active ? "text-white" : "text-soft hover:text-ink"
              }`}
            >
              <span className={`relative ${active ? "anim-bump" : ""}`} key={active ? "on" : "off"}>
                <Icon name={t.icon} size={24} stroke={active ? 2.2 : 1.9} />
                {badge ? (
                  <span className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface bg-danger px-1 text-[10px] font-black text-white">
                    {badge}
                  </span>
                ) : null}
              </span>
              <span className="text-[11px] leading-none font-extrabold tracking-tight">{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
    </>
  );
}
