import { useEffect, useRef, useState, type ReactElement } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  CircleAlert,
  Download,
  ImagePlus,
  Info,
  Loader2,
  Megaphone,
  MessageCircle,
  Mic,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Plus,
  Star,
  Sticker,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  canPostInChat,
  chatSeed,
  isVerified,
  supabase,
  type ChatItem,
  type Message,
  type Profile,
  type VerifyLevel,
} from "../lib/supabase";
import { dateLabel, formatDuration, formatTime, isCircleVideoUrl, sameDay, uuid } from "../lib/utils";
import { filesUpload } from "../lib/blobStorage";
import { compressVideo } from "../lib/videoCompress";
import { loadSavedNotes, notifySavedNotesChanged, persistSavedNotes } from "../lib/savedNotes";
import {
  cacheMessages,
  getCachedMessages,
  getPending,
  isPendingMessageId,
  OFFLINE_FALLBACK_MS,
  OUTBOX_SENT_EVENT,
  pendingMessageId,
  pendingToMessage,
  queuePending,
  removePending,
} from "../lib/localChats";
import { callLogView, parseCallContent } from "../lib/callMessages";
import { useCalls } from "../hooks/useCalls";
import { downloadMedia } from "../lib/mediaDownload";
import CallOverlay from "./CallOverlay";
import Avatar from "./Avatar";
import AudioMessage from "./AudioMessage";
import VideoCircle from "./VideoCircle";
import VideoMessage from "./VideoMessage";
import Verified from "./Verified";
import { cn } from "../utils/cn";
import StickerPanel from "./StickerPanel";

const GROUP_WINDOW = 5 * 60 * 1000;
const MAX_ATTACHMENTS = 10;
const MAX_VIDEO_BYTES = 250 * 1024 * 1024;

/** Вложение, выбранное до отправки: можно добавить подпись и отправить пачкой. */
type PendingAttachment = {
  id: string;
  file: File;
  kind: "image" | "video";
  /** objectURL для превью изображения (у видео — пустая строка). */
  previewUrl: string;
};

interface Props {
  me: Profile;
  chat: ChatItem;
  onlineIds: Set<string>;
  onBack: () => void;
  onActivity: (m: Message) => void;
  onOpenInfo: () => void;
  /** Режим WinChat You (Material You). */
  youMode?: boolean;
}

function TypingLabel({ who }: { who?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {who ? `${who} печатает` : "печатает"}
      <span className="inline-flex items-center gap-[3px]">
        <span className="typing-dot h-1 w-1 rounded-full bg-current" />
        <span className="typing-dot h-1 w-1 rounded-full bg-current" />
        <span className="typing-dot h-1 w-1 rounded-full bg-current" />
      </span>
    </span>
  );
}

