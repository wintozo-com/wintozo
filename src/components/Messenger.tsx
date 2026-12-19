import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  supabase,
  type ChatItem,
  type ChatRow,
  type Message,
  type Profile,
} from "../lib/supabase";
import { directKey, uuid } from "../lib/utils";
import Sidebar from "./Sidebar";
import ChatView from "./ChatView";
import SettingsModal from "./SettingsModal";
import CreateGroupModal from "./CreateGroupModal";
import ChatInfoModal from "./ChatInfoModal";
import AdminPanel from "./AdminPanel";
import AdminTerminal from "./AdminTerminal";
import CheckVersion from "./CheckVersion";
import YouBackdrop from "./YouBackdrop";
import LiquidGlassBackdrop from "./glass/LiquidGlassBackdrop";
import { cn } from "../utils/cn";
import { loadSavedNotes, SAVED_CHAT_ID } from "../lib/savedNotes";
import GamesHub from "./winchat/system/games/offline/GamesHub";
import { buildGamesChat, GAMES_CHAT_ID } from "./winchat/system/games/offline/games";
import { isPhoneDevice } from "../lib/oobe";
import type { DeviceAccount } from "../lib/accounts";
import { callLogPreview, parseCallContent } from "../lib/callMessages";
import { requestNotifyPermission, showMessageNotificationIfHidden } from "../lib/notify";
import {
  flushOutbox,
  getChatsCache,
  getPending,
  initLocalChatsFromFile,
  OFFLINE_FALLBACK_MS,
  saveChatsCache,
  saveLocalAccount,
} from "../lib/localChats";

/** Локальные чаты закреплены сверху («Избранное», затем «Игры»), остальные — по времени. */
const localTier = (c: ChatItem) => (c.isSaved ? 0 : c.isGames ? 1 : 2);
const bySavedThenDate = (a: ChatItem, b: ChatItem) =>
  localTier(a) - localTier(b) ||
  (b.updatedAt || "").localeCompare(a.updatedAt || "");

/** Локальный чат «Избранное»: в Supabase его нет, заметки лежат на устройстве. */
function buildSavedChat(userId: string): ChatItem {
  const notes = loadSavedNotes(userId);
  const last = notes.length ? notes[notes.length - 1] : null;
  return {
    id: SAVED_CHAT_ID,
    isGroup: false,
    isChannel: false,
    isOfficial: false,
    verified: false,
    myRole: "owner",
    memberRoles: {},
    title: "Избранное",
    description: "Личные заметки — хранятся на этом устройстве",
    avatarUrl: null,
    other: null,
    members: [],
    ownerId: userId,
    lastMessage: last,
    updatedAt: last?.created_at || "",
    isSaved: true,
  };
}

interface Props {
  me: Profile;
  onProfileSaved: (p: Profile) => void;
  onLogout: () => void;
  /** Ивент «Память о Wintozo»: показать плашку выбора интерфейса. */
  onShowLegacy?: () => void;
  /** Роут /settings — сразу открыть настройки при монтировании. */
  initialSettingsOpen?: boolean;
  /** Роут /settings/status/winpro — открыть настройки на вкладке WinPro. */
  initialSettingsTab?: "profile" | "customization" | "security" | "winpro" | "update";
  /** Открыть полноэкранные Android-настройки (роут /setting_phone). */
  forcePhoneSettings?: boolean;
  /** Режим WinChat You (Material You). */
  youMode?: boolean;
  /** Чат из адреса /themes/you/chat/:id. */
  initialChatId?: string | null;
  /** Обновить адрес при выборе чата в режиме You. */
  onYouChatRoute?: (chatId: string | null) => void;
  /** Выйти из WinChat You в обычный интерфейс. */
  onExitYou?: () => void;
  /** Смена аккаунта на этом устройстве (Настройки → Безопасность → Сменить аккаунт). */
  onSwitchAccount?: (account: DeviceAccount) => boolean | void | Promise<boolean | void>;
  /** Открыть настройки по адресу /themes/you/settings. */
  onOpenYouSettings?: () => void;
  /** Настройки закрыли — вернуть адрес на /themes/you/chat. */
  onYouSettingsClosed?: () => void;
  /** Открыть чат по id из ссылки-приглашения (/channel/invite/<code>, /group/invite/<code>). */
  inviteChatId?: string | null;
}

