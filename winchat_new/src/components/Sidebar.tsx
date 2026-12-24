import { useEffect, useMemo, useState } from "react";
import { BellOff, Check, CheckCheck, MessageCircle, Megaphone, Pin, PinOff, Plus, Search, Settings, Trash2, Users, X, Bell, Compass } from "lucide-react";
import { api } from "@/lib/api";
import type { ChatDTO, MeDTO, UserDTO } from "@/lib/types";
import { chatTime, cn, messagePreview, sortChats } from "@/lib/utils";
import Avatar from "./Avatar";
import { Logo, VerifiedBadge } from "./Icons";
import { ContextMenu, Spinner } from "./ui";

type Filter = "all" | "direct" | "group" | "channel";
type ChannelHit = { id: string; title: string; description: string | null; avatarUrl: string | null; verified: boolean; inviteCode: string | null; joined: boolean };

const FILTERS: { v: Filter; label: string }[] = [
  { v: "all", label: "Все" },
  { v: "direct", label: "Личные" },
  { v: "group", label: "Группы" },
  { v: "channel", label: "Каналы" },
];

export default function Sidebar({
  me,
  chats,
  loaded,
  online,
  activeId,
  onOpen,
  onOpenUser,
  onJoinCode,
  onNew,
  onSettings,
  onPin,
  onMute,
  onLeave,
}: {
  me: MeDTO;
  chats: ChatDTO[];
  loaded: boolean;
  online: boolean;
  activeId: string | null;
  onOpen: (id: string) => void;
  onOpenUser: (u: UserDTO) => void;
  onJoinCode: (code: string) => void;
  onNew: () => void;
  onSettings: () => void;
  onPin: (c: ChatDTO) => void;
  onMute: (c: ChatDTO) => void;
  onLeave: (c: ChatDTO) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [channels, setChannels] = useState<ChannelHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; chat: ChatDTO } | null>(null);

  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) {
      setUsers([]);
      setChannels([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const r = await api<{ users: UserDTO[]; channels: ChannelHit[] }>(`/api/users/search?q=${encodeURIComponent(q)}`);
        setUsers(r.users);
        setChannels(r.channels);
      } catch {
        /* ignore */
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => clearTimeout(t);
  }, [q]);

  const list = useMemo(() => {
    let l = sortChats(chats);
    if (filter !== "all") l = l.filter((c) => (filter === "direct" ? c.kind === "direct" || c.kind === "saved" : c.kind === filter));
    if (q) l = l.filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
    return l;
  }, [chats, filter, q]);

  const totalUnread = chats.reduce((n, c) => n + (c.muted ? 0 : c.unread), 0);

  return (
    <aside className="wc-side wc-glass" data-active={activeId ? "1" : "0"}>
      <div className="wc-side-top">
        <div className="wc-side-brand">
          <Logo size={34} />
          <h1>
            Чаты
            {totalUnread > 0 && <em>{totalUnread > 99 ? "99+" : totalUnread}</em>}
          </h1>
        </div>
        <div className="acts">
          <button className="wc-btn icon ghost" onClick={onNew} aria-label="Новый чат" title="Новый чат">
            <Plus size={22} />
          </button>
          <button className="me" onClick={onSettings} aria-label="Настройки" title="Настройки и профиль">
            <Avatar name={me.nickname} src={me.avatarUrl} size={38} online />
          </button>
        </div>
      </div>

      <div className="wc-search">
        <Search size={18} />
        <input placeholder="Поиск людей, чатов и каналов" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query && (
          <button onClick={() => setQuery("")} aria-label="Очистить">
            <X size={16} />
          </button>
        )}
      </div>

      {!q && (
        <div className="wc-filters">
          {FILTERS.map((f) => (
            <button key={f.v} className={cn(filter === f.v && "on")} onClick={() => setFilter(f.v)}>
              {f.label}
            </button>
          ))}
        </div>
      )}

      {!online && <div className="wc-offline">Нет соединения · переподключаемся…</div>}

      <div className="wc-chatlist">
        {!loaded && (
          <div className="wc-skel-list">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} style={{ animationDelay: `${i * 0.09}s` }}>
                <i />
                <span>
                  <b />
                  <s />
                </span>
              </div>
            ))}
          </div>
        )}

        {loaded && q && list.length > 0 && <div className="wc-sec">Ваши чаты</div>}
        {list.map((c) => (
          <ChatRow
            key={c.id}
            c={c}
            meId={me.id}
            active={c.id === activeId}
            onOpen={() => {
              setQuery("");
              onOpen(c.id);
            }}
            onMenu={(x, y) => setMenu({ x, y, chat: c })}
          />
        ))}

        {loaded && !q && list.length === 0 && (
          <div className="wc-side-empty">
            <span>
              <MessageCircle size={30} />
            </span>
            <b>Нет чатов</b>
            <p>Найдите друга по имени пользователя или создайте группу.</p>
            <button className="wc-btn primary" onClick={onNew}>
              <Plus size={18} /> Новый чат
            </button>
          </div>
        )}

        {q.length >= 2 && (
          <>
            {users.length > 0 && <div className="wc-sec">Люди</div>}
            {users.map((u) => (
              <button
                key={u.id}
                className="wc-row"
                onClick={() => {
                  setQuery("");
                  onOpenUser(u);
                }}
              >
                <Avatar name={u.nickname} src={u.avatarUrl} size={50} online={u.online} />
                <div className="mid">
                  <div className="t">
                    <b>{u.nickname}</b>
                    {u.verified && <VerifiedBadge size={15} />}
                  </div>
                  <div className="p">@{u.username}</div>
                </div>
              </button>
            ))}
            {channels.length > 0 && <div className="wc-sec">Каналы</div>}
            {channels.map((c) => (
              <button
                key={c.id}
                className="wc-row"
                onClick={() => {
                  setQuery("");
                  if (c.joined) onOpen(c.id);
                  else if (c.inviteCode) onJoinCode(c.inviteCode);
                }}
              >
                <Avatar name={c.title} src={c.avatarUrl} size={50} />
                <div className="mid">
                  <div className="t">
                    <Megaphone size={14} />
                    <b>{c.title}</b>
                    {c.verified && <VerifiedBadge size={15} />}
                  </div>
                  <div className="p">{c.description || (c.joined ? "Вы подписаны" : "Публичный канал")}</div>
                </div>
                {!c.joined && <span className="wc-chip-join">Открыть</span>}
              </button>
            ))}
            {searching && (
              <div className="wc-searching">
                <Spinner /> Ищем…
              </div>
            )}
            {!searching && users.length === 0 && channels.length === 0 && list.length === 0 && (
              <div className="wc-side-empty small">
                <b>Ничего не найдено</b>
                <p>Проверьте написание имени пользователя.</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* мобильный dock */}
      <nav className="wc-dock wc-glass" aria-label="Навигация">
        <button className="on" aria-label="Чаты">
          <MessageCircle size={22} />
          <span>Чаты</span>
          {totalUnread > 0 && <em>{totalUnread > 99 ? "99+" : totalUnread}</em>}
        </button>
        <button onClick={() => (document.querySelector(".wc-search input") as HTMLInputElement | null)?.focus()} aria-label="Поиск">
          <Compass size={22} />
          <span>Поиск</span>
        </button>
        <button className="fab" onClick={onNew} aria-label="Новый чат">
          <Plus size={26} />
        </button>
        <button onClick={onNew} aria-label="Группы">
          <Users size={22} />
          <span>Группы</span>
        </button>
        <button onClick={onSettings} aria-label="Настройки">
          <Settings size={22} />
          <span>Ещё</span>
        </button>
      </nav>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: menu.chat.pinned ? "Открепить" : "Закрепить", icon: menu.chat.pinned ? <PinOff size={18} /> : <Pin size={18} />, onClick: () => onPin(menu.chat) },
            { label: menu.chat.muted ? "Включить уведомления" : "Отключить уведомления", icon: menu.chat.muted ? <Bell size={18} /> : <BellOff size={18} />, onClick: () => onMute(menu.chat) },
            {
              label: menu.chat.kind === "direct" ? "Удалить чат" : menu.chat.role === "owner" && !menu.chat.isOfficial ? "Удалить" : "Покинуть",
              icon: <Trash2 size={18} />,
              danger: true,
              hidden: menu.chat.kind === "saved",
              onClick: () => onLeave(menu.chat),
            },
          ]}
        />
      )}
    </aside>
  );
}

