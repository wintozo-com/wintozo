/** Общие DTO между сервером (API) и клиентом. */

export type UserDTO = {
  id: string;
  username: string;
  nickname: string;
  bio: string | null;
  avatarUrl: string | null;
  verified: boolean;
  isSystem: boolean;
  online: boolean;
  lastSeenAt: string;
};

export type MeDTO = UserDTO & {
  oobeVersion: string | null;
  settings: Record<string, unknown>;
  createdAt: string;
};

export type ChatKind = "direct" | "group" | "channel" | "saved";
export type MessageKind = "text" | "image" | "audio" | "video" | "file" | "sticker" | "call" | "system";

export type ReactionDTO = { key: string; count: number; mine: boolean };
export type ReplyDTO = { id: string; senderName: string; kind: MessageKind; text: string };
export type SenderDTO = { id: string; nickname: string; username: string; avatarUrl: string | null; verified: boolean };

export type CallMeta = {
  callId: string;
  video: boolean;
  status: "ringing" | "active" | "ended" | "missed" | "declined";
  duration: number;
  callerId: string;
};

export type MessageDTO = {
  id: string;
  chatId: string;
  kind: MessageKind;
  content: string | null;
  sender: SenderDTO | null;
  mediaUrl: string | null;
  mediaMime: string | null;
  mediaName: string | null;
  mediaSize: number | null;
  duration: number | null;
  stickerId: string | null;
  reply: ReplyDTO | null;
  forwardedFrom: string | null;
  meta: Record<string, unknown> | null;
  reactions: ReactionDTO[];
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
  /** только клиент: оптимистичная отправка */
  status?: "sending" | "failed";
  clientId?: string;
};

export type ChatDTO = {
  id: string;
  kind: ChatKind;
  title: string;
  description: string | null;
  avatarUrl: string | null;
  isOfficial: boolean;
  verified: boolean;
  memberCount: number;
  role: string;
  muted: boolean;
  pinned: boolean;
  unread: number;
  canPost: boolean;
  lastMessage: MessageDTO | null;
  peer: UserDTO | null;
  peerReadAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MemberDTO = { user: UserDTO; role: string; joinedAt: string };

export type ChatDetailsDTO = ChatDTO & {
  inviteCode: string | null;
  members: MemberDTO[];
};

export type CallStatus = "ringing" | "active" | "ended" | "missed" | "declined";

export type CallDTO = {
  id: string;
  chatId: string;
  callerId: string;
  calleeId: string;
  video: boolean;
  status: CallStatus;
  peer: UserDTO;
  createdAt: string;
  answeredAt: string | null;
};

export type SignalDTO = { id: number; callId: string; kind: "offer" | "answer" | "ice"; payload: string };

export type TypingDTO = { userId: string; nickname: string };

export type SyncDTO = {
  now: string;
  chats: ChatDTO[];
  messages?: MessageDTO[];
  typing: TypingDTO[];
  incoming: CallDTO | null;
  call: CallDTO | null;
  signals: SignalDTO[];
};

export type MediaDTO = { id: string; url: string; mime: string; size: number; name: string | null };

export type InvitePreviewDTO = {
  chat: { id: string; kind: ChatKind; title: string; description: string | null; avatarUrl: string | null; memberCount: number; verified: boolean; isOfficial: boolean };
  joined: boolean;
};