function Placeholder({ youMode }: { youMode?: boolean }) {
  return (
    <div
      className={cn(
        "dot-grid-dark flex h-full flex-col items-center justify-center gap-5 text-center",
        youMode ? "you-chat" : "bg-paper"
      )}
    >
      <div
        className={cn(
          "flex h-20 w-20 items-center justify-center overflow-hidden rounded-[26px] text-3xl font-extrabold shadow-xl",
          youMode ? "you-logo" : "bg-ink text-white"
        )}
      >
        {youMode ? (
          <img src="/logo.jpg" alt="WinChat" className="h-full w-full object-cover" />
        ) : (
          "W"
        )}
      </div>
      <div>
        <p className="text-xl font-extrabold tracking-tight">WinChat</p>
        <p
          className={cn(
            "mt-2 max-w-[320px] text-sm leading-relaxed font-medium",
            youMode ? "text-[var(--you-on-surface-variant)]" : "text-black/45"
          )}
        >
          Выберите чат слева, найдите человека или соберите группу
        </p>
      </div>
    </div>
  );
}

export default function Messenger({
  me,
  onProfileSaved,
  onLogout,
  onShowLegacy,
  initialSettingsOpen = false,
  initialSettingsTab,
  forcePhoneSettings = false,
  youMode = false,
  initialChatId = null,
  onYouChatRoute,
  onExitYou,
  onSwitchAccount,
  onOpenYouSettings,
  onYouSettingsClosed,
  inviteChatId = null,
}: Props) {
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(initialChatId);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [settingsOpen, setSettingsOpen] = useState(initialSettingsOpen);
  const [groupOpen, setGroupOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [termOpen, setTermOpen] = useState(false);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const chatsRef = useRef<ChatItem[]>([]);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  /* Разрешение на уведомления: на Android — нативное, в браузере — Push API. */
  useEffect(() => {
    void requestNotifyPermission();
  }, [me.id]);

  /* ---------- высота под мобильную клавиатуру ---------- */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      if (window.innerWidth >= 768) {
        setViewportHeight(null);
        return;
      }
      setViewportHeight(vv.height);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  const isAdmin = me.username.toLowerCase() === "admin";
  const active = chats.find((c) => c.id === activeId) ?? null;

  /* ---------- WinChat You: адрес синхронизирует выбранный чат и настройки ---------- */
  useEffect(() => {
    if (youMode) setActiveId(initialChatId ?? null);
  }, [youMode, initialChatId]);

  useEffect(() => {
    if (initialSettingsOpen) setSettingsOpen(true);
  }, [initialSettingsOpen]);

  /* ---------- загрузка чатов ---------- */
  const loadChats = useCallback(async () => {
    await loadChatsForUser(me.id);
  }, [me.id]);

  const loadChatsFromServer = useCallback(async (userId: string) => {
    // «Избранное» и «Игры» — локальные чаты, в Supabase их нет:
    // заметки и игры с рекордами лежат только на этом устройстве.
    const savedItem = buildSavedChat(userId);
    const gamesItem = buildGamesChat(userId);

    const { data: mine } = await supabase
      .from("chat_members")
      .select("chat_id, role")
      .eq("user_id", userId);
    const membership = (mine as { chat_id: string; role: string }[]) || [];
    const ids = membership.map((r) => r.chat_id);
    const roleByChat = new Map(membership.map((r) => [r.chat_id, r.role]));
    if (!ids.length) {
      setChats([savedItem, gamesItem]);
      setLoadingChats(false);
      saveChatsCache(userId, []);
      return;
    }

    const [{ data: chatRows }, { data: memberRows }, { data: lastMsgs }] = await Promise.all([
      supabase.from("chats").select("*").in("id", ids),
      supabase.from("chat_members").select("chat_id, user_id, role, profiles(*)").in("chat_id", ids),
      supabase
        .from("messages")
        .select("*")
        .in("chat_id", ids)
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

    type MemberRow = { chat_id: string; user_id: string; role: string | null; profiles: Profile | Profile[] | null };
    const membersByChat = new Map<string, Profile[]>();
    const memberRolesByChat = new Map<string, Record<string, string>>();
    ((memberRows as unknown as MemberRow[]) || []).forEach((r) => {
      const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      if (!p) return;
      const list = membersByChat.get(r.chat_id) || [];
      list.push(p);
      membersByChat.set(r.chat_id, list);
      const roles = memberRolesByChat.get(r.chat_id) || {};
      roles[p.id] = r.role || "member";
      memberRolesByChat.set(r.chat_id, roles);
    });

    const lastByChat = new Map<string, Message>();
    ((lastMsgs as Message[]) || []).forEach((m) => {
      if (!lastByChat.has(m.chat_id)) lastByChat.set(m.chat_id, m);
    });

    const serverItems: ChatItem[] = ((chatRows as ChatRow[]) || [])
      .map((c) => {
        const members = membersByChat.get(c.id) || [];
        const other = c.is_group ? null : (members.find((p) => p.id !== userId) ?? null);
        if (!c.is_group && !other) return null;
        const last = lastByChat.get(c.id) || null;
        return {
          id: c.id,
          isGroup: !!c.is_group,
          isChannel: !!c.is_channel,
          isOfficial: !!c.is_official,
          verified: !!c.verified,
          myRole: roleByChat.get(c.id) ?? null,
          memberRoles: memberRolesByChat.get(c.id) ?? {},
          invite_code: c.invite_code ?? null,
          title: c.is_group ? c.title || (c.is_channel ? "Канал" : "Группа") : (other?.nickname ?? "Диалог"),
          description: c.is_group ? c.description : (other?.bio ?? null),
          avatarUrl: c.is_group ? c.avatar_url : (other?.avatar_url ?? null),
          other,
          members,
          ownerId: c.created_by,
          lastMessage: last,
          updatedAt: last?.created_at || c.updated_at || "",
        } as ChatItem;
      })
      .filter((x): x is ChatItem => x !== null);

    setChats([savedItem, gamesItem, ...serverItems].sort(bySavedThenDate));
    setLoadingChats(false);
    // Свежий список — сразу в local_chats_winchat.json: если сервер потом
    // перестанет отвечать, чаты поднимутся из файла.
    saveChatsCache(userId, serverItems);
  }, []);

  /* Загрузка чатов с офлайн-фолбэком: сервер не ответил за
     OFFLINE_FALLBACK_MS (10 с) или запрос упал — показываем кэш из
     local_chats_winchat.json. Серверный ответ, пришедший позже, всё
     равно заменит список актуальным. */
  const loadChatsForUser = useCallback(async (userId: string) => {
    const savedItem = buildSavedChat(userId);
    const gamesItem = buildGamesChat(userId);
    let settled = false;
    const showCache = () => {
      if (settled) return;
      settled = true;
      const cached = getChatsCache(userId);
      setChats(
        [savedItem, gamesItem, ...cached.filter((c) => !c.isSaved && !c.isGames)].sort(
          bySavedThenDate,
        ),
      );
      setLoadingChats(false);
    };
    const timer = window.setTimeout(showCache, OFFLINE_FALLBACK_MS);
    try {
      await loadChatsFromServer(userId);
      settled = true;
      window.clearTimeout(timer);
    } catch {
      window.clearTimeout(timer);
      showCache();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadChatsFromServer]);

  /* Аккаунт — в локальный файл (для офлайн-входа без сервера). */
  useEffect(() => {
    saveLocalAccount(me);
  }, [me]);

  /* Старт: подтягиваем файл с телефона, грузим чаты, отправляем очередь
     неотправленных; при появлении сети — флуш очереди и перезагрузка. */
  useEffect(() => {
    let alive = true;
    void initLocalChatsFromFile(me.id).then(() => {
      if (alive) void loadChats();
    });
    void flushOutbox(me.id);
    const onOnline = () => {
      void flushOutbox(me.id);
      void loadChats();
    };
    window.addEventListener("online", onOnline);
    const iv = window.setInterval(() => {
      if (getPending(me.id).length) void flushOutbox(me.id);
    }, 20000);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
      window.clearInterval(iv);
    };
  }, [loadChats, me.id]);

  /* ---------- обновление плитки чата ---------- */
  const applyIncoming = useCallback((m: Message) => {
    setChats((prev) => {
      const idx = prev.findIndex((c) => c.id === m.chat_id);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], lastMessage: m, updatedAt: m.created_at };
      return next.sort(bySavedThenDate);
    });
  }, []);

  /* ---------- realtime для списка ---------- */
  const chatIdsKey = useMemo(() => chats.map((c) => c.id).sort().join(","), [chats]);
  useEffect(() => {
    if (!chatIdsKey) return;
    const channel = supabase.channel(`sidebar:${me.id}`);
    channel
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `chat_id=in.(${chatIdsKey})`,
        },
        (payload) => {
          const m = payload.new as Message;
          applyIncoming(m);
          if (m.sender_id === me.id) return;

          const chat = chatsRef.current.find((c) => c.id === m.chat_id);
          const sender = chat?.members.find((p) => p.id === m.sender_id) ?? chat?.other ?? null;
          const senderName = sender?.nickname || "Собеседник";
          const chatTitle = chat?.isGroup ? chat.title : "";
          const call = parseCallContent(m.content);
          const preview = call
            ? callLogPreview(call, false)
            : m.sticker_url
              ? "Стикер"
              : m.audio_url
                ? "Голосовое сообщение"
                : m.video_url
                  ? "Видео"
                  : m.image_url
                    ? "Фото"
                    : m.content || "Новое сообщение";

          showMessageNotificationIfHidden({
            title: chatTitle ? `${chatTitle} · ${senderName}` : senderName,
            body: preview,
            tag: `chat-${m.chat_id}`,
            url: "/chats",
            chatId: m.chat_id,
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "chats",
          filter: `id=in.(${chatIdsKey})`,
        },
        () => loadChats()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [chatIdsKey, me.id, applyIncoming, loadChats]);

  /* ---------- пинг «вас добавили» ---------- */
  useEffect(() => {
    const channel = supabase.channel(`user:${me.id}`);
    channel.on("broadcast", { event: "new_chat" }, () => loadChats()).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [me.id, loadChats]);

  /* ---------- presence ---------- */
  useEffect(() => {
    const channel = supabase.channel("winchat:presence", {
      config: { presence: { key: me.id } },
    });
    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        const ids = new Set<string>();
        Object.values(state).forEach((arr) =>
          (arr as { user_id?: string }[]).forEach((p) => p?.user_id && ids.add(p.user_id))
        );
        setOnlineIds(ids);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await channel.track({ user_id: me.id });
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [me.id]);

  /* ---------- открыть/создать личный диалог ---------- */
  const openChatWith = useCallback(
    async (other: Profile) => {
      const key = directKey(me.id, other.id);
      const { data: existing } = await supabase
        .from("chats")
        .select("id")
        .eq("direct_key", key)
        .maybeSingle();
      let chatId = (existing as { id: string } | null)?.id;

      if (!chatId) {
        const candidate = uuid();
        const { error: cErr } = await supabase
          .from("chats")
          .insert({ id: candidate, direct_key: key, is_group: false, created_by: me.id });
        if (cErr) {
          const { data: again } = await supabase
            .from("chats")
            .select("id")
            .eq("direct_key", key)
            .maybeSingle();
          chatId = (again as { id: string } | null)?.id;
          if (!chatId) return;
        } else {
          await supabase.from("chat_members").insert({ chat_id: candidate, user_id: me.id });
          await supabase.from("chat_members").insert({ chat_id: candidate, user_id: other.id });
          const ping = supabase.channel(`user:${other.id}`);
          ping.subscribe((status) => {
            if (status === "SUBSCRIBED") {
              ping.send({ type: "broadcast", event: "new_chat", payload: {} });
              window.setTimeout(() => supabase.removeChannel(ping), 600);
            }
          });
          chatId = candidate;
        }
      }
      await loadChats();
      setActiveId(chatId!);
      if (youMode) onYouChatRoute?.(chatId!);
    },
    [me.id, loadChats, youMode, onYouChatRoute]
  );

  /** Выбор чата: обновляет и интерфейс, и адрес /themes/you/chat/:id. */
  const selectChat = useCallback(
    (chat: ChatItem) => {
      setActiveId(chat.id);
      if (youMode) onYouChatRoute?.(chat.id);
    },
    [youMode, onYouChatRoute]
  );

  /** Закрыть чат: в You-режиме возвращаем адрес на /themes/you/chat. */
  const closeChat = useCallback(() => {
    setActiveId(null);
    if (youMode) onYouChatRoute?.(null);
  }, [youMode, onYouChatRoute]);

  /* ---------- Ссылка-приглашение: открыть чат по inviteChatId ---------- */
  useEffect(() => {
    if (!inviteChatId) return;
    const found = chats.find((c) => c.id === inviteChatId);
    if (found) selectChat(found);
  }, [inviteChatId, chats, selectChat]);

  return (
    <div
      className={cn("wc-safe-y font-app flex h-dvh overflow-hidden", youMode ? "you-shell" : "bg-paper")}
      style={viewportHeight ? { height: viewportHeight } : undefined}
    >
      {/* Живой фон Material You */}
      {youMode && <YouBackdrop />}
      <LiquidGlassBackdrop />

      {/* Проверка версии / баннеры обновления */}
      <CheckVersion />

      <div
        className={cn(
          "winchat-page-transition you-front h-full w-full md:w-[380px] md:shrink-0",
          active ? "hidden md:block" : "block"
        )}
      >
        <Sidebar
          me={me}
          chats={chats}
          loading={loadingChats}
          activeChatId={activeId}
          onlineIds={onlineIds}
          onSelect={selectChat}
          onOpenChatWith={openChatWith}
          onOpenSettings={() =>
            youMode ? onOpenYouSettings?.() : setSettingsOpen(true)
          }
          onCreateGroup={() => setGroupOpen(true)}
          onCreateChannel={() => setChannelOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
          onOpenTerminal={() => setTermOpen(true)}
          isAdmin={isAdmin}
          youMode={youMode}
          onExitYou={onExitYou}
        />
      </div>

      <main
        className={cn(
          "winchat-page-transition you-front min-w-0 flex-1",
          active ? "block" : "hidden md:block"
        )}
      >
        {active && active.id === GAMES_CHAT_ID ? (
          <GamesHub userId={me.id} onBack={closeChat} youMode={youMode} />
        ) : active ? (
          <ChatView
            key={active.id}
            me={me}
            chat={active}
            onlineIds={onlineIds}
            onBack={closeChat}
            onActivity={applyIncoming}
            onOpenInfo={() => setInfoOpen(true)}
            youMode={youMode}
          />
        ) : (
          <Placeholder youMode={youMode} />
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          me={me}
          onClose={() => {
            setSettingsOpen(false);
            if (youMode) onYouSettingsClosed?.();
          }}
          onSaved={onProfileSaved}
          onLogout={onLogout}
          onSwitchAccount={onSwitchAccount}
          onShowLegacy={onShowLegacy}
          initialTab={initialSettingsTab}
          youMode={youMode}
          phoneMode={forcePhoneSettings || isPhoneDevice()}
        />
      )}

      {groupOpen && (
        <CreateGroupModal
          me={me}
          mode="group"
          onClose={() => setGroupOpen(false)}
          onCreated={async (id) => {
            setGroupOpen(false);
            await loadChats();
            setActiveId(id);
            if (youMode) onYouChatRoute?.(id);
          }}
        />
      )}

      {channelOpen && (
        <CreateGroupModal
          me={me}
          mode="channel"
          onClose={() => setChannelOpen(false)}
          onCreated={async (id) => {
            setChannelOpen(false);
            await loadChats();
            setActiveId(id);
            if (youMode) onYouChatRoute?.(id);
          }}
        />
      )}

      {infoOpen && active && active.id !== GAMES_CHAT_ID && (
        <ChatInfoModal
          chat={active}
          me={me}
          onlineIds={onlineIds}
          onClose={() => setInfoOpen(false)}
          onUpdated={loadChats}
          onLeft={async () => {
            setInfoOpen(false);
            closeChat();
            await loadChats();
          }}
        />
      )}

      {adminOpen && (
        <AdminPanel
          meId={me.id}
          onClose={() => setAdminOpen(false)}
        />
      )}

      {termOpen && (
        <AdminTerminal
          me={me}
          open={termOpen}
          onClose={() => setTermOpen(false)}
          onProfileUpdated={() => {
            supabase.from("profiles").select("*").eq("id", me.id).single().then(({ data }) => {
              if (data) onProfileSaved(data as Profile);
            });
          }}
        />
      )}
    </div>
  );
}
