"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePath, chatPath, navigate } from "@/lib/router";
import type { ChatDTO, MeDTO, MessageDTO, UserDTO } from "@/lib/types";
import { useCall } from "@/lib/useCall";
import { createBus, useMessenger } from "@/lib/useMessenger";
import Backdrop from "./Backdrop";
import CallOverlay from "./CallOverlay";
import ChatInfo from "./ChatInfo";
import ChatView from "./ChatView";
import { Logo } from "./Icons";
import MediaViewer from "./MediaViewer";
import { ForwardModal, JoinModal, NewChatModal } from "./Modals";
import SettingsModal from "./SettingsModal";
import Sidebar from "./Sidebar";
import { Modal, useToast } from "./ui";

function parseRoute(path: string): { chatId: string | null; settings: boolean; join: string | null } {
  let m = /^\/chat\/([0-9a-f-]{36})/i.exec(path);
  if (m) return { chatId: m[1], settings: false, join: null };
  m = /^\/(?:join|channel\/invite|group\/invite)\/([A-Za-z0-9_-]+)/.exec(path);
  if (m) return { chatId: null, settings: false, join: m[1] };
  return { chatId: null, settings: path === "/settings" || path.startsWith("/settings/"), join: null };
}

export default function Messenger({
  me,
  onMe,
  onLogout,
  onAuthLost,
  sbToken,
}: {
  me: MeDTO;
  onMe: (m: MeDTO) => void;
  onLogout: () => void;
  onAuthLost: () => void;
  sbToken?: string;
}) {
  const path = usePath();
  const toast = useToast();
  const route = parseRoute(path);
  const activeId = route.chatId;

  const [bus] = useState(createBus);
  const m = useMessenger(me, activeId ?? undefined, sbToken);
  const call = useCall(bus, (msg) => toast(msg, "error"));

  const [infoOpen, setInfoOpen] = useState(false);
  const [newChat, setNewChat] = useState(false);
  const [settings, setSettings] = useState(false);
  const [join, setJoin] = useState<string | null>(route.join);
  const [forwardIds, setForwardIds] = useState<string[] | null>(null);
  const [viewer, setViewer] = useState<MessageDTO | null>(null);
  const [leaving, setLeaving] = useState<ChatDTO | null>(null);

  /* Полное преобразование строк Supabase в ChatDTO */
  const chats: ChatDTO[] = useMemo(() => {
    return (m.chats ?? []).map((c): ChatDTO => ({
      id: c.id,
      kind: "direct",
      title: c.title ?? "Беседка",
      description: null,
      avatarUrl: c.avatarUrl ?? null,
      isOfficial: false,
      verified: false,
      memberCount: 2,
      role: "member",
      muted: c.muted,
      pinned: false,
      unread: c.unread,
      canPost: true,
      lastMessage: c.lastMessage ? {
        id: c.lastSenderId ?? c.id,
        chatId: c.id,
        sender: { id: c.lastSenderId ?? "", nickname: "", username: "", avatarUrl: null, verified: false },
        kind: "text" as const,
        content: c.lastMessage,
        mediaUrl: null,
        mediaMime: null,
        mediaName: null,
        mediaSize: null,
        duration: null,
        stickerId: null,
        reply: null,
        forwardedFrom: null,
        meta: null,
        reactions: [],
        editedAt: null,
        createdAt: c.lastMessageAt ?? new Date().toISOString(),
        updatedAt: c.lastMessageAt ?? new Date().toISOString(),
        deleted: false,
      } : null,
      peer: null,
      peerReadAt: null,
      createdAt: c.lastMessageAt ?? new Date().toISOString(),
      updatedAt: c.lastMessageAt ?? new Date().toISOString(),
    }));
  }, [m.chats]);

  const activeChat = useMemo(() => chats.find((c) => c.id === activeId) ?? null, [chats, activeId]);

  /* чат пропал (покинули / удалили) */
  useEffect(() => {
    if (activeId && !m.loading && !activeChat) navigate("/", true);
  }, [activeId, m.loading, activeChat, navigate]);

  /* счётчик в заголовке вкладки */
  const total = chats.reduce((n, c) => n + (c.muted ? 0 : c.unread), 0);
  useEffect(() => {
    document.title = total > 0 ? `(${total}) WinChat` : "WinChat";
  }, [total]);

  /* закрываем инфо-панель при смене чата */
  useEffect(() => {
    setInfoOpen(false);
  }, [activeId]);

  const open = useCallback((id: string) => navigate(chatPath(id)), []);
  const noop = useCallback(() => {}, []);

  return (
    <div className="wc-app" data-view={activeId ? "chat" : "list"}>
      <Backdrop />
      <div className="wc-shell">
        <Sidebar
          me={me}
          chats={chats}
          loaded={!m.loading}
          online={true}
          activeId={activeId}
          onOpen={open}
          onOpenUser={noop}
          onJoinCode={(code: string) => setJoin(code)}
          onNew={() => setNewChat(true)}
          onSettings={() => setSettings(true)}
          onPin={noop}
          onMute={noop}
          onLeave={(c: ChatDTO) => setLeaving(c)}
        />
        <main className="wc-main">
          {activeChat ? (
            <ChatView
              chat={activeChat}
              me={me}
              m={m}
              call={call}
              infoOpen={infoOpen}
              onBack={() => navigate("/")}
              onInfo={() => setInfoOpen((v) => !v)}
              onForward={(ids) => setForwardIds(ids)}
              onOpenMedia={setViewer}
              onToggleMute={() => {}}
            />
          ) : (
            <div className="wc-welcome">
              <div className="mark">
                <span className="ring" />
                <span className="ring r2" />
                <Logo size={54} />
              </div>
              <h2>WinChat</h2>
              <p>Выберите чат слева или создайте новый, чтобы начать переписку.</p>
              <button type="button" className="wc-btn primary" onClick={() => setNewChat(true)}>
                Новый чат
              </button>
            </div>
          )}
        </main>

        {infoOpen && activeChat && (
          <ChatInfo
            chat={activeChat}
            me={me}
            call={call}
            onClose={() => setInfoOpen(false)}
            onChanged={() => void m.refreshChatList()}
            onMute={() => {}}
            onPin={() => {}}
            onLeave={() => setLeaving(activeChat)}
          />
        )}
      </div>
      <SettingsModal open={settings} me={me} onMe={onMe} onClose={() => setSettings(false)} onLogout={onLogout} />
      <NewChatModal
        open={newChat}
        onClose={() => setNewChat(false)}
        onOpenUser={noop}
        onCreated={(c) => open(c.id)}
        onJoinCode={setJoin}
      />
      <JoinModal code={join} onClose={() => setJoin(null)} onJoined={open} />
      <ForwardModal ids={forwardIds} chats={chats} onClose={() => setForwardIds(null)} onDone={() => setForwardIds(null)} />
      <MediaViewer m={viewer} onClose={() => setViewer(null)} />
      <Modal open={!!leaving} onClose={() => setLeaving(null)}>
        <p>Покинуть чат «{leaving?.title}»?</p>
      </Modal>
      <CallOverlay ctl={call} />
    </div>
  );
}
