/**
 * WinChat Open — социальный слой.
 *
 * Посты, лайки, комментарии, истории и подписки живут на CORDY-CORE
 * (Server 1), а сами файлы — на CORDY-MEDIA-1 / CORDY-MEDIA-2
 * в существующих бакетах attachments / video-attachments.
 *
 * SQL: sql/winchat_open_social.sql
 */
import { supabase, type Profile } from "./supabase";
import { filesUpload, type FilesBucket } from "./blobStorage";
import { devLog } from "./devLogs";

/* ============================================================
   Типы
   ============================================================ */

export type MediaType = "text" | "photo" | "video" | "mixed";
export type PostVisibility = "public" | "followers" | "private";

export interface PostAuthor {
  id: string;
  username: string;
  display_name: string | null;
  nickname: string | null;
  avatar_url: string | null;
  verify_status: string | null;
  verified: boolean | null;
  winpro_until: string | null;
  badges: string | null;
}

export interface Post {
  id: string;
  author_id: string;
  content: string | null;
  media_urls: string[];
  media_type: MediaType;
  location: string | null;
  visibility: PostVisibility;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  created_at: string;
  updated_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  /** Подтянутый профиль автора (если запрошен join). */
  author?: PostAuthor | null;
  /** Поставил ли лайк текущий пользователь. */
  liked_by_me?: boolean;
}

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  likes_count: number;
  created_at: string;
  deleted_at: string | null;
  author?: PostAuthor | null;
  liked_by_me?: boolean;
}

export interface Story {
  id: string;
  author_id: string;
  media_url: string;
  media_type: "photo" | "video";
  caption: string | null;
  is_highlight: boolean;
  views_count: number;
  expires_at: string;
  created_at: string;
  author?: PostAuthor | null;
  viewed_by_me?: boolean;
}

/** Все истории одного автора — одна «капсула» в ленте историй. */
export interface StoryGroup {
  author: PostAuthor;
  stories: Story[];
  /** Есть ли среди историй непросмотренные. */
  hasUnseen: boolean;
  /** Самая свежая история — по ней строится превью. */
  latest: Story;
}

/* ============================================================
   Утилиты
   ============================================================ */

const AUTHOR_FIELDS =
  "id,username,display_name,nickname,avatar_url,verify_status,verified,winpro_until,badges";

/** Привести строку из БД к типу Post (media_urls бывает jsonb-массивом). */
function normalizePost(row: Record<string, unknown>): Post {
  const media = row.media_urls;
  let urls: string[] = [];
  if (Array.isArray(media)) urls = media.filter((u): u is string => typeof u === "string");
  else if (typeof media === "string") {
    try {
      const parsed = JSON.parse(media) as unknown;
      if (Array.isArray(parsed)) urls = parsed.filter((u): u is string => typeof u === "string");
    } catch {
      urls = [];
    }
  }
  return {
    ...(row as unknown as Post),
    media_urls: urls,
  };
}

/** Дополнить посты авторами и флагом «лайкнул я». */
async function decoratePosts(rows: Post[], meId: string | null): Promise<Post[]> {
  if (!rows.length) return rows;

  const authorIds = Array.from(new Set(rows.map((p) => p.author_id)));
  const { data: authors } = await supabase
    .from("profiles")
    .select(AUTHOR_FIELDS)
    .in("id", authorIds);

  const byId = new Map<string, PostAuthor>();
  (authors as PostAuthor[] | null)?.forEach((a) => byId.set(a.id, a));

  let likedIds = new Set<string>();
  if (meId) {
    const { data: likes } = await supabase
      .from("post_likes")
      .select("post_id")
      .eq("user_id", meId)
      .in("post_id", rows.map((p) => p.id));
    likedIds = new Set(((likes as { post_id: string }[] | null) ?? []).map((l) => l.post_id));
  }

  return rows.map((p) => ({
    ...p,
    author: byId.get(p.author_id) ?? null,
    liked_by_me: likedIds.has(p.id),
  }));
}

/* ============================================================
   Лента
   ============================================================ */

/** Лента: свежие посты всех авторов. */
export async function loadFeed(options?: {
  meId?: string | null;
  limit?: number;
  before?: string | null;
  authorId?: string | null;
}): Promise<Post[]> {
  const limit = options?.limit ?? 24;
  let query = supabase
    .from("posts")
    .select("*")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (options?.before) query = query.lt("created_at", options.before);
  if (options?.authorId) query = query.eq("author_id", options.authorId);

  const { data, error } = await query;
  if (error) {
    devLog(`social: feed error ${error.message}`);
    throw error;
  }

  const rows = ((data as Record<string, unknown>[] | null) ?? []).map(normalizePost);
  const decorated = await decoratePosts(rows, options?.meId ?? null);
  devLog(`social: feed ${decorated.length}`);
  return decorated;
}