export default function ChatView({
  me,
  chat,
  onlineIds,
  onBack,
  onActivity,
  onOpenInfo,
  youMode = false,
}: Props) {
  const chatId = chat.id;
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [stickerToSave, setStickerToSave] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [compressPct, setCompressPct] = useState(0);
  const [typingName, setTypingName] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [savedHint, setSavedHint] = useState<string | null>(null);
  const savedHintTimer = useRef<number | undefined>(undefined);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [hasText, setHasText] = useState(false);
  /** Вложения, ожидающие отправки (не отправляются сразу после выбора). */
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const pendingRef = useRef<PendingAttachment[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const uncontrolledText = useRef("");
  /** Актуальный список сообщений — для синхронного сохранения локальных заметок. */
  const messagesRef = useRef<Message[]>([]);

  // Запись голоса
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recTimer = useRef<number | undefined>(undefined);
  const cancelledRec = useRef(false);
  const recSecondsRef = useRef(0);

  // Запись видео (видеокружки)
  const [videoRecording, setVideoRecording] = useState(false);
  const [videoRecSeconds, setVideoRecSeconds] = useState(0);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<BlobPart[]>([]);
  const videoRecTimer = useRef<number | undefined>(undefined);
  const videoCancelledRec = useRef(false);
  const videoRecSecondsRef = useRef(0);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const firstScroll = useRef(true);
  const typingTimer = useRef<number | undefined>(undefined);
  const lastTypingSent = useRef(0);
  const errTimer = useRef<number | undefined>(undefined);

  const memberById = new Map(chat.members.map((p) => [p.id, p]));
  const online = chat.isGroup
    ? chat.members.some((p) => p.id !== me.id && onlineIds.has(p.id))
    : !!chat.other && onlineIds.has(chat.other.id);
  /** В каналах писать могут только владелец/админы (и глобальный @admin). */
  const canPost = canPostInChat(chat, me);

  /* ---------- звонки ---------- */
  const calls = useCalls(me);
  const callPeer: Profile | null =
    calls.status === "incoming" && calls.incoming ? calls.incoming.from : chat.other;

  /** Получить уровень галочки для профиля */
  const badgeLevel = (p?: Profile | null): Exclude<VerifyLevel, "user"> => {
    const lvl = p?.verify_status || "user";
    if (!["grey", "green", "full"].includes(lvl)) return "full";
    return lvl as Exclude<VerifyLevel, "user">;
  };

  /* ---------- история + realtime ---------- */
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMessages([]);
    firstScroll.current = true;

    // «Избранное» — локальные заметки, без Supabase и realtime.
    if (chat.isSaved) {
      const sync = () => {
        if (cancelled) return;
        const notes = loadSavedNotes(me.id);
        messagesRef.current = notes;
        setMessages(notes);
      };
      sync();
      setLoading(false);
      const onSaved = (e: Event) => {
        const detail = (e as CustomEvent<{ userId?: string }>).detail;
        if (!detail?.userId || detail.userId === me.id) sync();
      };
      window.addEventListener("storage", sync);
      window.addEventListener("winchat:saved-notes", onSaved);
      return () => {
        cancelled = true;
        window.removeEventListener("storage", sync);
        window.removeEventListener("winchat:saved-notes", onSaved);
      };
    }

    /* История: сервер отвечает — берём оттуда и кэшируем в
       local_chats_winchat.json. Молчит дольше OFFLINE_FALLBACK_MS или упал —
       поднимаем сообщения из файла + свои неотправленные из очереди. */
    let settled = false;
    const withPending = (list: Message[]): Message[] => {
      const pend = getPending(me.id, chatId).map(pendingToMessage);
      const merged = [...list, ...pend.filter((p) => !list.some((x) => x.id === p.id))];
      merged.sort((a, b) => a.created_at.localeCompare(b.created_at));
      return merged;
    };
    const showCache = () => {
      if (cancelled || settled) return;
      settled = true;
      messagesRef.current = withPending(getCachedMessages(me.id, chatId));
      setMessages(messagesRef.current);
      setLoading(false);
    };
    const fallbackTimer = window.setTimeout(showCache, OFFLINE_FALLBACK_MS);
    supabase
      .from("messages")
      .select("*")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true })
      .limit(300)
      .then(({ data, error }) => {
        window.clearTimeout(fallbackTimer);
        if (cancelled || settled) return;
        settled = true;
        if (error || !data) {
          showCache();
          return;
        }
        const serverMessages = (data as Message[]) || [];
        cacheMessages(me.id, chatId, serverMessages);
        messagesRef.current = withPending(serverMessages);
        setMessages(messagesRef.current);
        setLoading(false);
      }, () => {
        window.clearTimeout(fallbackTimer);
        showCache();
      });

    const channel = supabase.channel(`chat:${chatId}`);
    channel
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
        (payload) => {
          const m = payload.new as Message;
          if (m.sender_id === me.id) {
            // свои сообщения не шлём себе в уведомления
            setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
            setTypingName(null);
            onActivity(m);
            return;
          }
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          setTypingName(null);
          onActivity(m);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));
          // Не трогаем превью в сайдбаре: изменено может быть не последнее сообщение.
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (id) setMessages((prev) => prev.filter((x) => x.id !== id));
        }
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const p = payload as { user?: string; name?: string };
        if (p?.user === me.id) return;
        setTypingName(p?.name || "");
        window.clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setTypingName(null), 2600);
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      cancelled = true;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [chatId, me.id, chat.isSaved, onActivity]);

  /* ---------- автоскролл ---------- */
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  /* Кэшируем ленту в local_chats_winchat.json (pending-сообщения отсекаются
     внутри cacheMessages — они живут в очереди outbox). */
  useEffect(() => {
    if (chat.isSaved || !messages.length) return;
    cacheMessages(me.id, chatId, messages);
  }, [messages, chat.isSaved, me.id, chatId]);

  /* Очередь отправила сообщение: заменяем pending-копию серверной. */
  useEffect(() => {
    if (chat.isSaved) return;
    const onSent = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: string; clientId?: string; message?: Message }>)
        .detail;
      if (!detail?.message || !detail.clientId) return;
      if (detail.userId && detail.userId !== me.id) return;
      const serverMsg = detail.message;
      if (serverMsg.chat_id !== chatId) return;
      setMessages((prev) => {
        const withoutPending = prev.filter((x) => x.id !== pendingMessageId(detail.clientId!));
        if (withoutPending.some((x) => x.id === serverMsg.id)) return withoutPending;
        const merged = [...withoutPending, serverMsg];
        merged.sort((a, b) => a.created_at.localeCompare(b.created_at));
        return merged;
      });
    };
    window.addEventListener(OUTBOX_SENT_EVENT, onSent);
    return () => window.removeEventListener(OUTBOX_SENT_EVENT, onSent);
  }, [chat.isSaved, me.id, chatId]);

  useEffect(() => {
    if (loading) return;
    if (firstScroll.current) {
      firstScroll.current = false;
      endRef.current?.scrollIntoView();
      return;
    }
    const box = boxRef.current;
    if (!box) return;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 260;
    const lastOwn = messages[messages.length - 1]?.sender_id === me.id;
    if (nearBottom || lastOwn) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, me.id]);

  /* ---------- очистка записи ---------- */
  useEffect(
    () => () => {
      window.clearInterval(recTimer.current);
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
      window.clearInterval(videoRecTimer.current);
      videoRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
      videoStreamRef.current?.getTracks().forEach((t) => t.stop());
    },
    []
  );

  /* ---------- вложения до отправки ---------- */
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(
    () => () => {
      pendingRef.current.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
      });
    },
    []
  );

  /* При смене чата не тащим неотправленные вложения в другой чат. */
  useEffect(() => {
    clearPendingAttachments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  function clearPendingAttachments() {
    setPending((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
      });
      return [];
    });
  }

  function removePendingAttachment(id: string) {
    setPending((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }

  /** Добавить выбранные файлы в очередь — без немедленной отправки. */
  function stageFiles(files: FileList | null) {
    if (!files || !files.length) return;
    const accepted: PendingAttachment[] = [];
    for (const file of Array.from(files)) {
      const kind: PendingAttachment["kind"] | null = file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("video/")
          ? "video"
          : null;
      if (!kind) continue;
      if (kind === "video" && file.size > MAX_VIDEO_BYTES) {
        flashError("Видео больше 250 МБ — выберите файл поменьше", 6000);
        continue;
      }
      if (pending.length + accepted.length >= MAX_ATTACHMENTS) {
        flashError(`Можно прикрепить не больше ${MAX_ATTACHMENTS} файлов`);
        break;
      }
      accepted.push({
        id: uuid(),
        file,
        kind,
        previewUrl: kind === "image" ? URL.createObjectURL(file) : "",
      });
    }
    if (accepted.length) {
      setPending((prev) => [...prev, ...accepted]);
      // Фокус в поле ввода — чтобы сразу можно было добавить подпись.
      textRef.current?.focus();
    }
  }

  function flashError(msg: string, ms = 3600) {
    setSendError(msg);
    window.clearTimeout(errTimer.current);
    errTimer.current = window.setTimeout(() => setSendError(null), ms);
  }

  /** Очистить поле ввода после успешной отправки. */
  function resetComposer() {
    uncontrolledText.current = "";
    setHasText(false);
    const ta = textRef.current;
    if (ta) {
      ta.value = "";
      ta.style.height = "auto";
    }
    autoResize();
  }

  /* ---------- отправка ---------- */

  /** Поставить текстовое/стикер-сообщение в офлайн-очередь (outbox в local_chats_winchat.json)
   *  и сразу показать его в ленте pending-копией: под ним крутится «Отправляется…». */
  function queueOfflineText(content: string, stickerUrl: string | null) {
    const clientId = uuid();
    const createdAt = new Date().toISOString();
    queuePending(me.id, {
      clientId,
      chatId,
      senderId: me.id,
      content: content || null,
      sticker_url: stickerUrl,
      created_at: createdAt,
    });
    const m: Message = {
      id: pendingMessageId(clientId),
      chat_id: chatId,
      sender_id: me.id,
      content: content || null,
      image_url: null,
      sticker_url: stickerUrl,
      audio_url: null,
      audio_duration: null,
      video_url: null,
      video_duration: null,
      created_at: createdAt,
    };
    setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    onActivity(m);
    resetComposer();
  }

  async function send(opts?: {
    image?: File;
    /** Готовая ссылка на стикер с sticker-сервера. */
    stickerUrl?: string;
    audio?: Blob;
    seconds?: number;
    video?: Blob;
    videoSeconds?: number;
    videoMime?: string;
    videoExt?: string;
    /** true — видеокружок (круглый), false — обычное видео из галереи. */
    videoCircle?: boolean;
  }): Promise<boolean> {
    const ta = textRef.current;
    // Читаем актуальное значение из DOM — на мобильных Android при IME-вводе
    // uncontrolledText может быть устаревшим, пока не сработает compositionend.
    const content = (ta?.value ?? uncontrolledText.current).trim();
    if (!content && !opts?.image && !opts?.stickerUrl && !opts?.audio && !opts?.video) return false;
    if (!canPost) {
      flashError("В канале писать могут только администраторы");
      return false;
    }
    if (sending) return false;
    /* Нет сети: текст и стикеры сразу в очередь — сообщение появится в ленте
       с анимацией отправки и уйдёт сам, когда сеть вернётся. Медиа не
       очередим (файлы не переживут перезапуск в очереди) — им нужен интернет. */
    if (
      !chat.isSaved &&
      !opts?.image &&
      !opts?.audio &&
      !opts?.video &&
      !navigator.onLine
    ) {
      queueOfflineText(content, opts?.stickerUrl ?? null);
      return true;
    }
    setSending(true);
    try {
      let image_url: string | null = null;
      let sticker_url: string | null = opts?.stickerUrl ?? null;
      let audio_url: string | null = null;
      let audio_duration: number | null = null;
      let video_url: string | null = null;
      let video_duration: number | null = null;
      const storageBase = chat.isSaved ? `saved/${me.id}` : chatId;

      if (opts?.image) {
        setUploading(true);
        const ext = (opts.image.name.split(".").pop() || "jpg").toLowerCase();
        const path = `${storageBase}/${uuid()}.${ext}`;
        image_url = await filesUpload("attachments", path, opts.image, opts.image.type || "image/jpeg");
      }

      if (opts?.audio) {
        setUploading(true);
        const path = `${storageBase}/voice/${uuid()}.webm`;
        audio_url = await filesUpload("attachments", path, opts.audio, "audio/webm");
        audio_duration = opts.seconds ?? 0;
      }

      if (opts?.video) {
        setUploading(true);
        const mime = opts.videoMime || opts.video.type || "video/webm";
        const ext = opts.videoExt || (mime.includes("mp4") ? "mp4" : "webm");
        const path = `${storageBase}/video/${opts.videoCircle ? "circle" : "file"}/${uuid()}.${ext}`;
        video_url = await filesUpload("video-attachments", path, opts.video, mime);
        video_duration = Math.round(opts.videoSeconds ?? 0);
      }

      // Локальные заметки не пишем в базу — только в localStorage.
      if (chat.isSaved) {
        const m: Message = {
          id: uuid(),
          chat_id: chatId,
          sender_id: me.id,
          content: content || null,
          image_url,
          sticker_url,
          audio_url,
          audio_duration,
          video_url,
          video_duration,
          created_at: new Date().toISOString(),
        };
        // Сохраняем синхронно и сразу показываем — иначе событие синхронизации
        // успевало прочитать старый localStorage и откатить сообщение.
        const next = [...messagesRef.current, m];
        messagesRef.current = next;
        persistSavedNotes(me.id, next);
        setMessages(next);
        notifySavedNotesChanged(me.id);
        onActivity(m);
        resetComposer();
        return true;
      }

      const { data, error } = await supabase
        .from("messages")
        .insert({
          chat_id: chatId,
          sender_id: me.id,
          content: content || null,
          image_url,
          sticker_url,
          audio_url,
          audio_duration,
          video_url,
          video_duration,
        })
        .select()
        .single();
      if (error) throw error;

      const m = data as Message;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      onActivity(m);
      resetComposer();
      return true;
    } catch {
      /* Сервер недоступен, а сообщение текстовое — в очередь вместо ошибки:
         под ним будет спиннер, отправится при появлении сети. */
      if (
        !chat.isSaved &&
        !opts?.image &&
        !opts?.audio &&
        !opts?.video &&
        (content || opts?.stickerUrl)
      ) {
        queueOfflineText(content, opts?.stickerUrl ?? null);
        return true;
      }
      flashError(
        opts?.stickerUrl
          ? "Не удалось отправить стикер"
          : opts?.video
            ? "Не удалось отправить видео"
            : opts?.audio
              ? "Не удалось отправить голосовое"
              : opts?.image
                ? "Не удалось отправить фото"
                : "Не удалось отправить сообщение"
      );
      return false;
    } finally {
      setSending(false);
      setUploading(false);
    }
  }

  /* ---------- видео из галереи: сжимаем перед отправкой ---------- */
  async function sendVideoFile(file: File): Promise<boolean> {
    if (sending || compressing) return false;
    if (file.size > MAX_VIDEO_BYTES) {
      flashError("Видео больше 250 МБ — выберите файл поменьше", 6000);
      return false;
    }
    setCompressing(true);
    setCompressPct(0);
    try {
      const result = await compressVideo(file, (p) => setCompressPct(p));
      return await send({
        video: result.blob,
        videoSeconds: result.duration,
        videoMime: result.mime,
        videoExt: result.ext,
      });
    } catch (err) {
      flashError(
        err instanceof Error && err.message
          ? err.message
          : "Не удалось обработать видео — попробуйте другой файл",
        6000
      );
      return false;
    } finally {
      setCompressing(false);
      setCompressPct(0);
    }
  }

  /**
   * Отправить всё, что стоит в очереди вложений.
   * Подпись уходит с первым файлом, остальные — следом отдельными сообщениями
   * (схема сообщения хранит одно медиа на запись).
   */
  async function sendPending() {
    if (sending || compressing) return;
    if (!pending.length) {
      await send();
      return;
    }
    for (const item of pending) {
      const ok =
        item.kind === "video"
          ? await sendVideoFile(item.file)
          : await send({ image: item.file });
      if (!ok) break;
      removePendingAttachment(item.id);
    }
  }

  /* ---------- голосовые ---------- */
  async function startRecording() {
    if (recording) return;

    /* В Electron-обёртке (EXE/APK) нет HTTPS-ограничения — проверяем только API */
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return flashError(
        "Запись голоса недоступна в этом браузере. Откройте WinChat в актуальном Chrome, Safari или Firefox — а не во встроенном браузере мессенджера или соцсети.",
        9000
      );
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      cancelledRec.current = false;

      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        window.clearInterval(recTimer.current);
        const seconds = recSecondsRef.current;
        setRecording(false);
        setRecSeconds(0);
        if (cancelledRec.current) return;
        if (seconds < 1) return flashError("Слишком короткое сообщение");
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        send({ audio: blob, seconds });
      };

      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      setRecSeconds(0);
      recSecondsRef.current = 0;
      recTimer.current = window.setInterval(() => {
        recSecondsRef.current += 1;
        setRecSeconds(recSecondsRef.current);
        if (recSecondsRef.current >= 120) stopRecording();
      }, 1000);
    } catch (err) {
      const name = (err as DOMException)?.name ?? "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        flashError(
          "Доступ к микрофону запрещён. Разрешите его: иконка замка слева от адреса сайта → Микрофон → «Разрешить», затем попробуйте снова.",
          9000
        );
      } else if (name === "NotFoundError") {
        flashError("Микрофон не найден — подключите устройство и попробуйте снова.", 6000);
      } else if (name === "NotReadableError" || name === "AbortError") {
        flashError("Микрофон занят другим приложением. Закройте его и повторите.", 6000);
      } else {
        flashError("Не удалось получить доступ к микрофону.", 5000);
      }
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function cancelRecording() {
    cancelledRec.current = true;
    stopRecording();
  }

  /* ---------- видеокружки ---------- */
  async function startVideoRecording() {
    if (videoRecording) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      return flashError(
        "Запись видео недоступна. Откройте WinChat в актуальном Chrome, Safari или Firefox.",
        9000
      );
    }

    try {
      // audio: { echoCancellation: true } — на Android при audio:true без
      // ограничений WebView иногда не отдаёт аудио-трек в поток.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: { echoCancellation: true, noiseSuppression: false },
      });
      videoStreamRef.current = stream;

      // Проверяем, что аудио-дорожка реально получена
      if (stream.getAudioTracks().length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        return flashError(
          "Нет доступа к микрофону. Дайте разрешёние микрофона и повторите запись.",
          7000
        );
      }

      // Подключаем поток к превью
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }

      // Явно собираем микс видео + аудио, чтобы MediaRecorder гарантированно
      // писал звуковую дорожку (в WebView some devices теряют audio из raw stream).
      let recStream: MediaStream = stream;
      const audioTracks = stream.getAudioTracks();
      const videoTrack = stream.getVideoTracks()[0];
      if (audioTracks.length > 0 && typeof AudioContext !== "undefined") {
        try {
          const ctx = new AudioContext();
          const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
          const dest = ctx.createMediaStreamDestination();
          src.connect(dest);
          const mixed = new MediaStream();
          if (videoTrack) mixed.addTrack(videoTrack);
          dest.stream.getAudioTracks().forEach((t) => mixed.addTrack(t));
          recStream = mixed;
        } catch {
          recStream = stream;
        }
      }

      // Подбираем mimeType с аудиокодеком Opus — без него Chrome на Android
      // пишет webm только с видеодорожкой.
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
          ? "video/webm;codecs=vp8,opus"
          : MediaRecorder.isTypeSupported("video/webm;codecs=h264,aac")
            ? "video/webm;codecs=h264,aac"
            : "video/webm";
      const rec = new MediaRecorder(recStream, { mimeType: mime, videoBitsPerSecond: 1_500_000 });
      videoChunksRef.current = [];
      videoCancelledRec.current = false;

      rec.ondataavailable = (e) => e.data.size > 0 && videoChunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        videoStreamRef.current = null;
        window.clearInterval(videoRecTimer.current);
        const seconds = videoRecSecondsRef.current;
        setVideoRecording(false);
        setVideoRecSeconds(0);
        if (videoCancelledRec.current) return;
        if (seconds < 1) return flashError("Слишком короткое сообщение");
        const blob = new Blob(videoChunksRef.current, { type: "video/webm" });
        send({ video: blob, videoSeconds: seconds, videoCircle: true });
      };

      videoRecorderRef.current = rec;
      rec.start(250); // ondataavailable каждые 250мс — надёжнее для звука
      setVideoRecording(true);
      setVideoRecSeconds(0);
      videoRecSecondsRef.current = 0;
      videoRecTimer.current = window.setInterval(() => {
        videoRecSecondsRef.current += 1;
        setVideoRecSeconds(videoRecSecondsRef.current);
        if (videoRecSecondsRef.current >= 60) stopVideoRecording();
      }, 1000);
    } catch (err) {
      const name = (err as DOMException)?.name ?? "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        flashError(
          "Доступ к камере запрещён. Разрешите его, затем попробуйте снова.",
          9000
        );
      } else if (name === "NotFoundError") {
        flashError("Камера не найдена.", 6000);
      } else {
        flashError("Не удалось получить доступ к камере.", 5000);
      }
    }
  }

  function stopVideoRecording() {
    if (videoRecorderRef.current?.state === "recording") videoRecorderRef.current.stop();
  }

  function cancelVideoRecording() {
    videoCancelledRec.current = true;
    stopVideoRecording();
  }

  function removeMessage(id: string) {
    /* Неотправленное сообщение: убираем из ленты и из очереди outbox. */
    if (isPendingMessageId(id)) {
      removePending(me.id, id.slice("pending:".length));
      setMessages((prev) => prev.filter((x) => x.id !== id));
      return;
    }
    if (chat.isSaved) {
      const next = messagesRef.current.filter((x) => x.id !== id);
      messagesRef.current = next;
      persistSavedNotes(me.id, next);
      setMessages(next);
      notifySavedNotesChanged(me.id);
      return;
    }
    setMessages((prev) => prev.filter((x) => x.id !== id));
    supabase
      .from("messages")
      .delete()
      .eq("id", id)
      .then(() => undefined);
  }

  /* ---------- редактирование сообщений ---------- */
  function startEdit(m: Message) {
    setEditingId(m.id);
    setEditingText(m.content ?? "");
    setSendError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingText("");
  }

  async function saveEdit(m: Message) {
    const text = editingText.trim();
    if (!text && !m.image_url && !m.audio_url && !m.video_url) {
      return flashError("Сообщение не может быть пустым");
    }
    setEditBusy(true);
    try {
      if (chat.isSaved) {
        const editedAt = new Date().toISOString();
        const next = messagesRef.current.map((x) =>
          x.id === m.id ? { ...x, content: text || null, edited_at: editedAt } : x
        );
        messagesRef.current = next;
        persistSavedNotes(me.id, next);
        setMessages(next);
        notifySavedNotesChanged(me.id);
        cancelEdit();
        return;
      }

      const { data, error } = await supabase.rpc("edit_wintozo_message", {
        _user_id: me.id,
        _message_id: m.id,
        _content: text,
      });
      if (error) throw error;

      const res = data as {
        ok: boolean;
        content?: string | null;
        edited_at?: string;
        error?: string;
      };
      if (!res.ok) return flashError(res.error || "Не удалось изменить сообщение");

      const editedAt = res.edited_at ?? new Date().toISOString();
      setMessages((prev) =>
        prev.map((x) =>
          x.id === m.id
            ? { ...x, content: res.content ?? (text || null), edited_at: editedAt }
            : x
        )
      );
      cancelEdit();
    } catch {
      flashError("Не удалось изменить сообщение");
    } finally {
      setEditBusy(false);
    }
  }

  function notifyTyping() {
    if (chat.isSaved || !canPost) return;
    const now = Date.now();
    if (now - lastTypingSent.current < 1500) return;
    lastTypingSent.current = now;
    channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user: me.id, name: chat.isGroup ? me.nickname : "" },
    });
  }

  function autoResize() {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 128) + "px";
  }

  /* ---------- лента ---------- */
  const rows: ReactElement[] = [];
  messages.forEach((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const own = m.sender_id === me.id;
    const sender = memberById.get(m.sender_id) ?? chat.other ?? null;
    const showDate = !prev || !sameDay(prev.created_at, m.created_at);
    const groupedPrev =
      !!prev &&
      prev.sender_id === m.sender_id &&
      sameDay(prev.created_at, m.created_at) &&
      +new Date(m.created_at) - +new Date(prev.created_at) < GROUP_WINDOW;
    const groupedNext =
      !!next &&
      next.sender_id === m.sender_id &&
      sameDay(next.created_at, m.created_at) &&
      +new Date(next.created_at) - +new Date(m.created_at) < GROUP_WINDOW;

    if (showDate) {
      rows.push(
        <div key={`d-${m.id}`} className="my-5 flex justify-center">
          <span
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[11px] font-bold",
              youMode
                ? "you-date-chip"
                : "bg-black/6 text-black/50"
            )}
          >
            {dateLabel(m.created_at)}
          </span>
        </div>
      );
    }

    const callEntry = parseCallContent(m.content);
    if (callEntry) {
      const view = callLogView(callEntry, own);
      const CallIcon =
        view.icon === "missed"
          ? PhoneMissed
          : view.icon === "out"
            ? PhoneOutgoing
            : view.icon === "in"
              ? PhoneIncoming
              : view.icon === "off"
                ? PhoneOff
                : Phone;
      rows.push(
        <div key={m.id} className="my-3 flex justify-center">
          <div
            className={cn(
              "flex max-w-[92%] items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-semibold",
              youMode ? "you-date-chip" : "bg-black/5 text-black/55",
              view.icon === "missed" && !youMode && "bg-red-500/10 text-red-600"
            )}
          >
            <CallIcon className="h-4 w-4 shrink-0" strokeWidth={2.1} />
            <span className="truncate">{view.title}</span>
            {view.kind === "video" && (
              <Video className="h-3.5 w-3.5 shrink-0 opacity-50" strokeWidth={2} />
            )}
            {view.duration > 0 && (
              <span className="shrink-0 font-mono text-[11px] opacity-70">
                {formatDuration(view.duration)}
              </span>
            )}
            <span className="shrink-0 font-mono text-[10px] opacity-50">
              {formatTime(m.created_at)}
            </span>
          </div>
        </div>
      );
      return;
    }

    rows.push(
      <div
        key={m.id}
        className={cn(
          "group flex items-end gap-2",
          own ? "justify-end" : "justify-start",
          groupedNext ? "mb-1" : "mb-3.5"
        )}
      >
        {!own &&
          (groupedNext ? (
            <div className="w-9 shrink-0" />
          ) : (
            <Avatar profile={sender} size="sm" className="mb-0.5" />
          ))}

        {own && (
          <div className="mb-2 flex items-center gap-0.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
            {m.content && (
              <button
                onClick={() => startEdit(m)}
                className="rounded-full p-1.5 text-black/25 transition hover:bg-accent/10 hover:text-accent"
                aria-label="Редактировать сообщение"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={() => removeMessage(m.id)}
              className="rounded-full p-1.5 text-black/25 transition hover:bg-red-500/10 hover:text-red-500"
              aria-label="Удалить сообщение"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="animate-msg-in max-w-[78%] sm:max-w-[65%]">
          <div
            className={cn(
              "overflow-hidden rounded-[20px] text-[15px] leading-relaxed font-medium",
              m.sticker_url
                ? "bg-transparent p-0"
                : cn(
                    m.image_url || m.audio_url || m.video_url ? "p-1.5" : "px-4 py-2.5",
                    own
                      ? youMode
                        ? "you-msg-own"
                        : "rounded-br-lg bg-ink text-white"
                      : youMode
                        ? "you-msg-other"
                        : "rounded-bl-lg bg-white text-ink shadow-sm ring-1 ring-black/8"
                  )
            )}
          >
            {chat.isGroup && !own && !groupedPrev && (
              <p
                className={cn(
                  "mb-0.5 flex items-center gap-1 text-[12px] font-bold",
                  youMode ? "text-[var(--you-primary)]" : "text-accent",
                  (m.image_url || m.audio_url || m.video_url) && "px-2.5 pt-1"
                )}
              >
                {sender?.nickname || "Участник"}
                {isVerified(sender) && <Verified size="xs" className="h-3 w-3" level={badgeLevel(sender)} />}
              </p>
            )}

            {m.sticker_url && (
              <button
                type="button"
                onClick={() => setStickerToSave(m.sticker_url!)}
                className="group/sticker relative block cursor-pointer"
                title="Сохранить стикер себе"
                aria-label="Сохранить стикер себе"
              >
                <img
                  src={m.sticker_url}
                  alt="Стикер"
                  loading="lazy"
                  className="h-32 w-32 object-contain drop-shadow-md transition group-hover/sticker:scale-[1.03] sm:h-40 sm:w-40"
                />
                <span className="absolute right-1 bottom-1 flex h-7 w-7 items-center justify-center rounded-full bg-ink/75 text-white opacity-0 backdrop-blur-sm transition group-hover/sticker:opacity-100">
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </button>
            )}

            {m.audio_url && (
              <div className="px-1.5">
                <AudioMessage
                  src={m.audio_url}
                  duration={m.audio_duration}
                  seed={m.id}
                  own={own}
                />
              </div>
            )}

            {m.video_url && (
              <div className="px-1.5">
                {isCircleVideoUrl(m.video_url) ? (
                  <VideoCircle
                    src={m.video_url}
                    duration={m.video_duration}
                    own={own}
                    onDownload={() => void saveMediaFile(m.video_url!, "video")}
                  />
                ) : (
                  <VideoMessage
                    src={m.video_url}
                    duration={m.video_duration}
                    own={own}
                    onDownload={() => void saveMediaFile(m.video_url!, "video")}
                  />
                )}
              </div>
            )}

            {m.image_url && (
              <div className="group/image relative overflow-hidden rounded-2xl">
                <button
                  onClick={() => setLightbox(m.image_url)}
                  className="relative block cursor-zoom-in overflow-hidden"
                  aria-label="Открыть фотографию"
                >
                  <img
                    src={m.image_url}
                    alt="Фотография"
                    loading="lazy"
                    className="max-h-72 w-auto max-w-full object-cover transition hover:opacity-95"
                  />
                  {!m.content && (
                    <span className="absolute right-2.5 bottom-2.5 rounded-full bg-black/55 px-2 py-0.5 font-mono text-[10px] text-white">
                      {formatTime(m.created_at)}
                    </span>
                  )}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void saveMediaFile(m.image_url!, "photo");
                  }}
                  disabled={downloading === m.image_url}
                  className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-100 backdrop-blur-sm transition hover:bg-black/75 disabled:opacity-60 sm:opacity-0 sm:group-hover/image:opacity-100"
                  aria-label="Скачать фото в DCIM/WinChat/Photos"
                  title="Скачать в DCIM/WinChat/Photos"
                >
                  {downloading === m.image_url ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </button>
              </div>
            )}

            {editingId === m.id ? (
              <div
                className={cn(
                  "px-2.5 pt-1.5 pb-1",
                  !(m.image_url || m.audio_url || m.video_url) && "px-3"
                )}
              >
                <textarea
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  rows={Math.min(5, Math.max(2, Math.ceil(editingText.length / 42)))}
                  autoFocus
                  className={cn(
                    "w-full resize-none rounded-xl px-2.5 py-2 text-[14px] font-medium outline-none",
                    own
                      ? "bg-white/10 text-white placeholder:text-white/40"
                      : "bg-paper text-ink placeholder:text-black/35"
                  )}
                  placeholder="Текст сообщения"
                />
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <button
                    onClick={cancelEdit}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[11px] font-bold transition",
                      own ? "text-white/70 hover:bg-white/10" : "text-black/50 hover:bg-black/5"
                    )}
                  >
                    Отмена
                  </button>
                  <button
                    onClick={() => saveEdit(m)}
                    disabled={editBusy}
                    className={cn(
                      "flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50",
                      own ? "bg-white text-ink hover:bg-white/90" : "bg-ink text-white hover:bg-black"
                    )}
                  >
                    {editBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3" />
                    )}
                    Сохранить
                  </button>
                </div>
              </div>
            ) : (
              m.content && (
                <p
                  className={cn(
                    "break-words whitespace-pre-wrap",
                    (m.image_url || m.audio_url || m.video_url || m.sticker_url) &&
                      "px-2.5 pt-1.5 pb-1"
                  )}
                >
                  {m.content}
                  <span
                    className={cn(
                      "float-right mt-3 ml-3 font-mono text-[10px]",
                      m.sticker_url ? "text-black/40" : own ? "text-white/45" : "text-black/35"
                    )}
                  >
                    {formatTime(m.created_at)}
                    {m.edited_at ? " · изм." : ""}
                  </span>
                </p>
              )
            )}

            {m.audio_url && !m.content && (
              <p
                className={cn(
                  "px-3 pb-1 text-right font-mono text-[10px]",
                  own ? "text-white/45" : "text-black/35"
                )}
              >
                {formatTime(m.created_at)}
              </p>
            )}
          </div>

          {/* Неотправленное (очередь из local_chats_winchat.json): маленькая
              анимация загрузки под сообщением, пока нет сети. */}
          {isPendingMessageId(m.id) && (
            <div
              className={cn(
                "mt-1 flex items-center gap-1 text-[10px] font-semibold",
                own ? "justify-end" : "justify-start",
                youMode ? "text-[var(--you-on-surface-variant)]" : "text-black/40"
              )}
            >
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              Отправляется…
            </div>
          )}
        </div>
      </div>
    );
  });

  const saveMediaFile = async (url: string, kind: "photo" | "video") => {
    setDownloading(url);
    try {
      const result = await downloadMedia(url, kind);
      setSavedHint(result.message);
      window.clearTimeout(savedHintTimer.current);
      savedHintTimer.current = window.setTimeout(() => setSavedHint(null), 3600);
    } finally {
      setDownloading(null);
    }
  };

  useEffect(
    () => () => {
      window.clearTimeout(savedHintTimer.current);
    },
    []
  );

  const statusLine = chat.isSaved ? (
    "Личные заметки — хранятся на этом устройстве"
  ) : typingName ? (
    <TypingLabel who={chat.isGroup ? typingName || undefined : undefined} />
  ) : chat.isChannel ? (
    `${chat.members.length} подписчиков${canPost ? "" : " · только администраторы пишут"}`
  ) : chat.isGroup ? (
    `${chat.members.length} участников`
  ) : online ? (
    "в сети"
  ) : (
    `@${chat.other?.username ?? ""}`
  );

  return (
    <div className={cn("flex h-full flex-col", youMode ? "you-chat" : "bg-paper")}>
      {/* Шапка */}
      <header
        className={cn(
          "flex items-center gap-2 px-3 py-2 backdrop-blur sm:gap-3 sm:px-4 sm:py-3",
          youMode
            ? "you-appbar rounded-b-[24px] border-b"
            : "border-b border-black/8 bg-white/70"
        )}
      >
        <button
          onClick={onBack}
          className={cn(
            "-ml-1 rounded-full p-2 transition md:hidden",
            youMode
              ? "you-fab h-10 w-10 shrink-0"
              : "hover:bg-black/5"
          )}
          aria-label="Назад к чатам"
        >
          <ArrowLeft className={youMode ? "h-5 w-5" : "h-5 w-5"} />
        </button>
        <button
          onClick={onOpenInfo}
          disabled={chat.isSaved}
          className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
        >
          <Avatar
            name={chat.title}
            avatarUrl={chat.avatarUrl}
            seed={chatSeed(chat)}
            group={chat.isGroup}
            channel={chat.isChannel}
            online={chat.isGroup || chat.isSaved ? null : online}
          />
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-1 text-[16px] font-extrabold tracking-tight">
              {chat.isSaved && (
                <Star
                  className="mr-0.5 h-4 w-4 shrink-0 text-amber-500"
                  fill="currentColor"
                  strokeWidth={1.8}
                />
              )}
              {chat.isGroup && (
                chat.isChannel ? (
                  <Megaphone className="mr-0.5 h-3.5 w-3.5 shrink-0 text-black/40" />
                ) : (
                  <Users className="mr-0.5 h-3.5 w-3.5 shrink-0 text-black/40" />
                )
              )}
              <span className="truncate">{chat.title}</span>
              {chat.verified && <Verified size="sm" level="full" />}
              {!chat.isGroup && !chat.isSaved && isVerified(chat.other) && (
                <Verified size="sm" level={badgeLevel(chat.other)} />
              )}
            </p>
            <p
              className={cn(
                "truncate text-xs font-semibold",
                typingName !== null
                  ? youMode
                    ? "text-[var(--you-primary)]"
                    : "text-accent"
                  : online && !chat.isGroup
                    ? youMode
                      ? "text-[var(--you-on-surface-variant)]"
                      : "text-emerald-600"
                    : "text-black/40"
              )}
            >
              {statusLine}
            </p>
          </div>
        </button>
        {chat.isSaved ? (
          <span
            className="rounded-full p-2 text-amber-500"
            title="Заметки хранятся только на этом устройстве"
            aria-label="Локальные заметки"
          >
            <Star className="h-5 w-5" fill="currentColor" strokeWidth={1.8} />
          </span>
        ) : (
          <button
            onClick={onOpenInfo}
            className={cn(
              "rounded-full p-2 transition",
              youMode
                ? "text-[var(--you-on-surface-variant)] hover:bg-[var(--you-secondary-container)] hover:text-[var(--you-on-secondary-container)]"
                : "text-black/40 hover:bg-black/5 hover:text-ink"
            )}
            aria-label="Информация о чате"
          >
            <Info className="h-5 w-5" strokeWidth={1.9} />
          </button>
        )}

        {/* Звонки: доступны всем в личных чатах (группы/заметки — звонков не бывает) */}
        {!chat.isSaved && !chat.isGroup && chat.other && (
          <>
            <button
              onClick={() => void calls.startCall(chat, "voice")}
              className={cn(
                "rounded-full p-2 transition",
                youMode
                  ? "text-[var(--you-on-surface-variant)] hover:bg-[var(--you-secondary-container)] hover:text-[var(--you-primary)]"
                  : "text-black/40 hover:bg-black/5 hover:text-ink"
              )}
              aria-label="Голосовой звонок"
              title="Голосовой звонок"
            >
              <Phone className="h-5 w-5" strokeWidth={1.9} />
            </button>
            <button
              onClick={() => void calls.startCall(chat, "video")}
              className={cn(
                "rounded-full p-2 transition",
                youMode
                  ? "text-[var(--you-on-surface-variant)] hover:bg-[var(--you-secondary-container)] hover:text-[var(--you-primary)]"
                  : "text-black/40 hover:bg-black/5 hover:text-ink"
              )}
              aria-label="Видеозвонок"
              title="Видеозвонок"
            >
              <Video className="h-5 w-5" strokeWidth={1.9} />
            </button>
          </>
        )}
      </header>

      {/* Лента */}
      <div ref={boxRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-[820px]">
          {loading ? (
            youMode ? (
              /* Material You-скелет загрузки ленты сообщений */
              <div className="py-6" aria-label="Загружаем переписку">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="you-skel-row"
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    <span
                      className={
                        i % 2 ? "you-skel-bubble you-skel-bubble-own" : "you-skel-bubble you-skel-bubble-other"
                      }
                      style={{ width: i % 2 ? "42%" : "58%" }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2.5 pt-24 text-sm font-semibold">
                <Loader2 className="h-4 w-4 animate-spin" />
                Загружаем переписку…
              </div>
            )
          ) : messages.length === 0 ? (
            <div className="animate-fade-in flex flex-col items-center pt-20 text-center">
              <div
                className={cn(
                  "flex h-20 w-20 items-center justify-center rounded-[26px] shadow-lg",
                  youMode
                    ? "you-logo"
                    : "bg-white shadow-sm ring-1 ring-black/8"
                )}
              >
                <MessageCircle
                  className={cn("h-8 w-8", youMode ? "text-white" : "text-black/30")}
                  strokeWidth={1.6}
                />
              </div>
              <p className="mt-4 text-[17px] font-extrabold tracking-tight">
                {chat.isSaved ? "Заметок пока нет" : "Сообщений пока нет"}
              </p>
              <p
                className={cn(
                  "mt-1 max-w-[280px] text-[13px] leading-relaxed font-medium",
                  youMode ? "text-[var(--you-on-surface-variant)]" : "text-black/45"
                )}
              >
                {chat.isSaved
                  ? "Пишите сюда всё, что не хотите потерять. Заметки хранятся только на этом устройстве."
                  : chat.isChannel
                    ? canPost
                      ? `Напишите первое сообщение в канале «${chat.title}»`
                      : `В канале «${chat.title}» пока нет сообщений`
                    : chat.isGroup
                      ? `Начните обсуждение в группе «${chat.title}»`
                      : `Напишите первым — ${chat.title} будет приятно`}
              </p>
            </div>
          ) : (
            rows
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Ввод */}
      <footer
        className={cn(
          "px-2 py-2.5 backdrop-blur sm:px-8",
          youMode
            ? "you-bottombar rounded-t-[28px] border-t"
            : "border-t border-black/8 bg-white/70"
        )}
      >
        <div className="mx-auto max-w-[820px]">
          {sendError && (
            <p className="animate-fade-in mx-auto mb-2 flex max-w-lg items-start justify-center gap-1.5 text-center text-xs leading-relaxed font-bold text-red-600">
              <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
              <span>{sendError}</span>
            </p>
          )}

          {!canPost ? (
            <div className="flex items-center justify-center gap-2 rounded-[22px] border border-black/8 bg-black/[0.03] px-4 py-4 text-center text-[13px] font-semibold text-black/45">
              <Megaphone className="h-4 w-4 shrink-0" />
              Только администраторы канала могут писать
            </div>
          ) : videoRecording ? (
            /* --- Панель записи видеокружка --- */
            <div className="animate-fade-in flex items-center gap-3 rounded-[22px] border border-purple-500/25 bg-purple-500/8 px-4 py-2.5">
              {/* Миниатюра превью */}
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-black">
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
              </div>
              {/* Таймер */}
              <span className="font-mono text-sm font-bold text-purple-600 tabular-nums">
                {formatDuration(videoRecSeconds)}
              </span>
              {/* Анимированные полоски */}
              <span className="flex flex-1 items-center gap-[3px] overflow-hidden">
                {Array.from({ length: 28 }).map((_, i) => (
                  <span
                    key={i}
                    className="typing-dot w-[3px] rounded-full bg-purple-500/60"
                    style={{
                      height: `${8 + ((i * 7 + videoRecSeconds * 3) % 18)}px`,
                      animationDelay: `${i * 0.04}s`,
                    }}
                  />
                ))}
              </span>
              {/* Отмена */}
              <button
                onClick={cancelVideoRecording}
                className="rounded-full p-2 text-black/45 transition hover:bg-black/5 hover:text-ink"
                aria-label="Отменить запись видео"
              >
                <X className="h-4.5 w-4.5" />
              </button>
              {/* Отправить */}
              <button
                onClick={stopVideoRecording}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-500 text-white transition hover:bg-purple-600 active:scale-95"
                aria-label="Отправить видеокружок"
              >
                <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
              </button>
            </div>
          ) : recording ? (
            <div className="animate-fade-in flex items-center gap-3 rounded-[22px] border border-red-500/25 bg-red-500/8 px-4 py-2.5">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
              <span className="font-mono text-sm font-bold text-red-600 tabular-nums">
                {formatDuration(recSeconds)}
              </span>
              <span className="flex flex-1 items-center gap-[3px] overflow-hidden">
                {Array.from({ length: 28 }).map((_, i) => (
                  <span
                    key={i}
                    className="typing-dot w-[3px] rounded-full bg-red-500/60"
                    style={{
                      height: `${8 + ((i * 7 + recSeconds * 3) % 18)}px`,
                      animationDelay: `${i * 0.04}s`,
                    }}
                  />
                ))}
              </span>
              <button
                onClick={cancelRecording}
                className="rounded-full p-2 text-black/45 transition hover:bg-black/5 hover:text-ink"
                aria-label="Отменить запись"
              >
                <X className="h-4.5 w-4.5" />
              </button>
              <button
                onClick={stopRecording}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500 text-white transition hover:bg-red-600 active:scale-95"
                aria-label="Отправить голосовое"
              >
                <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 items-end gap-1 sm:gap-2">
              <div
                className={cn(
                  "flex min-w-0 flex-1 flex-col gap-1 px-1 py-1 transition sm:px-2 sm:py-1.5",
                  youMode
                    ? "you-composer"
                    : "rounded-[22px] border border-black/10 bg-white shadow-sm focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/10"
                )}
              >
                {pending.length > 0 && (
                  <div className="animate-fade-in flex w-full gap-2 overflow-x-auto px-1 pt-1 pb-0.5">
                    {pending.map((item) => (
                      <div
                        key={item.id}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-white/70 bg-white/70 shadow-sm"
                      >
                        {item.kind === "image" ? (
                          <img
                            src={item.previewUrl}
                            alt="Вложение"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-indigo-500/90 to-violet-600/90 text-white">
                            <Video className="h-5 w-5" strokeWidth={1.9} />
                            <span className="max-w-full truncate px-1 font-mono text-[8px] uppercase opacity-90">
                              {item.file.name.split(".").pop() || "video"}
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => removePendingAttachment(item.id)}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                          aria-label="Убрать вложение"
                        >
                          <X className="h-3 w-3" strokeWidth={2.6} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex w-full min-w-0 items-end gap-0.5 sm:gap-1">
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading || compressing || sending}
                  className={cn(
                    "shrink-0 rounded-full p-1.5 transition disabled:opacity-50 sm:p-2.5",
                    youMode
                      ? "text-[var(--you-on-surface-variant)] hover:text-[var(--you-primary)]"
                      : "text-black/40 hover:bg-black/5 hover:text-accent"
                  )}
                  aria-label="Прикрепить фото или видео"
                  title="Фото или видео"
                >
                  {uploading || compressing ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin sm:h-5 sm:w-5" />
                  ) : (
                    <ImagePlus className="h-4.5 w-4.5 sm:h-5 sm:w-5" strokeWidth={1.8} />
                  )}
                </button>
                <button
                  onClick={() => setStickerPickerOpen(true)}
                  disabled={compressing || sending}
                  className={cn(
                    "shrink-0 rounded-full p-1.5 transition disabled:opacity-50 sm:p-2.5",
                    youMode
                      ? "text-[var(--you-on-surface-variant)] hover:text-[var(--you-primary)]"
                      : "text-black/40 hover:bg-black/5 hover:text-accent"
                  )}
                  aria-label="Открыть меню стикеров"
                  title="Стикеры"
                >
                  <Sticker className="h-4.5 w-4.5 sm:h-5 sm:w-5" strokeWidth={1.8} />
                </button>
                <textarea
                  ref={textRef}
                  rows={1}
                  defaultValue=""
                  enterKeyHint="send"
                  onInput={(e) => {
                    const target = e.target as HTMLTextAreaElement;
                    uncontrolledText.current = target.value;
                    setHasText(target.value.trim().length > 0);
                    autoResize();
                    notifyTyping();
                  }}
                  onCompositionEnd={(e) => {
                    // После подтверждения IME (Gboard предиктивный ввод) — обновляем состояние
                    const target = e.target as HTMLTextAreaElement;
                    uncontrolledText.current = target.value;
                    setHasText(target.value.trim().length > 0);
                  }}
                  onFocus={() => {
                    // При возврате фокуса — синхронизируем с DOM
                    if (textRef.current) {
                      uncontrolledText.current = textRef.current.value;
                      setHasText(textRef.current.value.trim().length > 0);
                    }
                  }}
                  onKeyDown={(e) => {
                    // Enter во время IME-ввода (предиктивный ввод) не отправляет сообщение
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void sendPending();
                    }
                  }}
                  placeholder={chat.isSaved ? "Заметка" : "Сообщение"}
                  className={cn(
                    "max-h-32 min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-[14.5px] font-medium outline-none sm:px-2 sm:text-[15px]",
                    youMode
                      ? "placeholder:text-[var(--you-on-surface-variant)]"
                      : "placeholder:text-black/30"
                  )}
                />
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    stageFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                </div>
              </div>

              {hasText || pending.length > 0 ? (
                <button
                  onClick={() => void sendPending()}
                  disabled={sending || compressing}
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center transition active:scale-95 disabled:opacity-25 sm:h-11 sm:w-11",
                    youMode ? "you-fab" : "rounded-full bg-ink text-white hover:bg-black"
                  )}
                  aria-label={pending.length > 0 ? "Отправить вложения" : "Отправить сообщение"}
                >
                  {sending && !uploading ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  ) : (
                    <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
                  )}
                </button>
              ) : (
                <>
                  <button
                    onClick={startVideoRecording}
                    disabled={sending || compressing}
                    className={cn(
                      "hidden h-9 w-9 shrink-0 items-center justify-center transition active:scale-95 disabled:opacity-40 min-[380px]:flex sm:h-11 sm:w-11",
                      youMode
                        ? "you-fab-tonal"
                        : "rounded-full bg-purple-500 text-white hover:bg-purple-600"
                    )}
                    aria-label="Записать видеокружок"
                    title="Видеокружок"
                  >
                    <Video className="h-4.5 w-4.5 sm:h-5 sm:w-5" strokeWidth={1.9} />
                  </button>
                  <button
                    onClick={startRecording}
                    disabled={sending || compressing}
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center transition active:scale-95 disabled:opacity-40 sm:h-11 sm:w-11",
                      youMode ? "you-fab" : "rounded-full bg-ink text-white hover:bg-black"
                    )}
                    aria-label="Записать голосовое сообщение"
                    title="Голосовое сообщение"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Mic className="h-4.5 w-4.5 sm:h-5 sm:w-5" strokeWidth={1.9} />
                    )}
                  </button>
                </>
              )}
            </div>
          )}

          <p className="mt-2 text-center font-mono text-[10px] tracking-wide text-black/30">
            {compressing
              ? `сжимаем видео… ${Math.round(compressPct * 100)}%`
              : uploading
                ? "загрузка вложения…"
                : pending.length > 0
                  ? `Прикреплено: ${pending.length} — добавьте подпись и отправьте`
                  : recording
                  ? "идёт запись — нажмите стрелку, чтобы отправить"
                  : !canPost
                    ? "Писать в канал могут только администраторы"
                    : chat.isSaved
                      ? "Заметки видны только вам и хранятся на этом устройстве"
                      : "Enter — отправить · микрофон — голосовое"}
          </p>
        </div>
      </footer>

      {/* Меню стикеров */}
      {stickerPickerOpen && (
        <StickerPanel
          meId={me.id}
          mode="picker"
          onClose={() => setStickerPickerOpen(false)}
          onSend={(url) => void send({ stickerUrl: url })}
          onSaved={(message) => {
            setSavedHint(message);
            window.clearTimeout(savedHintTimer.current);
            savedHintTimer.current = window.setTimeout(() => setSavedHint(null), 3600);
          }}
        />
      )}

      {/* Сохранить полученный стикер себе */}
      {stickerToSave && (
        <StickerPanel
          meId={me.id}
          mode="save"
          saveUrl={stickerToSave}
          onClose={() => setStickerToSave(null)}
          onSaved={(message) => {
            setSavedHint(message);
            window.clearTimeout(savedHintTimer.current);
            savedHintTimer.current = window.setTimeout(() => setSavedHint(null), 3600);
          }}
        />
      )}

      {/* Просмотр фото */}
      {lightbox && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-ink/88 p-6"
          onClick={() => setLightbox(null)}
        >
          <div className="absolute top-5 right-5 flex items-center gap-2">
            <button
              className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
              onClick={(e) => {
                e.stopPropagation();
                if (lightbox) void saveMediaFile(lightbox, "photo");
              }}
              aria-label="Скачать фотографию в DCIM/WinChat/Photos"
              title="Скачать в DCIM/WinChat/Photos"
            >
              {downloading === lightbox ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Скачать</span>
            </button>
            <button
              className="rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"
              onClick={() => setLightbox(null)}
              aria-label="Закрыть просмотр"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <img
            src={lightbox}
            alt="Фотография"
            className="animate-scale-in max-h-[85vh] max-w-full rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Подсказка о сохранении файла */}
      {savedHint && (
        <div className="animate-slide-up pointer-events-none fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-center text-[12px] font-bold text-white shadow-2xl">
          {savedHint}
        </div>
      )}

      {/* Экран звонка */}
      {calls.status !== "idle" && (
        <CallOverlay
          status={calls.status}
          kind={calls.kind}
          peer={callPeer}
          title={chat.isGroup ? chat.title : null}
          peerStream={calls.peerStream}
          localStream={calls.localStream}
          elapsed={calls.elapsed}
          muted={calls.muted}
          camOff={calls.camOff}
          error={calls.error}
          onAccept={() => void calls.acceptCall()}
          onDecline={() => calls.declineCall()}
          onCancel={() => calls.endCall()}
          onEnd={() => calls.endCall()}
          onToggleMute={() => calls.toggleMute()}
          onToggleCamera={() => calls.toggleCamera()}
        />
      )}
    </div>
  );
}
