import { useEffect, useMemo, useState } from "react";
import { AtSign, Check, Link2, Megaphone, MessageCircle, Search, Send, UserRound, Users, X } from "lucide-react";
import { api } from "@/lib/api";
import type { ChatDTO, InvitePreviewDTO, UserDTO } from "@/lib/types";
import { cn, plural, sortChats } from "@/lib/utils";
import Avatar from "./Avatar";
import { VerifiedBadge } from "./Icons";
import { Modal, Segmented, Spinner, useToast } from "./ui";

/* ======================= Новый чат ======================= */
type Tab = "direct" | "group" | "channel" | "link";

export function NewChatModal({
  open,
  onClose,
  onOpenUser,
  onCreated,
  onJoinCode,
}: {
  open: boolean;
  onClose: () => void;
  onOpenUser: (u: UserDTO) => void;
  onCreated: (chat: ChatDTO) => void;
  onJoinCode: (code: string) => void;
}) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("direct");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<UserDTO[]>([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<UserDTO[]>([]);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTab("direct");
      setQ("");
      setFound([]);
      setPicked([]);
      setTitle("");
      setDesc("");
      setLink("");
    }
  }, [open]);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) {
      setFound([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const r = await api<{ users: UserDTO[] }>(`/api/users/search?q=${encodeURIComponent(s)}`);
        setFound(r.users);
      } catch {
        /* ignore */
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function create(kind: "group" | "channel") {
    setBusy(true);
    try {
      const r = await api<{ chat: ChatDTO }>("/api/chats", { body: { kind, title, description: desc, memberIds: picked.map((p) => p.id) } });
      onCreated(r.chat);
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  function openLink() {
    const m = link.trim().match(/(?:invite\/|join\/)?([A-Za-z0-9_-]{6,})\/?$/);
    if (!m) return toast("Не удалось распознать ссылку", "error");
    onClose();
    onJoinCode(m[1]);
  }

  const userRow = (u: UserDTO, action: () => void, selected = false) => (
    <button key={u.id} className={cn("wc-row slim", selected && "active")} onClick={action}>
      <Avatar name={u.nickname} src={u.avatarUrl} size={44} online={u.online} />
      <div className="mid">
        <div className="t">
          <b>{u.nickname}</b>
          {u.verified && <VerifiedBadge size={15} />}
        </div>
        <div className="p">@{u.username}</div>
      </div>
      {selected && (
        <span className="wc-tick">
          <Check size={14} strokeWidth={3} />
        </span>
      )}
    </button>
  );

  return (
    <Modal open={open} onClose={onClose} title="Новый чат" width={520}>
      <div className="wc-modal-body">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "direct", label: "Личный", icon: <UserRound size={15} /> },
            { value: "group", label: "Группа", icon: <Users size={15} /> },
            { value: "channel", label: "Канал", icon: <Megaphone size={15} /> },
            { value: "link", label: "Ссылка", icon: <Link2 size={15} /> },
          ]}
        />

        {(tab === "direct" || tab === "group") && (
          <>
            {tab === "group" && (
              <div className="wc-field">
                <label className="wc-label">Название группы</label>
                <input className="wc-input" placeholder="Например, Друзья" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
              </div>
            )}
            {tab === "group" && picked.length > 0 && (
              <div className="wc-chips">
                {picked.map((p) => (
                  <span key={p.id} className="wc-chipx">
                    {p.nickname}
                    <button onClick={() => setPicked((l) => l.filter((x) => x.id !== p.id))} aria-label="Убрать">
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="wc-field">
              <label className="wc-label">{tab === "group" ? "Добавить участников" : "Найти человека"}</label>
              <Search size={18} className="lead" />
              <input className="wc-input has-lead" placeholder="Имя или @username" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            </div>
            <div className="wc-pick">
              {searching && (
                <div className="wc-searching">
                  <Spinner /> Ищем…
                </div>
              )}
              {found.map((u) =>
                tab === "direct"
                  ? userRow(u, () => {
                      onClose();
                      onOpenUser(u);
                    })
                  : userRow(
                      u,
                      () => setPicked((l) => (l.some((x) => x.id === u.id) ? l.filter((x) => x.id !== u.id) : [...l, u])),
                      picked.some((x) => x.id === u.id),
                    ),
              )}
              {!searching && q.trim().length >= 2 && found.length === 0 && <p className="hint">Никого не нашли. Проверьте имя пользователя.</p>}
              {q.trim().length < 2 && <p className="hint">Введите минимум 2 символа.</p>}
            </div>
            {tab === "group" && (
              <button className="wc-btn primary lg block" disabled={busy || !title.trim()} onClick={() => void create("group")}>
                {busy ? <Spinner /> : <Users size={18} />} Создать группу{picked.length ? ` · ${picked.length}` : ""}
              </button>
            )}
          </>
        )}

        {tab === "channel" && (
          <>
            <div className="wc-field">
              <label className="wc-label">Название канала</label>
              <input className="wc-input" placeholder="Например, Новости" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} autoFocus />
            </div>
            <div className="wc-field">
              <label className="wc-label">Описание</label>
              <textarea className="wc-input" rows={3} placeholder="О чём этот канал?" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} />
            </div>
            <p className="hint">Публиковать смогут только администраторы. Канал будет доступен в поиске.</p>
            <button className="wc-btn primary lg block" disabled={busy || !title.trim()} onClick={() => void create("channel")}>
              {busy ? <Spinner /> : <Megaphone size={18} />} Создать канал
            </button>
          </>
        )}

        {tab === "link" && (
          <>
            <div className="wc-field">
              <label className="wc-label">Ссылка-приглашение или код</label>
              <AtSign size={18} className="lead" />
              <input className="wc-input has-lead" placeholder="https://…/join/код" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && openLink()} autoFocus />
            </div>
            <button className="wc-btn primary lg block" disabled={!link.trim()} onClick={openLink}>
              <Link2 size={18} /> Открыть приглашение
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ======================= Приглашение ======================= */
export function JoinModal({ code, onClose, onJoined }: { code: string | null; onClose: () => void; onJoined: (chatId: string) => void }) {
  const toast = useToast();
  const [data, setData] = useState<InvitePreviewDTO | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(null);
    setError("");
    if (!code) return;
    api<InvitePreviewDTO>(`/api/invite/${encodeURIComponent(code)}`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [code]);

  async function join() {
    if (!code || !data) return;
    setBusy(true);
    try {
      const r = await api<{ chatId: string }>(`/api/invite/${encodeURIComponent(code)}`, { method: "POST" });
      onJoined(r.chatId);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const c = data?.chat;
  return (
    <Modal open={!!code} onClose={onClose} hideHeader width={420}>
      <div className="wc-join">
        {!data && !error && <Spinner size={28} />}
        {error && (
          <>
            <span className="bad">
              <X size={30} />
            </span>
            <h3>Приглашение недоступно</h3>
            <p>{error}</p>
            <button className="wc-btn" onClick={onClose}>
              Закрыть
            </button>
          </>
        )}
        {c && (
          <>
            <Avatar name={c.title} src={c.avatarUrl} size={92} />
            <h3>
              {c.title}
              {c.verified && <VerifiedBadge size={20} />}
            </h3>
            <p className="kind">
              {c.kind === "channel" ? "Канал" : "Группа"} · {c.memberCount} {plural(c.memberCount, c.kind === "channel" ? ["подписчик", "подписчика", "подписчиков"] : ["участник", "участника", "участников"])}
            </p>
            {c.description && <p>{c.description}</p>}
            {data?.joined ? (
              <button className="wc-btn primary lg block" onClick={() => onJoined(c.id)}>
                <MessageCircle size={18} /> Открыть чат
              </button>
            ) : (
              <button className="wc-btn primary lg block" disabled={busy} onClick={() => void join()}>
                {busy ? <Spinner /> : <Send size={18} />} {c.kind === "channel" ? "Подписаться" : "Вступить в группу"}
              </button>
            )}
            <button className="wc-btn ghost" onClick={onClose}>
              Не сейчас
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ======================= Пересылка ======================= */
export function ForwardModal({ ids, chats, onClose, onDone }: { ids: string[] | null; chats: ChatDTO[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSel([]);
    setQ("");
  }, [ids]);

  const list = useMemo(() => sortChats(chats).filter((c) => c.canPost && c.title.toLowerCase().includes(q.toLowerCase())), [chats, q]);

  async function go() {
    if (!ids) return;
    setBusy(true);
    try {
      await api("/api/messages/forward", { body: { messageIds: ids, chatIds: sel } });
      toast("Сообщение переслано", "success");
      onDone();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!ids} onClose={onClose} title="Переслать в…" width={460}>
      <div className="wc-modal-body">
        <div className="wc-field">
          <Search size={18} className="lead" />
          <input className="wc-input has-lead" placeholder="Поиск чата" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="wc-pick tall">
          {list.map((c) => {
            const on = sel.includes(c.id);
            return (
              <button key={c.id} className={cn("wc-row slim", on && "active")} onClick={() => setSel((s) => (on ? s.filter((x) => x !== c.id) : [...s, c.id]))}>
                <Avatar name={c.title} src={c.avatarUrl} size={44} saved={c.kind === "saved"} />
                <div className="mid">
                  <div className="t">
                    <b>{c.title}</b>
                    {c.verified && <VerifiedBadge size={15} />}
                  </div>
                </div>
                <span className={cn("wc-tick", on && "on")}>{on && <Check size={14} strokeWidth={3} />}</span>
              </button>
            );
          })}
          {list.length === 0 && <p className="hint">Нет подходящих чатов.</p>}
        </div>
        <button className="wc-btn primary lg block" disabled={!sel.length || busy} onClick={() => void go()}>
          {busy ? <Spinner /> : <Send size={18} />} Переслать{sel.length ? ` · ${sel.length}` : ""}
        </button>
      </div>
    </Modal>
  );
}
