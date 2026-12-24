import { useCallback, useEffect, useMemo, useState } from "react";
import type { MeDTO, MessageDTO, ReplyDTO, SyncDTO, MessageKind, TypingDTO } from "./types";
import { getSbClient } from "./auth-client";

/** Данные чата для отображения в списке */
export interface ChatListItem {
  id: string;
  title: string | null;
  kind: string;
  description: string | null;
  avatarUrl: string | null;
  isOfficial: boolean;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unread: number;
  muted: boolean;
  lastSenderId: string | null;
}

/** Шина между sync-циклом и звонками: один запрос на «пульс». */
export type SyncBus = { call: { id: string | null; sig: number }; listeners: Set<(d: SyncDTO) => void> };
export const createBus = (): SyncBus => ({ call: { id: null, sig: 0 }, listeners: new Set() });

/** Черновик сообщения */
export type Draft = {
  kind: MessageKind;
  content?: string | null;
  stickerId?: string;
  replyToId?: string | null;
  replyPreview?: ReplyDTO | null;
  media?: { blob: Blob; name: string; mime: string; duration?: number };
};

/** Поток сообщений выбранного чата */
export type Thread = { chatId: string | null; items: MessageDTO[]; hasMore: boolean; loading: boolean };

/** Тип результата хука useMessenger (для передачи в компоненты) */
export type Messenger = {
  chats: ChatListItem[];
  setChats: React.Dispatch<React.SetStateAction<ChatListItem[]>>;
  activeChatId: string | undefined;
  setActiveChatId: React.Dispatch<React.SetStateAction<string | undefined>>;
  thread: Thread;
  typing: TypingDTO[];
  messages: MessageDTO[];
  setMessages: React.Dispatch<React.SetStateAction<MessageDTO[]>>;
  loading: boolean;
  refreshChatList: () => Promise<void>;
  loadChatHistory: (chatId: string) => Promise<void>;
  loadOlder: () => Promise<void>;
  send: (chatId: string, draft: Draft) => Promise<void>;
  notifyTyping: (chatId: string) => void;
  react: (messageId: string, reaction: string) => Promise<void>;
  retry: (messageId: string) => void;
  discard: (messageId: string) => void;
  editMessage: (messageId: string, newContent: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
};

/** Синхронизация чатов и сообщений напрямую через Supabase + Realtime */
export function useMessenger(me: MeDTO, initialChatId?: string, sbToken?: string | null): Messenger {
  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | undefined>(initialChatId);
  const [thread, setThread] = useState<Thread>({ chatId: null, items: [], hasMore: false, loading: false });
  const [typing] = useState<TypingDTO[]>([]);
  const [loading, setLoading] = useState(true);

  /* Единственный общий клиент Supabase */
  const sb = useMemo(() => getSbClient(sbToken ?? undefined), [sbToken]);

  /* Загрузка списка чатов */
  const refreshChatList = useCallback(async () => {
    try {
      const { data, error } = await sb
        .from("chats")
        .select("*")
        .order("last_message_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        const items: ChatListItem[] = data.map((c: Record<string, unknown>) => ({
          id: String(c.id),
          title: (c.title as string) ?? null,
          kind: "direct",
          description: null,
          avatarUrl: (c.avatar_url as string) ?? null,
          isOfficial: false,
          lastMessage: (c.last_message as string) ?? null,
          lastMessageAt: (c.last_message_at as string) ?? null,
          unread: Number(c.unread ?? 0),
          muted: Boolean(c.muted ?? false),
          lastSenderId: (c.last_sender_id as string) ?? null,
        }));
        setChats(items);
      }
    } catch {
      /* офлайн — оставляем список как есть */
    } finally {
      setLoading(false);
    }
  }, [sb]);

  /* Загрузка истории сообщений выбранного чата */
  const loadChatHistory = useCallback(async (chatId: string) => {
    setThread((prev) => ({ ...prev, chatId, loading: true }));
    try {
      const { data, error } = await sb
        .from("messages")
        .select("*")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        setThread({ chatId, items: data as MessageDTO[], hasMore: false, loading: false });
      } else {
        setThread({ chatId, items: [], hasMore: false, loading: false });
      }
    } catch {
      setThread({ chatId, items: [], hasMore: false, loading: false });
    } finally {
      setLoading(false);
    }
  }, [sb]);

  /* Первичная загрузка чатов */
  useEffect(() => {
    void refreshChatList();
  }, [refreshChatList]);

  /* Загрузка истории при выборе чата */
  useEffect(() => {
    if (activeChatId) void loadChatHistory(activeChatId);
    else setThread({ chatId: null, items: [], hasMore: false, loading: false });
  }, [activeChatId, loadChatHistory]);

  /* ---------- Supabase Realtime: список чатов, новые чаты, сообщения ---------- */
  useEffect(() => {
    const meId = me.id;
    const channel = sb.channel(`winchat:user:${meId}`);

    channel
      .on("postgres_changes", { event: "*", schema: "public", table: "chats" }, () => {
        void refreshChatList();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const row = payload.new as { chat_id?: string };
        if (!row?.chat_id) return;
        if (row.chat_id === activeChatId) void loadChatHistory(row.chat_id);
        void refreshChatList();
      })
      .on("broadcast", { event: "new_chat" }, () => {
        void refreshChatList();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refreshChatList();
      });

    return () => {
      void sb.removeChannel(channel);
    };
  }, [sb, me.id, activeChatId, refreshChatList, loadChatHistory]);

  /* ---------- Действия над сообщениями (напрямую в Supabase) ---------- */
  const loadOlder = useCallback(async () => {
    /* вся история загружается сразу в loadChatHistory */
  }, []);

  const send = useCallback(async (chatId: string, draft: Draft) => {
    const row: Record<string, unknown> = {
      chat_id: chatId,
      sender_id: me.id,
      content: draft.content ?? null,
      reply_to_id: draft.replyToId ?? null,
    };
    await sb.from("messages").insert(row);
    void refreshChatList();
  }, [sb, me.id, refreshChatList]);

  const notifyTyping = useCallback((_chatId: string) => {
    /* индикатор набора через broadcast при необходимости */
  }, []);

  const react = useCallback(async (_messageId: string, _reaction: string) => {
    /* реакции через таблицу message_reactions при необходимости */
  }, []);

  const retry = useCallback((_messageId: string) => {}, []);
  const discard = useCallback((_messageId: string) => {}, []);

  const editMessage = useCallback(async (messageId: string, newContent: string) => {
    const { error } = await sb
      .from("messages")
      .update({ content: newContent, edited_at: new Date().toISOString() })
      .eq("id", messageId);
    if (error) throw error;
  }, [sb]);

  const deleteMessage = useCallback(async (messageId: string) => {
    const { error } = await sb.from("messages").delete().eq("id", messageId);
    if (error) throw error;
  }, [sb]);

  return {
    chats,
    setChats,
    activeChatId,
    setActiveChatId,
    thread,
    typing,
    messages: thread.items,
    setMessages: (updater) =>
      setThread((prev) => ({
        ...prev,
        items: typeof updater === "function" ? updater(prev.items) : updater,
      })),
    loading,
    refreshChatList,
    loadChatHistory,
    loadOlder,
    send,
    notifyTyping,
    react,
    retry,
    discard,
    editMessage,
    deleteMessage,
  };
}
