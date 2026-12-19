import { Gamepad2, MessageCircle, Search, Settings, Terminal } from "lucide-react";
import { cn } from "../../utils/cn";

export type LiquidNavKey = "chats" | "search" | "games" | "settings" | "terminal";

interface Props {
  active?: LiquidNavKey;
  isAdmin?: boolean;
  onChats: () => void;
  onSearch: () => void;
  onGames: () => void;
  onSettings: () => void;
  onTerminal?: () => void;
}

const items: Array<{
  key: LiquidNavKey;
  label: string;
  Icon: typeof MessageCircle;
  adminOnly?: boolean;
}> = [
  { key: "chats", label: "Чаты", Icon: MessageCircle },
  { key: "search", label: "Поиск", Icon: Search },
  { key: "games", label: "Игры", Icon: Gamepad2 },
  { key: "settings", label: "Настройки", Icon: Settings },
  { key: "terminal", label: "Терминал", Icon: Terminal, adminOnly: true },
];

/**
 * Photo-1 style liquid glass pill dock.
 * Rendered inside the sidebar; visibility controlled by `.theme-glass` CSS.
 */
export default function LiquidNav({
  active = "chats",
  isAdmin = false,
  onChats,
  onSearch,
  onGames,
  onSettings,
  onTerminal,
}: Props) {
  const visible = items.filter((it) => !it.adminOnly || isAdmin);
  const handlers: Record<LiquidNavKey, () => void> = {
    chats: onChats,
    search: onSearch,
    games: onGames,
    settings: onSettings,
    terminal: onTerminal ?? (() => {}),
  };

  return (
    <div className="lg-nav" aria-label="Навигация">
      <div className="lg-nav-tube">
        <div className="lg-nav-glare" aria-hidden="true" />
        {visible.map(({ key, label, Icon }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              type="button"
              className={cn("lg-nav-item", isActive && "is-active")}
              onClick={handlers[key]}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              title={label}
            >
              <span className="lg-nav-icon-wrap">
                <span className="lg-nav-capsule" aria-hidden="true" />
                <Icon className="lg-nav-icon" strokeWidth={1.8} />
              </span>
              <span className="lg-nav-label">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