function ChatRow({ c, meId, active, onOpen, onMenu }: { c: ChatDTO; meId: string; active: boolean; onOpen: () => void; onMenu: (x: number, y: number) => void }) {
  const lm = c.lastMessage;
  const mine = lm?.sender?.id === meId;
  const read = c.kind === "direct" && lm && c.peerReadAt && +new Date(c.peerReadAt) >= +new Date(lm.createdAt);
  return (
    <button
      className={cn("wc-row", active && "active", c.unread > 0 && "unread")}
      onClick={onOpen}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
    >
      <Avatar name={c.title} src={c.avatarUrl} size={52} saved={c.kind === "saved"} online={c.kind === "direct" && c.peer?.online} />
      <div className="mid">
        <div className="t">
          {c.kind === "channel" && <Megaphone size={14} />}
          {c.kind === "group" && <Users size={14} />}
          <b>{c.title}</b>
          {c.verified && <VerifiedBadge size={15} />}
          {c.muted && <BellOff size={13} className="muted" />}
        </div>
        <div className="p">
          {mine && c.kind !== "saved" && c.kind !== "channel" && (read ? <CheckCheck size={15} className="rd" /> : <Check size={15} />)}
          <span>{messagePreview(lm, c, meId)}</span>
        </div>
      </div>
      <div className="end">
        <time>{lm ? chatTime(lm.createdAt) : ""}</time>
        {c.unread > 0 ? <em className={cn(c.muted && "muted")}>{c.unread > 99 ? "99+" : c.unread}</em> : c.pinned ? <Pin size={14} className="pin" /> : <span />}
      </div>
    </button>
  );
}
