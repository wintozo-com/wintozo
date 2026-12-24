import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { BellOff, Bell, File as FileIcon, Image as ImageIcon, Mic, Paperclip, Pencil, Reply, SendHorizontal, Smile, Trash2, Video, X } from "lucide-react";
import { resizeImage, startVoiceRecording, type VoiceRecording } from "@/lib/media";
import { STICKER_PACKS, Sticker } from "@/lib/stickers";
import type { ChatDTO, MessageDTO } from "@/lib/types";
import type { Draft } from "@/lib/useMessenger";
import { cn, formatDuration, messagePreview } from "@/lib/utils";
import { ContextMenu, useToast } from "./ui";

/** Черновики живут, пока открыта вкладка. */
const drafts = new Map<string, string>();

type Attach = { id: string; file: File; url: string | null; kind: "image" | "video" | "file" };
let attachSeq = 0;

export default function Composer({
  chat,
  me,
  reply,
  editing,
  onCancelReply,
  onCancelEdit,
  onSend,
  onSaveEdit,
  onTyping,
  onToggleMute,
}: {
  chat: ChatDTO;
  me: { id: string };
  reply: MessageDTO | null;
  editing: MessageDTO | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSend: (d: Draft) => void;
  onSaveEdit: (text: string) => void;
  onTyping: () => void;
  onToggleMute: () => void;
}) {
  const toast = useToast();
  const [text, setText] = useState(() => drafts.get(chat.id) ?? "");
  const [stickers, setStickers] = useState(false);
  const [pack, setPack] = useState(STICKER_PACKS[0].id);
  const [attachMenu, setAttachMenu] = useState<{ x: number; y: number } | null>(null);
  const [attaches, setAttaches] = useState<Attach[]>([]);
  const [rec, setRec] = useState<{ t: number; levels: number[] } | null>(null);
  const [dragging, setDragging] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<VoiceRecording | null>(null);
  const recTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const textRef = useRef(text);

  useEffect(() => {
    textRef.current = text;
  }, [text]);
  useEffect(() => {
    const id = chat.id;
    return () => {
      drafts.set(id, textRef.current);
    };
  }, [chat.id]);

  // вход в режим редактирования
  useEffect(() => {
    if (editing) {
      setText(editing.content ?? "");
      requestAnimationFrame(() => taRef.current?.focus());
    }
  }, [editing]);

  useEffect(() => {
    if (reply) taRef.current?.focus();
  }, [reply]);

  // автоподгон высоты
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 168)}px`;
  }, [text]);

  useEffect(
    () => () => {
      recorder.current?.cancel();
      if (recTimer.current) clearInterval(recTimer.current);
    },
    [],
  );

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = [...files].slice(0, 10);
      const items: Attach[] = list.map((file) => {
        const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : "file";
        return { id: `a${++attachSeq}`, file, kind, url: kind === "image" ? URL.createObjectURL(file) : null };
      });
      setAttaches((a) => [...a, ...items].slice(0, 10));
    },
    [],
  );

  const removeAttach = (id: string) =>
    setAttaches((a) => {
      const x = a.find((i) => i.id === id);
      if (x?.url) URL.revokeObjectURL(x.url);
      return a.filter((i) => i.id !== id);
    });

  const hasContent = text.trim().length > 0 || attaches.length > 0;

  async function submit() {
    if (editing) {
      if (text.trim() || editing.kind !== "text") {
        onSaveEdit(text.trim());
        setText("");
      }
      return;
    }
    if (!hasContent) return;
    const caption = text.trim();
    const replyId = reply?.id ?? null;
    const replyPreview = reply
      ? { id: reply.id, senderName: reply.sender?.nickname ?? "", kind: reply.kind, text: messagePreview(reply).replace(/^Вы: /, "") }
      : null;

    if (attaches.length) {
      const items = attaches;
      setAttaches([]);
      let first = true;
      for (const a of items) {
        const blob = a.kind === "image" ? await resizeImage(a.file) : a.file;
        onSend({
          kind: a.kind,
          content: first ? caption || null : null,
          replyToId: first ? replyId : null,
          replyPreview: first ? replyPreview : null,
          media: { blob, name: a.file.name, mime: blob.type || a.file.type || "application/octet-stream" },
        });
        first = false;
        if (a.url) setTimeout(() => URL.revokeObjectURL(a.url!), 60_000);
      }
      if (!items.length) return;
    } else {
      onSend({ kind: "text", content: caption, replyToId: replyId, replyPreview });
    }
    setText("");
    drafts.delete(chat.id);
    onCancelReply();
    setStickers(false);
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(hover: hover)").matches) {
      e.preventDefault();
      void submit();
    } else if (e.key === "Escape") {
      if (editing) {
        onCancelEdit();
        setText("");
      } else if (reply) onCancelReply();
    }
  }

  function onPaste(e: ClipboardEvent) {
    const files = [...e.clipboardData.files];
    if (files.length) {
      e.preventDefault();
      addFiles(files);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  }

  async function startRec() {
    try {
      const levels: number[] = [];
      const r = await startVoiceRecording((lv) => {
        levels.push(lv);
        setRec((cur) => (cur ? { ...cur, levels: levels.slice(-38) } : cur));
      });
      recorder.current = r;
      setRec({ t: 0, levels: [] });
      const t0 = Date.now();
      recTimer.current = setInterval(() => setRec((cur) => (cur ? { ...cur, t: (Date.now() - t0) / 1000 } : cur)), 200);
    } catch {
      toast("Нет доступа к микрофону. Разрешите его в настройках браузера.", "error");
    }
  }

  function stopTimer() {
    if (recTimer.current) clearInterval(recTimer.current);
    recTimer.current = null;
  }

  function cancelRec() {
    recorder.current?.cancel();
    recorder.current = null;
    stopTimer();
    setRec(null);
  }

  async function sendRec() {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    stopTimer();
    setRec(null);
    const { blob, duration } = await r.stop();
    if (duration < 0.6) return;
    const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
    onSend({
      kind: "audio",
      media: { blob, name: `voice.${ext}`, mime: blob.type, duration },
      replyToId: reply?.id ?? null,
      replyPreview: reply ? { id: reply.id, senderName: reply.sender?.nickname ?? "", kind: reply.kind, text: messagePreview(reply).replace(/^Вы: /, "") } : null,
    });
    onCancelReply();
  }

  /* канал без прав публикации */
  if (!chat.canPost) {
    return (
      <div className="wc-composer-wrap">
        <button className="wc-channel-bar wc-glass" onClick={onToggleMute}>
          {chat.muted ? <Bell size={18} /> : <BellOff size={18} />}
          {chat.muted ? "Включить уведомления" : "Отключить уведомления"}
        </button>
      </div>
    );
  }

  const pk = STICKER_PACKS.find((p) => p.id === pack) ?? STICKER_PACKS[0];

  return (
    <div
      className={cn("wc-composer-wrap", dragging && "dragging")}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {stickers && (
        <div className="wc-stickers wc-glass">
          <div className="tabs">
            {STICKER_PACKS.map((p) => (
              <button key={p.id} className={cn(p.id === pack && "on")} onClick={() => setPack(p.id)}>
                {p.name}
              </button>
            ))}
            <button className="close" onClick={() => setStickers(false)} aria-label="Закрыть">
              <X size={16} />
            </button>
          </div>
          <div className="grid">
            {pk.ids.map((id) => (
              <button
                key={id}
                onClick={() => {
                  onSend({ kind: "sticker", stickerId: id, replyToId: reply?.id ?? null });
                  onCancelReply();
                  setStickers(false);
                }}
              >
                <Sticker id={id} size={84} />
              </button>
            ))}
          </div>
        </div>
      )}

      {(reply || editing) && !rec && (
        <div className="wc-ctxbar wc-glass">
          {editing ? <Pencil size={18} /> : <Reply size={18} />}
          <div>
            <b>{editing ? "Редактирование" : (reply?.sender?.id === me.id ? "Вы" : reply?.sender?.nickname) || "Ответ"}</b>
            <span>{messagePreview(editing ?? reply).replace(/^Вы: /, "")}</span>
          </div>
          <button
            className="wc-btn icon ghost sm"
            onClick={() => {
              if (editing) {
                onCancelEdit();
                setText("");
              } else onCancelReply();
            }}
            aria-label="Отмена"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {attaches.length > 0 && !rec && (
        <div className="wc-tray wc-glass">
          {attaches.map((a) => (
            <div key={a.id} className="item">
              {a.kind === "image" && a.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.url} alt="" />
              ) : (
                <span className="gen">{a.kind === "video" ? <Video size={24} /> : <FileIcon size={24} />}</span>
              )}
              <small>{a.file.name}</small>
              <button onClick={() => removeAttach(a.id)} aria-label="Убрать">
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="wc-composer wc-glass">
        {rec ? (
          <>
            <button className="wc-btn icon ghost cancel" onClick={cancelRec} aria-label="Отменить запись">
              <Trash2 size={20} />
            </button>
            <div className="wc-rec">
              <span className="dot" />
              <b>{formatDuration(rec.t)}</b>
              <div className="live">
                {Array.from({ length: 38 }).map((_, i) => {
                  const lv = rec.levels[rec.levels.length - 38 + i] ?? 0;
                  return <i key={i} style={{ height: `${10 + lv * 90}%` }} />;
                })}
              </div>
            </div>
            <button className="wc-btn icon primary send" onClick={() => void sendRec()} aria-label="Отправить голосовое">
              <SendHorizontal size={20} />
            </button>
          </>
        ) : (
          <>
            <button
              className="wc-btn icon ghost"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setAttachMenu({ x: r.left, y: r.top - 130 });
              }}
              aria-label="Прикрепить"
            >
              <Paperclip size={21} />
            </button>
            <textarea
              ref={taRef}
              className="field"
              rows={1}
              placeholder={editing ? "Измените сообщение" : "Сообщение"}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (!editing && e.target.value) onTyping();
              }}
              onKeyDown={onKey}
              onPaste={onPaste}
              maxLength={4000}
            />
            <button className={cn("wc-btn icon ghost", stickers && "active")} onClick={() => setStickers((s) => !s)} aria-label="Стикеры">
              <Smile size={21} />
            </button>
            {hasContent || editing ? (
              <button className="wc-btn icon primary send pop" onClick={() => void submit()} aria-label="Отправить">
                <SendHorizontal size={20} />
              </button>
            ) : (
              <button className="wc-btn icon primary send pop" onClick={() => void startRec()} aria-label="Записать голосовое">
                <Mic size={20} />
              </button>
            )}
          </>
        )}
      </div>

      {attachMenu && (
        <ContextMenu
          x={attachMenu.x}
          y={attachMenu.y}
          onClose={() => setAttachMenu(null)}
          items={[
            { label: "Фото или видео", icon: <ImageIcon size={18} />, onClick: () => mediaInput.current?.click() },
            { label: "Файл", icon: <FileIcon size={18} />, onClick: () => fileInput.current?.click() },
          ]}
        />
      )}
      <input
        ref={mediaInput}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {dragging && <div className="wc-drop">Отпустите, чтобы прикрепить файлы</div>}
    </div>
  );
}