/** Один пост по id. */
export async function loadPost(postId: string, meId?: string | null): Promise<Post | null> {
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [post] = await decoratePosts([normalizePost(data as Record<string, unknown>)], meId ?? null);
  return post ?? null;
}

/* ============================================================
   Публикация
   ============================================================ */

export interface CreatePostInput {
  authorId: string;
  content?: string;
  files?: File[];
  location?: string | null;
  visibility?: PostVisibility;
}

/** Тип медиа по списку файлов. */
function detectMediaType(files: File[]): MediaType {
  if (!files.length) return "text";
  const videos = files.filter((f) => f.type.startsWith("video/")).length;
  if (videos === files.length) return "video";
  if (videos === 0) return "photo";
  return "mixed";
}

/** Загрузить файлы постов на медиа-серверы (с балансировкой). */
export async function uploadPostMedia(authorId: string, files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const isVideo = file.type.startsWith("video/");
    const bucket: FilesBucket = isVideo ? "video-attachments" : "attachments";
    const ext = (file.name.split(".").pop() || (isVideo ? "mp4" : "jpg")).toLowerCase();
    const path = `posts/${authorId}/${Date.now()}-${i}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;
    const url = await filesUpload(bucket, path, file, file.type || undefined);
    urls.push(url);
  }
  return urls;
}

/** Создать пост: сначала медиа, потом запись в БД. */
export async function createPost(input: CreatePostInput): Promise<Post> {
  const files = input.files ?? [];
  const mediaUrls = files.length ? await uploadPostMedia(input.authorId, files) : [];
  const content = (input.content ?? "").trim();

  if (!content && !mediaUrls.length) {
    throw new Error("Пост не может быть пустым");
  }

  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: input.authorId,
      content: content || null,
      media_urls: mediaUrls,
      media_type: detectMediaType(files),
      location: input.location || null,
      visibility: input.visibility ?? "public",
    })
    .select("*")
    .single();

  if (error) throw error;
  const post = normalizePost(data as Record<string, unknown>);
  const [decorated] = await decoratePosts([post], input.authorId);
  return decorated ?? post;
}

/** Мягко удалить свой пост. */
export async function deletePost(postId: string): Promise<void> {
  const { error } = await supabase
    .from("posts")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", postId);
  if (error) throw error;
}

/** Отредактировать текст поста. */
export async function editPost(postId: string, content: string): Promise<void> {
  const { error } = await supabase
    .from("posts")
    .update({ content, edited_at: new Date().toISOString() })
    .eq("id", postId);
  if (error) throw error;
}

/* ============================================================
   Лайки
   ============================================================ */

/** Поставить/снять лайк. Возвращает новое состояние. */
export async function togglePostLike(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    if (error) throw error;
    return false;
  }
  const { error } = await supabase
    .from("post_likes")
    .insert({ post_id: postId, user_id: userId });
  if (error && !/duplicate|unique/i.test(error.message)) throw error;
  return true;
}

/* ============================================================
   Комментарии
   ============================================================ */

export async function loadComments(
  postId: string,
  meId?: string | null
): Promise<PostComment[]> {
  const { data, error } = await supabase
    .from("post_comments")
    .select("*")
    .eq("post_id", postId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw error;

  const rows = (data as PostComment[] | null) ?? [];
  if (!rows.length) return rows;

  const authorIds = Array.from(new Set(rows.map((c) => c.author_id)));
  const { data: authors } = await supabase
    .from("profiles")
    .select(AUTHOR_FIELDS)
    .in("id", authorIds);
  const byId = new Map<string, PostAuthor>();
  (authors as PostAuthor[] | null)?.forEach((a) => byId.set(a.id, a));

  let likedIds = new Set<string>();
  if (meId) {
    const { data: likes } = await supabase
      .from("post_comment_likes")
      .select("comment_id")
      .eq("user_id", meId)
      .in("comment_id", rows.map((c) => c.id));
    likedIds = new Set(
      ((likes as { comment_id: string }[] | null) ?? []).map((l) => l.comment_id)
    );
  }

  return rows.map((c) => ({
    ...c,
    author: byId.get(c.author_id) ?? null,
    liked_by_me: likedIds.has(c.id),
  }));
}

export async function addComment(input: {
  postId: string;
  authorId: string;
  content: string;
  parentId?: string | null;
}): Promise<PostComment> {
  const text = input.content.trim();
  if (!text) throw new Error("Комментарий пустой");

  const { data, error } = await supabase
    .from("post_comments")
    .insert({
      post_id: input.postId,
      author_id: input.authorId,
      parent_id: input.parentId ?? null,
      content: text,
    })
    .select("*")
    .single();
  if (error) throw error;

  const row = data as PostComment;
  const { data: author } = await supabase
    .from("profiles")
    .select(AUTHOR_FIELDS)
    .eq("id", input.authorId)
    .maybeSingle();

  return { ...row, author: (author as PostAuthor | null) ?? null, liked_by_me: false };
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase
    .from("post_comments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", commentId);
  if (error) throw error;
}

export async function toggleCommentLike(
  commentId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from("post_comment_likes")
      .delete()
      .eq("comment_id", commentId)
      .eq("user_id", userId);
    if (error) throw error;
    return false;
  }
  const { error } = await supabase
    .from("post_comment_likes")
    .insert({ comment_id: commentId, user_id: userId });
  if (error && !/duplicate|unique/i.test(error.message)) throw error;
  return true;
}

/* ============================================================
   Истории
   ============================================================ */

/** Активные истории (не истёкшие), сгруппированные по автору. */
export async function loadStoryGroups(meId?: string | null): Promise<StoryGroup[]> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("stories")
    .select("*")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(120);
  if (error) throw error;

  const rows = (data as Story[] | null) ?? [];
  if (!rows.length) return [];

  const authorIds = Array.from(new Set(rows.map((s) => s.author_id)));
  const { data: authors } = await supabase
    .from("profiles")
    .select(AUTHOR_FIELDS)
    .in("id", authorIds);
  const byId = new Map<string, PostAuthor>();
  (authors as PostAuthor[] | null)?.forEach((a) => byId.set(a.id, a));

  let viewed = new Set<string>();
  if (meId) {
    const { data: views } = await supabase
      .from("story_views")
      .select("story_id")
      .eq("viewer_id", meId)
      .in("story_id", rows.map((s) => s.id));
    viewed = new Set(((views as { story_id: string }[] | null) ?? []).map((v) => v.story_id));
  }

  const groups = new Map<string, StoryGroup>();
  for (const story of rows) {
    const author = byId.get(story.author_id);
    if (!author) continue;
    const withFlag: Story = { ...story, author, viewed_by_me: viewed.has(story.id) };
    const group = groups.get(story.author_id);
    if (!group) {
      groups.set(story.author_id, {
        author,
        stories: [withFlag],
        hasUnseen: !withFlag.viewed_by_me,
        latest: withFlag,
      });
    } else {
      // rows идут от новых к старым — в группе держим хронологию.
      group.stories.unshift(withFlag);
      if (!withFlag.viewed_by_me) group.hasUnseen = true;
    }
  }

  const result = Array.from(groups.values());
  // Сначала непросмотренные, затем по свежести.
  result.sort((a, b) => {
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return b.latest.created_at.localeCompare(a.latest.created_at);
  });
  return result;
}

/** Отметить историю просмотренной (ошибки дублей игнорируются). */
export async function markStoryViewed(storyId: string, viewerId: string): Promise<void> {
  const { error } = await supabase
    .from("story_views")
    .insert({ story_id: storyId, viewer_id: viewerId });
  if (error && !/duplicate|unique/i.test(error.message)) {
    devLog(`social: story view error ${error.message}`);
  }
}

/** Опубликовать историю (файл уже загружен на медиа-сервер). */
export async function createStory(input: {
  authorId: string;
  file: File;
  caption?: string;
}): Promise<Story> {
  const isVideo = input.file.type.startsWith("video/");
  const bucket: FilesBucket = isVideo ? "video-attachments" : "attachments";
  const ext = (input.file.name.split(".").pop() || (isVideo ? "mp4" : "jpg")).toLowerCase();
  const path = `stories/${input.authorId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;
  const url = await filesUpload(bucket, path, input.file, input.file.type || undefined);

  const { data, error } = await supabase
    .from("stories")
    .insert({
      author_id: input.authorId,
      media_url: url,
      media_type: isVideo ? "video" : "photo",
      caption: input.caption?.trim() || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as Story;
}

export async function deleteStory(storyId: string): Promise<void> {
  const { error } = await supabase.from("stories").delete().eq("id", storyId);
  if (error) throw error;
}

/* ============================================================
   Подписки
   ============================================================ */

export async function isFollowing(followerId: string, followingId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("follower_id", followerId)
    .eq("following_id", followingId)
    .maybeSingle();
  if (error) return false;
  return !!data;
}

export async function toggleFollow(
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (followerId === followingId) throw new Error("Нельзя подписаться на себя");
  if (currentlyFollowing) {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", followerId)
      .eq("following_id", followingId);
    if (error) throw error;
    return false;
  }
  const { error } = await supabase
    .from("follows")
    .insert({ follower_id: followerId, following_id: followingId });
  if (error && !/duplicate|unique/i.test(error.message)) throw error;
  return true;
}

/* ============================================================
   Realtime
   ============================================================ */

/**
 * Подписка на изменения ленты и историй.
 * Возвращает функцию отписки.
 */
export function subscribeSocial(handlers: {
  onPost?: (post: Post, event: "INSERT" | "UPDATE" | "DELETE") => void;
  onStory?: () => void;
  onLike?: () => void;
  onComment?: () => void;
}): () => void {
  const channel = supabase
    .channel("winchat:social")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "posts" },
      (payload) => {
        if (!handlers.onPost) return;
        const event = payload.eventType as "INSERT" | "UPDATE" | "DELETE";
        const row = (event === "DELETE" ? payload.old : payload.new) as Record<string, unknown>;
        if (!row || !row.id) return;
        handlers.onPost(normalizePost(row), event);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "stories" },
      () => handlers.onStory?.()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "post_likes" },
      () => handlers.onLike?.()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "post_comments" },
      () => handlers.onComment?.()
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

/* ============================================================
   Профиль соцсети
   ============================================================ */

export interface SocialProfile extends Profile {
  display_name?: string | null;
  cover_url?: string | null;
  website?: string | null;
  location?: string | null;
  followers_count?: number | null;
  following_count?: number | null;
  posts_count?: number | null;
}

/** Загрузить соцсеть-профиль по username или id. */
export async function loadSocialProfile(
  key: { id?: string; username?: string }
): Promise<SocialProfile | null> {
  let query = supabase.from("profiles").select("*");
  if (key.id) query = query.eq("id", key.id);
  else if (key.username) query = query.ilike("username", key.username.replace(/^@/, ""));
  else return null;
  const { data, error } = await query.maybeSingle();
  if (error) return null;
  return (data as SocialProfile | null) ?? null;
}

/** Отображаемое имя автора поста/истории. */
export function authorName(author?: PostAuthor | null): string {
  if (!author) return "Пользователь";
  return author.display_name || author.nickname || author.username || "Пользователь";
}

/** @username автора. */
export function authorHandle(author?: PostAuthor | null): string {
  if (!author?.username) return "";
  return `@${author.username}`;
}

/* ============================================================
   Люди
   ============================================================ */

export interface PersonResult extends SocialProfile {
  is_following?: boolean;
}

/** Поиск людей по нику/username. */
export async function searchPeople(
  query: string,
  meId?: string | null,
  limit = 20
): Promise<PersonResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .or(`username.ilike.%${q}%,nickname.ilike.%${q}%,display_name.ilike.%${q}%`)
    .limit(limit);
  if (error) throw error;

  const rows = ((data as SocialProfile[] | null) ?? []).filter((p) => p.id !== meId);
  if (!rows.length || !meId) return rows;

  const { data: follows } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", meId)
    .in("following_id", rows.map((p) => p.id));
  const set = new Set(
    ((follows as { following_id: string }[] | null) ?? []).map((f) => f.following_id)
  );

  return rows.map((p) => ({ ...p, is_following: set.has(p.id) }));
}

