import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ChevronLeft, Copy, Forward, Info, MessageSquareText, Pencil, Phone, Reply, Trash2, Video } from "lucide-react";
import type { CallController } from "@/lib/useCall";
import type { Messenger } from "@/lib/useMessenger";
import type { ChatDTO, MeDTO, MessageDTO } from "@/lib/types";
import { cn, copyText, dayLabel, isSameDay, lastSeenLabel, plural } from "@/lib/utils";
import Avatar from "./Avatar";
import Composer from "./Composer";
import { REACTIONS, ReactionIcon, VerifiedBadge } from "./Icons";
import MessageBubble from "./MessageBubble";
import { ContextMenu, Modal, useToast } from "./ui";

const GROUP_MS = 5 * 60 * 1000;

export default function ChatView({
  chat,
  me,
  m,
  call,
  infoOpen,
  onBack,
  onInfo,
  onForward,
  onOpenMedia,
  onToggleMute,
}: {
  chat: ChatDTO;
  me: MeDTO;
  m: Messenger;
  call: CallController;
  infoOpen: boolean;
  onBack: () => void;
  onInfo: () => void;
  onForward: (ids: string[]) => void;
  onOpenMedia: (msg: MessageDTO) => void;
  onToggleMute: () => void;
}) {
  const toast = useToast();
  const { thread, typing } = m;
  const items = thread.chatId === chat.id ? thread.items : [];
  const loading = thread.chatId !== chat.id || thread.loading;

  const listRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const prevFirst = useRef<string | null>(null);
  const prevHeight = useRef(0);
  const lastId = useRef<string | null>(null);

  const [showJump, setShowJump] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const [reply, setReply] = useState<MessageDTO | null>(null);
  const [editing, setEditing] = useState<MessageDTO | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; msg: MessageDTO } | null>(null);
  const [confirmDel, setConfirmDel] = useState<MessageDTO | null>(null);

  const isGroup = chat.kind === "group";
  const isDirect = chat.kind === "direct";
  const staff = chat.role === "owner" || chat.role === "admin";
  const canCall = isDirect && !!chat.peer && !chat.peer.isSystem;

  /* ---------- скролл ---------- */
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const first = items[0]?.id ?? null;
    const last = items[items.length - 1];
    if (prevFirst.current && first && first !== prevFirst.current && lastId.current === (last?.id ?? null)) {
      // подгрузили историю сверху — сохраняем позицию
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (last && lastId.current !== last.id) {
      const mine = last.sender?.id === me.id;
      if (stick.current || mine || lastId.current === null) {
        el.scrollTo({ top: el.scrollHeight, behavior: lastId.current === null ? "auto" : "smooth" });
      } else {
        setNewBelow((n) => n + 1);
      }
    }
    prevFirst.current = first;
    lastId.current = last?.id ?? null;
    prevHeight.current = el.scrollHeight;
  }, [items, me.id]);

  useEffect(() => {
    const inner = innerRef.current;
    const el = listRef.current;
    if (!inner || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = dist < 140;
    setShowJump(dist > 320);
    if (dist < 140) setNewBelow(0);
    if (el.scrollTop < 180) void m.loadOlder();
  }, [m]);

  const jumpDown = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setNewBelow(0);
  };

  const jumpTo = useCallback(
    (id: string) => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);
      if (!el) return toast("Сообщение находится выше — прокрутите историю", "info");
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.add("flash");
      setTimeout(() => el.classList.remove("flash"), 1600);
    },
    [toast],
  );

  /* ---------- действия ---------- */
  const openMenu = useCallback((pos: { x: number; y: number }, msg: MessageDTO) => {
    if (msg.status) return;
    setMenu({ ...pos, msg });
  }, []);

  const react = useCallback((id: string, key: string) => void m.react(id, key).catch((e: Error) => toast(e.message, "error")), [m, toast]);
  const retry = useCallback((id: string) => m.retry(id), [m]);
  const discard = useCallback((id: string) => m.discard(id), [m]);
  const callBack = useCallback((video: boolean) => void call.start(chat.id, video), [call, chat.id]);

  async function saveEdit(text: string) {
    if (!editing) return;
    try {
      await m.editMessage(editing.id, text);
      setEditing(null);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function doDelete() {
    if (!confirmDel) return;
    try {
      await m.deleteMessage(confirmDel.id);
    } catch (e) {
      toast((e as Error).message, "error");
    }
    setConfirmDel(null);
  }

  /* ---------- статус ---------- */
  const typingText =
    typing.length === 0 ? null : isDirect ? "печатает" : `${typing.map((t) => t.nickname.split(" ")[0]).slice(0, 2).join(", ")} печатает`;
  const status =
    chat.kind === "saved"
      ? "Заметки для себя"
      : isDirect && chat.peer
        ? lastSeenLabel(chat.peer)
        : chat.kind === "channel"
          ? `${chat.memberCount} ${plural(chat.memberCount, ["подписчик", "подписчика", "подписчиков"])}`
          : `${chat.memberCount} ${plural(chat.memberCount, ["участник", "участника", "участников"])}`;

  /* ---------- список ---------- */
  const rows = useMemo(() => {
    const out: React.ReactNode[] = [];
    items.forEach((msg, i) => {
      const prev = items[i - 1];
      const next = items[i + 1];
      if (!prev || !isSameDay(prev.createdAt, msg.createdAt)) {
        out.push(
          <div key={`day-${msg.id}`} className="wc-day">
            <span className="wc-glass">{dayLabel(msg.createdAt)}</span>
          </div>,
        );
      }
      const link = (a: MessageDTO | undefined) =>
        !!a && a.kind !== "call" && msg.kind !== "call" && a.sender?.id === msg.sender?.id && isSameDay(a.createdAt, msg.createdAt) && Math.abs(+new Date(msg.createdAt) - +new Date(a.createdAt)) < GROUP_MS;
      out.push(
        <MessageBubble
          key={msg.clientId ?? msg.id}
          m={msg}
          meId={me.id}
          isGroup={isGroup}
          isDirect={isDirect}
          first={!link(prev)}
          last={!link(next)}
          peerReadAt={chat.peerReadAt}
          canCall={canCall}
          onContext={openMenu}
          onReact={react}
          onOpenMedia={onOpenMedia}
          onRetry={retry}
          onDiscard={discard}
          onJump={jumpTo}
          onCallBack={callBack}
        />,
      );
    });
    return out;
  }, [items, me.id, isGroup, isDirect, chat.peerReadAt, canCall, openMenu, react, onOpenMedia, retry, discard, jumpTo, callBack]);

  const msg = menu?.msg;
  const mine = msg?.sender?.id === me.id;
  const canEdit = !!msg && mine && (msg.kind === "text" || msg.kind === "image" || msg.kind === "video" || msg.kind === "file");
  const canDelete = !!msg && (mine || ((isGroup || chat.kind === "channel") && staff));

  return (
    <div className="wc-chat">
      <header className="wc-chat-head wc-glass">
        <button className="wc-btn icon ghost back" onClick={onBack} aria-label="Назад">
          <ChevronLeft size={24} />
        </button>
        <button className="who" onClick={onInfo}>
          <Avatar name={chat.title} src={chat.avatarUrl} size={42} saved={chat.kind === "saved"} online={isDirect && chat.peer?.online} />
          <div>
            <h2>
              <span>{chat.title}</span>
              {chat.verified && <VerifiedBadge size={17} />}
            </h2>
            <p className={cn(typingText && "typing")}>
              {typingText ? (
                <>
                  {typingText}
                  <span className="dots">
                    <i />
                    <i />
                    <i />
                  </span>
                </>
              ) : (
                status
              )}
            </p>
          </div>
        </button>
        <div className="acts">
          {canCall && (
            <>
              <button className="wc-btn icon ghost" disabled={call.phase !== "idle"} onClick={() => void call.start(chat.id, false)} aria-label="Позвонить" title="Аудиозвонок">
                <Phone size={20} />
              </button>
              <button className="wc-btn icon ghost" disabled={call.phase !== "idle"} onClick={() => void call.start(chat.id, true)} aria-label="Видеозвонок" title="Видеозвонок">
                <Video size={20} />
              </button>
            </>
          )}
          <button className={cn("wc-btn icon ghost", infoOpen && "active")} onClick={onInfo} aria-label="Информация">
            <Info size={20} />
          </button>
        </div>
      </header>

      <div className="wc-list" ref={listRef} onScroll={onScroll}>
        <div className="inner" ref={innerRef}>
          {thread.hasMore && !loading && (
            <div className="older">
              <button className="wc-btn sm" onClick={() => void m.loadOlder()}>
                Загрузить раньше
              </button>
            </div>
          )}
          {loading && items.length === 0 && (
            <div className="wc-skeletons">
              {[62, 40, 74, 48, 56, 34].map((w, i) => (
                <span key={i} className={i % 3 === 1 ? "out" : "in"} style={{ width: `${w}%`, animationDelay: `${i * 0.12}s` }} />
              ))}
            </div>
          )}
          {!loading && items.length === 0 && (
            <div className="wc-empty-chat">
              <span className="ico">
                <MessageSquareText size={34} />
              </span>
              <b>{chat.kind === "channel" ? "В канале пока нет публикаций" : "Здесь пока тихо"}</b>
              <p>{chat.canPost ? "Напишите первое сообщение — или отправьте стикер." : "Новые публикации появятся здесь."}</p>
            </div>
          )}
          {rows}
        </div>
      </div>

      {showJump && (
        <button className="wc-jump wc-glass" onClick={jumpDown} aria-label="К последним сообщениям">
          <ArrowDown size={20} />
          {newBelow > 0 && <em>{newBelow}</em>}
        </button>
      )}

      <Composer
        key={chat.id}
        chat={chat}
        me={me}
        reply={reply}
        editing={editing}
        onCancelReply={() => setReply(null)}
        onCancelEdit={() => setEditing(null)}
        onSend={(d) => {
          m.send(chat.id, d);
          stick.current = true;
        }}
        onSaveEdit={saveEdit}
        onTyping={() => m.notifyTyping(chat.id)}
        onToggleMute={onToggleMute}
      />

      {menu && msg && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          top={
            <div className="wc-react-bar">
              {REACTIONS.map((r) => (
                <button
                  key={r.key}
                  className={cn(msg.reactions.some((x) => x.key === r.key && x.mine) && "mine")}
                  title={r.label}
                  onClick={() => {
                    setMenu(null);
                    react(msg.id, r.key);
                  }}
                >
                  <ReactionIcon k={r.key} size={22} />
                </button>
              ))}
            </div>
          }
          items={[
            { label: "Ответить", icon: <Reply size={18} />, hidden: !chat.canPost, onClick: () => setReply(msg) },
            { label: "Копировать текст", icon: <Copy size={18} />, hidden: !msg.content, onClick: () => void copyText(msg.content ?? "").then(() => toast("Скопировано", "success")) },
            { label: "Переслать", icon: <Forward size={18} />, onClick: () => onForward([msg.id]) },
            { label: "Изменить", icon: <Pencil size={18} />, hidden: !canEdit, onClick: () => setEditing(msg) },
            { label: "Удалить", icon: <Trash2 size={18} />, danger: true, hidden: !canDelete, onClick: () => setConfirmDel(msg) },
          ]}
        />
      )}

      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Удалить сообщение?" width={400}>
        <div className="wc-modal-body">
          <p style={{ margin: 0, color: "var(--text-2)", lineHeight: 1.55 }}>Сообщение исчезнет у всех участников чата. Это действие нельзя отменить.</p>
        </div>
        <div className="wc-modal-foot">
          <button className="wc-btn" onClick={() => setConfirmDel(null)}>
            Отмена
          </button>
          <button className="wc-btn danger solid" onClick={() => void doDelete()}>
            Удалить
          </button>
        </div>
      </Modal>
    </div>
  );
}
