import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, Camera, Check, Copy, Crown, LogOut, Phone, Pin, PinOff, RefreshCw, ShieldCheck, Trash2, UserMinus, UserPlus, Video, X } from "lucide-react";
import { api, uploadFile } from "@/lib/api";
import { squareAvatar } from "@/lib/media";
import type { ChatDetailsDTO, ChatDTO, MeDTO } from "@/lib/types";
import type { CallController } from "@/lib/useCall";
import { cn, copyText, lastSeenLabel, plural } from "@/lib/utils";
import Avatar from "./Avatar";
import { VerifiedBadge } from "./Icons";
import { Spinner, useToast } from "./ui";

export default function ChatInfo({
  chat,
  me,
  call,
  onClose,
  onChanged,
  onMute,
  onPin,
  onLeave,
}: {
  chat: ChatDTO;
  me: MeDTO;
  call: CallController;
  onClose: () => void;
  onChanged: () => void;
  onMute: () => void;
  onPin: () => void;
  onLeave: () => void;
}) {
  const toast = useToast();
  const [d, setD] = useState<ChatDetailsDTO | null>(null);
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [addName, setAddName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ chat: ChatDetailsDTO }>(`/api/chats/${chat.id}`);
      setD(r.chat);
    } catch {
      /* чат мог исчезнуть */
    }
  }, [chat.id]);

  useEffect(() => {
    setD(null);
    setEdit(false);
    void load();
  }, [load]);

  const staff = chat.role === "owner" || chat.role === "admin";
  const owner = chat.role === "owner";
  const editable = (chat.kind === "group" || chat.kind === "channel") && staff;
  const link = d?.inviteCode && typeof window !== "undefined" ? `${window.location.origin}/join/${d.inviteCode}` : null;

  async function saveEdit() {
    setBusy(true);
    try {
      await api(`/api/chats/${chat.id}`, { method: "PATCH", body: { title, description: desc } });
      setEdit(false);
      onChanged();
      await load();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function changeAvatar(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      const up = await uploadFile(await squareAvatar(f), "avatar.jpg");
      await api(`/api/chats/${chat.id}`, { method: "PATCH", body: { avatarMediaId: up.id } });
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function addMember() {
    if (!addName.trim()) return;
    try {
      await api(`/api/chats/${chat.id}/members`, { body: { username: addName.trim() } });
      setAddName("");
      toast("Участник добавлен", "success");
      onChanged();
      await load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function removeMember(uid: string) {
    try {
      await api(`/api/chats/${chat.id}/members?userId=${uid}`, { method: "DELETE" });
      onChanged();
      await load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function setRole(uid: string, role: "admin" | "member") {
    try {
      await api(`/api/chats/${chat.id}/members`, { method: "PATCH", body: { userId: uid, role } });
      await load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function regen() {
    try {
      await api(`/api/chats/${chat.id}/invite`, { method: "POST" });
      await load();
      toast("Ссылка обновлена", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const peer = chat.peer;
  const about = chat.kind === "direct" ? peer?.bio : chat.description;
  const sub =
    chat.kind === "direct" && peer
      ? lastSeenLabel(peer)
      : chat.kind === "saved"
        ? "Личные заметки"
        : `${chat.memberCount} ${plural(chat.memberCount, chat.kind === "channel" ? ["подписчик", "подписчика", "подписчиков"] : ["участник", "участника", "участников"])}`;

  return (
    <aside className="wc-info wc-glass">
      <div className="wc-info-top">
        <h3>{chat.kind === "direct" ? "Профиль" : chat.kind === "channel" ? "О канале" : chat.kind === "group" ? "О группе" : "Избранное"}</h3>
        <button className="wc-btn icon ghost sm" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>
      </div>

      <div className="wc-info-body">
        <div className="hero">
          <div className="avbig">
            <span className="halo" />
            <Avatar name={chat.title} src={chat.avatarUrl} size={112} saved={chat.kind === "saved"} online={chat.kind === "direct" && peer?.online} />
            {editable && (
              <button className="cam" onClick={() => fileRef.current?.click()} aria-label="Сменить аватар">
                {busy ? <Spinner size={16} /> : <Camera size={18} />}
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void changeAvatar(e.target.files?.[0])} />
          </div>
          {edit ? (
            <div className="edit">
              <input className="wc-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Название" />
              <textarea className="wc-input" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} placeholder="Описание" />
              <div className="row">
                <button className="wc-btn sm" onClick={() => setEdit(false)}>
                  Отмена
                </button>
                <button className="wc-btn primary sm" onClick={() => void saveEdit()} disabled={busy || !title.trim()}>
                  <Check size={16} /> Сохранить
                </button>
              </div>
            </div>
          ) : (
            <>
              <h2>
                {chat.title}
                {chat.verified && <VerifiedBadge size={20} />}
              </h2>
              <p className="sub">{sub}</p>
              {editable && (
                <button
                  className="wc-btn sm"
                  onClick={() => {
                    setTitle(chat.title);
                    setDesc(chat.description ?? "");
                    setEdit(true);
                  }}
                >
                  Изменить
                </button>
              )}
            </>
          )}
        </div>

        <div className="quick">
          {chat.kind === "direct" && peer && !peer.isSystem && (
            <>
              <button disabled={call.phase !== "idle"} onClick={() => void call.start(chat.id, false)}>
                <Phone size={20} />
                <span>Звонок</span>
              </button>
              <button disabled={call.phase !== "idle"} onClick={() => void call.start(chat.id, true)}>
                <Video size={20} />
                <span>Видео</span>
              </button>
            </>
          )}
          <button onClick={onMute} className={cn(chat.muted && "on")}>
            {chat.muted ? <Bell size={20} /> : <BellOff size={20} />}
            <span>{chat.muted ? "Включить" : "Без звука"}</span>
          </button>
          <button onClick={onPin} className={cn(chat.pinned && "on")}>
            {chat.pinned ? <PinOff size={20} /> : <Pin size={20} />}
            <span>{chat.pinned ? "Открепить" : "Закрепить"}</span>
          </button>
        </div>

        {(about || (chat.kind === "direct" && peer)) && !edit && (
          <div className="card">
            {chat.kind === "direct" && peer && (
              <div className="kv">
                <small>Имя пользователя</small>
                <b>@{peer.username}</b>
              </div>
            )}
            {about && (
              <div className="kv">
                <small>{chat.kind === "direct" ? "О себе" : "Описание"}</small>
                <p>{about}</p>
              </div>
            )}
          </div>
        )}

        {link && (
          <div className="card">
            <div className="kv">
              <small>Ссылка-приглашение</small>
              <div className="linkrow">
                <code>{link.replace(/^https?:\/\//, "")}</code>
                <button className="wc-btn icon sm" onClick={() => void copyText(link).then(() => toast("Ссылка скопирована", "success"))} aria-label="Копировать">
                  <Copy size={16} />
                </button>
                {staff && !chat.isOfficial && (
                  <button className="wc-btn icon sm" onClick={() => void regen()} aria-label="Обновить ссылку" title="Сгенерировать новую">
                    <RefreshCw size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {(chat.kind === "group" || chat.kind === "channel") && (
          <div className="members">
            <div className="mh">
              <h4>{chat.kind === "channel" ? "Подписчики" : "Участники"}</h4>
              <span>{d?.members.length ?? chat.memberCount}</span>
            </div>
            {chat.kind === "group" && staff && (
              <div className="add">
                <input className="wc-input" placeholder="Добавить по @username" value={addName} onChange={(e) => setAddName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void addMember()} />
                <button className="wc-btn primary icon" onClick={() => void addMember()} aria-label="Добавить">
                  <UserPlus size={18} />
                </button>
              </div>
            )}
            {!d && (
              <div className="center">
                <Spinner />
              </div>
            )}
            {d?.members.map((mb) => (
              <div key={mb.user.id} className="member">
                <Avatar name={mb.user.nickname} src={mb.user.avatarUrl} size={40} online={mb.user.online} />
                <div className="mid">
                  <b>
                    {mb.user.nickname}
                    {mb.user.id === me.id && <small> · вы</small>}
                    {mb.user.verified && <VerifiedBadge size={14} />}
                  </b>
                  <span>{lastSeenLabel(mb.user)}</span>
                </div>
                {mb.role === "owner" && (
                  <span className="role owner">
                    <Crown size={13} /> владелец
                  </span>
                )}
                {mb.role === "admin" && (
                  <span className="role">
                    <ShieldCheck size={13} /> админ
                  </span>
                )}
                {owner && mb.role !== "owner" && (
                  <button className="wc-btn icon ghost sm" onClick={() => void setRole(mb.user.id, mb.role === "admin" ? "member" : "admin")} title={mb.role === "admin" ? "Снять права администратора" : "Сделать администратором"}>
                    <ShieldCheck size={16} />
                  </button>
                )}
                {staff && mb.role !== "owner" && mb.user.id !== me.id && (
                  <button className="wc-btn icon ghost sm danger" onClick={() => void removeMember(mb.user.id)} title="Исключить">
                    <UserMinus size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {chat.kind !== "saved" && (
          <button className="wc-btn danger block leave" onClick={onLeave}>
            {chat.kind === "direct" || !owner || chat.isOfficial ? <LogOut size={18} /> : <Trash2 size={18} />}
            {chat.kind === "direct" ? "Удалить чат" : owner && !chat.isOfficial ? "Удалить " + (chat.kind === "channel" ? "канал" : "группу") : chat.kind === "channel" ? "Отписаться" : "Покинуть группу"}
          </button>
        )}
      </div>
    </aside>
  );
}