/** Рекомендации: свежие профили, на которые я не подписан. */
export async function loadSuggestedPeople(
  meId: string,
  limit = 12
): Promise<PersonResult[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .neq("id", meId)
    .order("created_at", { ascending: false })
    .limit(limit * 2);
  if (error) throw error;

  const rows = (data as SocialProfile[] | null) ?? [];
  if (!rows.length) return [];

  const { data: follows } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", meId);
  const following = new Set(
    ((follows as { following_id: string }[] | null) ?? []).map((f) => f.following_id)
  );

  return rows
    .filter((p) => !following.has(p.id))
    .slice(0, limit)
    .map((p) => ({ ...p, is_following: false }));
}

/** Текст ошибки из Supabase (PostgrestError — не instanceof Error). */
export function socialErrorMessage(e: unknown): string {
  const raw =
    typeof e === "string"
      ? e
      : (e as { message?: string } | null)?.message ?? "";
  const code = (e as { code?: string } | null)?.code ?? "";
  if (
    code === "42P01" ||
    code === "PGRST205" ||
    /relation .* does not exist|schema cache|Could not find the table/i.test(raw)
  ) {
    return "Социальный слой ещё не установлен: выполните sql/winchat_open_social.sql на CORDY-CORE (Server 1).";
  }
  if (/permission denied|row-level security|42501/i.test(raw)) {
    return "Нет доступа к данным соцсети. Проверьте RLS-политики из sql/winchat_open_social.sql.";
  }
  if (/JWT|apikey|Unauthorized|401/i.test(raw)) {
    return "Сессия истекла — войдите заново.";
  }
  return raw || "Не удалось загрузить данные. Проверьте соединение.";
}
