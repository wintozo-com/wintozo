import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Bookmark,
  Bug,
  Camera,
  Heart,
  ImagePlus,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  MessagesSquare,
  MoreHorizontal,
  Palette,
  Play,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { Profile, VerifyLevel } from "../../lib/supabase";
import {
  addComment,
  authorHandle,
  authorName,
  createPost,
  createStory,
  deleteComment,
  deletePost,
  loadComments,
  loadFeed,
  loadSocialProfile,
  loadStoryGroups,
  loadSuggestedPeople,
  searchPeople,
  socialErrorMessage,
  subscribeSocial,
  toggleCommentLike,
  toggleFollow,
  togglePostLike,
  type PersonResult,
  type Post,
  type PostAuthor,
  type PostComment,
  type SocialProfile,
  type StoryGroup,
} from "../../lib/social";
import { registerAndroidBack } from "../../lib/androidBack";
import { initials } from "../../lib/utils";
import Verified from "../Verified";
import StoryViewer from "./StoryViewer";
import { MiniAvatar } from "./MiniAvatar";
import {
  getFeatureFlags,
  setFeatureFlag,
  subscribeFeatureFlags,
} from "../../lib/featureFlags";
import AdminTerminal from "../AdminTerminal";
import AdminPanel from "../AdminPanel";
import DevModePanel from "../DevModePanel";
import Messenger from "../Messenger";
import { isDevMode, setDevMode, subscribeDevMode } from "../../lib/devMode";
import {
  applyYouPalette,
  getYouSeedId,
  saveYouSeedId,
  YOU_SEEDS,
} from "../../lib/materialYou";
import {
  applyTheme,
  CLASSIC_THEME_ID,
  getThemeById,
  saveThemeId,
} from "../../lib/themes";
import { hasWinPro } from "../../lib/winpro";
import { APP_VERSION } from "../../lib/checkVersion";
import { navigate } from "../../lib/router";
import "./social.css";

interface Props {
  me: Profile;
  onProfileSaved: (p: Profile) => void;
  onLogout: () => void;
  /** Открыть архивный мессенджер (WinChat Messenger 8.0). */
  onOpenMessenger: () => void;
}

type Tab = "feed" | "stories" | "people" | "chats" | "profile" | "settings";

interface PendingFile {
  file: File;
  url: string;
  isVideo: boolean;
}

const BASE_TABS: { id: Tab; label: string; Icon: typeof Sparkles }[] = [
  { id: "feed", label: "Лента", Icon: Sparkles },
  { id: "stories", label: "Истории", Icon: Camera },
  { id: "people", label: "Люди", Icon: Users },
  { id: "chats", label: "Чаты", Icon: MessagesSquare },
  { id: "profile", label: "Профиль", Icon: UserRound },
];

/** Уровень галочки автора. */
function verifyLevelOf(author?: PostAuthor | null): Exclude<VerifyLevel, "user"> | null {
  const lvl = (author?.verify_status ?? "user") as VerifyLevel;
  if (lvl === "grey" || lvl === "green" || lvl === "full") return lvl;
  if (author?.verified) return "full";
  return null;
}

/** Относительное время. */
function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} ч`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} дн`;
  return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

function countLabel(n: number): string {
  if (!n) return "";
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** Подпись «WinChat Open» с переливающимся Open. */
function BrandMark({ compact = false, onTap }: { compact?: boolean; onTap?: () => void }) {
  return (
    <div className="wcs-brand" onClick={onTap} role={onTap ? "button" : undefined} tabIndex={onTap ? 0 : undefined}>
      <span className="wcs-brand-logo" aria-hidden>
        <img src="/logo.svg" alt="" draggable={false} />
      </span>
      <div className="wcs-brand-text">
        <span className="wcs-brand-name">
          WinChat <em>Open</em>
        </span>
        {!compact && <span className="wcs-brand-sub">соцсеть · 9.0 closed alpha</span>}
      </div>
    </div>
  );
}

export default function SocialApp({ me, onProfileSaved, onLogout, onOpenMessenger }: Props) {
  const [tab, setTab] = useState<Tab>("feed");
  const [flags, setFlags] = useState(() => getFeatureFlags());
  const [devMode, setDevModeState] = useState(() => isDevMode());
  const [devOpen, setDevOpen] = useState(false);
  const [termOpen, setTermOpen] = useState(false);
  const brandTaps = useRef(0);
  const versionTaps = useRef(0);
  const isAdmin = me.username?.toLowerCase() === "admin";

  useEffect(
    () =>
      subscribeFeatureFlags(() => {
        setFlags(getFeatureFlags());
        setDevModeState(isDevMode());
      }),
    []
  );
  useEffect(() => subscribeDevMode(() => setDevModeState(isDevMode())), []);

  /** 4 нажатия на версию в шапке — режим разработчика (как в Cordy). */
  const onVersionTap = useCallback(() => {
    versionTaps.current += 1;
    if (versionTaps.current < 4) return;
    versionTaps.current = 0;
    setDevMode(true);
    setDevModeState(true);
    setDevOpen(true);
  }, []);

  const onBrandTap = useCallback(() => {
    brandTaps.current += 1;
    if (brandTaps.current < 7) return;
    brandTaps.current = 0;
    setDevOpen(true);
  }, []);

  const tabs = useMemo(() => {
    const list = [...BASE_TABS];
    if (devMode || isAdmin) {
      list.push({ id: "settings" as Tab, label: "Настройки", Icon: Settings });
    }
    return list;
  }, [devMode, isAdmin]);

  /* Путь ↔ вкладка: /chats открывает чаты, возврат — на /feed. */
  const goTab = useCallback((next: Tab) => {
    setTab(next);
    const path = window.location.pathname;
    const wanted = next === "chats" ? "/chats" : "/feed";
    if (path === "/feed" || path === "/chats" || path === "/" || path === "/index.html") {
      if (path !== wanted) navigate(wanted);
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      const p = window.location.pathname;
      setTab((prev) => {
        if ((p === "/chats" || p.startsWith("/chats/")) && prev !== "chats") return "chats";
        if (!(p === "/chats" || p.startsWith("/chats/")) && prev === "chats") return "feed";
        return prev;
      });
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* композер */
  const [text, setText] = useState("");
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [location, setLocation] = useState("");
  const [showLocation, setShowLocation] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  /* истории */
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [viewer, setViewer] = useState<StoryGroup | null>(null);

  /* комментарии */
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, PostComment[]>>({});
  const [commentsLoading, setCommentsLoading] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  /* люди */
  const [peopleQuery, setPeopleQuery] = useState("");
  const [people, setPeople] = useState<PersonResult[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [suggested, setSuggested] = useState<PersonResult[]>([]);

  /* профиль */
  const [socialMe, setSocialMe] = useState<SocialProfile | null>(null);

  /* лайтбокс */
  const [lightbox, setLightbox] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const storyInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const peopleTimer = useRef<number | undefined>(undefined);

  const meAuthor: PostAuthor = useMemo(
    () => ({
      id: me.id,
      username: me.username,
      display_name: me.nickname,
      nickname: me.nickname,
      avatar_url: me.avatar_url,
      verify_status: me.verify_status ?? null,
      verified: me.verified ?? null,
      winpro_until: me.winpro_until ?? null,
      badges: me.badges ?? null,
    }),
    [me]
  );

  const storyGroupsWithMine = useMemo(() => {
    const mine = storyGroups.find((g) => g.author.id === me.id);
    const others = storyGroups.filter((g) => g.author.id !== me.id);
    return { mine: mine ?? null, others };
  }, [storyGroups, me.id]);

  const flash = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((prev) => (prev === message ? null : prev)), 2600);
  }, []);

  /* ---------------- загрузка ---------------- */

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [feed, groups, own] = await Promise.all([
        loadFeed({ meId: me.id, limit: 24 }),
        loadStoryGroups(me.id),
        loadSocialProfile({ id: me.id }),
      ]);
      setPosts(feed);
      setStoryGroups(groups);
      setSocialMe(own);
    } catch (e) {
      setError(socialErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [me.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /* Realtime. */
  useEffect(() => {
    const off = subscribeSocial({
      onPost: (post, event) => {
        if (event === "INSERT") {
          setPosts((prev) =>
            prev.some((p) => p.id === post.id)
              ? prev
              : [{ ...post, liked_by_me: false }, ...prev]
          );
        } else if (event === "UPDATE") {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === post.id
                ? {
                    ...p,
                    ...post,
                    author: p.author,
                    media_urls: post.media_urls.length ? post.media_urls : p.media_urls,
                  }
                : p
            )
          );
        } else {
          setPosts((prev) => prev.filter((p) => p.id !== post.id));
        }
      },
      onStory: () => {
        void loadStoryGroups(me.id).then(setStoryGroups);
      },
    });
    return off;
  }, [me.id]);

  /* Рекомендации людей. */
  useEffect(() => {
    if (tab !== "people") return;
    let alive = true;
    void loadSuggestedPeople(me.id)
      .then((list) => alive && setSuggested(list))
      .catch(() => alive && setSuggested([]));
    return () => {
      alive = false;
    };
  }, [tab, me.id]);

  /* Поиск людей с дебаунсом. */
  useEffect(() => {
    const q = peopleQuery.trim();
    if (q.length < 2) {
      setPeople([]);
      setPeopleLoading(false);
      return;
    }
    setPeopleLoading(true);
    window.clearTimeout(peopleTimer.current);
    peopleTimer.current = window.setTimeout(async () => {
      try {
        const list = await searchPeople(q, me.id);
        setPeople(list);
      } catch {
        setPeople([]);
      } finally {
        setPeopleLoading(false);
      }
    }, 320);
    return () => window.clearTimeout(peopleTimer.current);
  }, [peopleQuery, me.id]);

  /* Android «Назад». */
  useEffect(
    () =>
      registerAndroidBack(135, () => {
        if (lightbox) {
          setLightbox(null);
          return true;
        }
        if (viewer) {
          setViewer(null);
          return true;
        }
        if (tab !== "feed") {
          setTab("feed");
          return true;
        }
        return false;
      }),
    [lightbox, viewer, tab]
  );

  /* Освобождаем object URL. */
  useEffect(() => {
    return () => {
      pending.forEach((p) => URL.revokeObjectURL(p.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- действия ---------------- */

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const next: PendingFile[] = [];
    for (const file of Array.from(list).slice(0, 6)) {
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) continue;
      next.push({
        file,
        url: URL.createObjectURL(file),
        isVideo: file.type.startsWith("video/"),
      });
    }
    setPending((prev) => [...prev, ...next].slice(0, 6));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removePending = (index: number) => {
    setPending((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.url);
      return copy;
    });
  };

  const publish = async () => {
    if (publishing) return;
    if (!text.trim() && pending.length === 0) return;
    setPublishing(true);
    try {
      const post = await createPost({
        authorId: me.id,
        content: text,
        files: pending.map((p) => p.file),
        location: location.trim() || null,
      });
      setPosts((prev) => [
        { ...post, author: post.author ?? meAuthor, liked_by_me: false },
        ...prev.filter((p) => p.id !== post.id),
      ]);
      pending.forEach((p) => URL.revokeObjectURL(p.url));
      setPending([]);
      setText("");
      setLocation("");
      setShowLocation(false);
      flash("Опубликовано");
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      flash(socialErrorMessage(e));
    } finally {
      setPublishing(false);
    }
  };

  const removePost = async (post: Post) => {
    if (!window.confirm("Удалить пост?")) return;
    try {
      await deletePost(post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      flash("Пост удалён");
    } catch {
      flash("Не удалось удалить пост");
    }
  };

  const like = async (post: Post) => {
    const liked = !!post.liked_by_me;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              liked_by_me: !liked,
              likes_count: Math.max(0, p.likes_count + (liked ? -1 : 1)),
            }
          : p
      )
    );
    try {
      await togglePostLike(post.id, me.id, liked);
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                liked_by_me: liked,
                likes_count: Math.max(0, p.likes_count + (liked ? 1 : -1)),
              }
            : p
        )
      );
    }
  };

  const toggleComments = async (post: Post) => {
    if (openComments === post.id) {
      setOpenComments(null);
      return;
    }
    setOpenComments(post.id);
    setCommentText("");
    if (!comments[post.id]) {
      setCommentsLoading(post.id);
      try {
        const list = await loadComments(post.id, me.id);
        setComments((prev) => ({ ...prev, [post.id]: list }));
      } catch {
        setComments((prev) => ({ ...prev, [post.id]: [] }));
      } finally {
        setCommentsLoading(null);
      }
    }
  };

  const sendComment = async (post: Post) => {
    const content = commentText.trim();
    if (!content || sendingComment) return;
    setSendingComment(true);
    try {
      const comment = await addComment({ postId: post.id, authorId: me.id, content });
      setComments((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] ?? []), { ...comment, author: comment.author ?? meAuthor }],
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, comments_count: p.comments_count + 1 } : p
        )
      );
      setCommentText("");
    } catch {
      flash("Комментарий не отправился");
    } finally {
      setSendingComment(false);
    }
  };

  const likeComment = async (post: Post, comment: PostComment) => {
    const liked = !!comment.liked_by_me;
    setComments((prev) => ({
      ...prev,
      [post.id]: (prev[post.id] ?? []).map((c) =>
        c.id === comment.id
          ? {
              ...c,
              liked_by_me: !liked,
              likes_count: Math.max(0, c.likes_count + (liked ? -1 : 1)),
            }
          : c
      ),
    }));
    try {
      await toggleCommentLike(comment.id, me.id, liked);
    } catch {
      /* перезагрузится при следующем открытии */
    }
  };

  const removeComment = async (post: Post, comment: PostComment) => {
    try {
      await deleteComment(comment.id);
      setComments((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] ?? []).filter((c) => c.id !== comment.id),
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, comments_count: Math.max(0, p.comments_count - 1) }
            : p
        )
      );
    } catch {
      flash("Не удалось удалить комментарий");
    }
  };

  const addStory = async (list: FileList | null) => {
    const file = list?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) return;
    flash("Публикуем историю…");
    try {
      await createStory({ authorId: me.id, file });
      setStoryGroups(await loadStoryGroups(me.id));
      flash("История опубликована");
    } catch (e) {
      flash(socialErrorMessage(e));
    } finally {
      if (storyInputRef.current) storyInputRef.current.value = "";
    }
  };

  const markViewed = useCallback((storyId: string) => {
    setStoryGroups((prev) =>
      prev.map((g) => {
        const stories = g.stories.map((s) =>
          s.id === storyId ? { ...s, viewed_by_me: true } : s
        );
        return { ...g, stories, hasUnseen: stories.some((s) => !s.viewed_by_me) };
      })
    );
  }, []);

  const loadMore = async () => {
    if (loadingMore || !posts.length) return;
    setLoadingMore(true);
    try {
      const oldest = posts[posts.length - 1]?.created_at ?? null;
      const more = await loadFeed({ meId: me.id, limit: 24, before: oldest });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...more.filter((p) => !seen.has(p.id))];
      });
    } catch (e) {
      flash(socialErrorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const followPerson = async (person: PersonResult) => {
    const next = !person.is_following;
    const apply = (list: PersonResult[]) =>
      list.map((p) => (p.id === person.id ? { ...p, is_following: next } : p));
    setPeople(apply);
    setSuggested(apply);
    try {
      await toggleFollow(me.id, person.id, !!person.is_following);
      flash(next ? `Вы подписались на @${person.username}` : "Подписка отменена");
    } catch {
      const rollback = (list: PersonResult[]) =>
        list.map((p) => (p.id === person.id ? { ...p, is_following: !next } : p));
      setPeople(rollback);
      setSuggested(rollback);
      flash("Не удалось изменить подписку");
    }
  };

  const openPersonChat = (person: PersonResult) => {
    void person;
    flash("Мессенджер переехал в «Прошлое» — чаты доступны там");
  };

  /* ---------------- общие части ---------------- */

  const storiesBar = (
    <div className="wcs-stories" aria-label="Истории">
      <button
        className="wcs-story-btn wcs-story-add"
        onClick={() => storyInputRef.current?.click()}
        aria-label="Добавить историю"
      >
        <span className="wcs-story-ring">
          <span className="wcs-story-inner">
            <span className="wcs-story-plus">
              <Camera size={20} strokeWidth={2} />
            </span>
          </span>
        </span>
        <span className="wcs-story-label">Ваша история</span>
      </button>

      {storyGroupsWithMine.mine && (
        <button
          className="wcs-story-btn"
          onClick={() => setViewer(storyGroupsWithMine.mine)}
          aria-label="Моя история"
        >
          <span className={`wcs-story-ring${storyGroupsWithMine.mine.hasUnseen ? "" : " is-seen"}`}>
            <span className="wcs-story-inner">
              <MiniAvatar
                url={me.avatar_url}
                name={me.nickname}
                seed={me.username}
                size={62}
                radius={999}
              />
            </span>
          </span>
          <span className="wcs-story-label">Вы</span>
        </button>
      )}

      {storyGroupsWithMine.others.map((group) => (
        <button
          key={group.author.id}
          className="wcs-story-btn"
          onClick={() => setViewer(group)}
          aria-label={`История ${authorName(group.author)}`}
        >
          <span className={`wcs-story-ring${group.hasUnseen ? "" : " is-seen"}`}>
            <span className="wcs-story-inner">
              <MiniAvatar
                url={group.author.avatar_url}
                name={authorName(group.author)}
                seed={group.author.username}
                size={62}
                radius={999}
              />
            </span>
          </span>
          <span className="wcs-story-label">{authorName(group.author).split(" ")[0]}</span>
        </button>
      ))}
    </div>
  );

  const postCard = (post: Post) => (
    <article className="wcs-post" key={post.id}>
      <div className="wcs-post-head">
        <span className="wcs-post-avatar">
          {post.author?.avatar_url ? (
            <img src={post.author.avatar_url} alt="" />
          ) : (
            initials(authorName(post.author))
          )}
        </span>
        <div className="wcs-post-meta">
          <p className="wcs-post-name">
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {authorName(post.author)}
            </span>
            {verifyLevelOf(post.author) && (
              <Verified size="xs" level={verifyLevelOf(post.author)!} />
            )}
          </p>
          <p className="wcs-post-handle">
            {authorHandle(post.author)} · {timeAgo(post.created_at)}
            {post.edited_at ? " · изменён" : ""}
          </p>
        </div>
        {post.author_id === me.id && (
          <button
            className="wcs-icon-btn is-danger"
            style={{ width: 32, height: 32 }}
            onClick={() => void removePost(post)}
            aria-label="Удалить пост"
            title="Удалить пост"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>

      {post.content && <p className="wcs-post-text">{post.content}</p>}

      {post.location && (
        <span className="wcs-post-loc">
          <MapPin size={12} />
          {post.location}
        </span>
      )}

      {post.media_urls.length > 0 && (
        <div
          className={`wcs-media ${
            post.media_urls.length === 1
              ? "is-one"
              : post.media_urls.length === 2
                ? "is-two"
                : "is-many"
          }`}
        >
          {post.media_urls.slice(0, 4).map((url, i) => {
            const isVideo =
              /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) || post.media_type === "video";
            const hidden = post.media_urls.length > 4 && i === 3;
            return (
              <button
                className="wcs-media-item"
                key={url + i}
                onClick={() => setLightbox(url)}
                aria-label="Открыть медиа"
              >
                {isVideo ? (
                  <>
                    <video src={url} muted playsInline preload="metadata" />
                    <span className="wcs-media-play">
                      <span>
                        <Play size={20} fill="currentColor" />
                      </span>
                    </span>
                  </>
                ) : (
                  <img src={url} alt="" loading="lazy" />
                )}
                {hidden && (
                  <span className="wcs-media-more">+{post.media_urls.length - 3}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="wcs-post-actions">
        <button
          className={`wcs-action${post.liked_by_me ? " is-liked" : ""}`}
          onClick={() => void like(post)}
          aria-pressed={!!post.liked_by_me}
          aria-label="Нравится"
        >
          <Heart size={17} />
          {countLabel(post.likes_count)}
        </button>
        <button
          className="wcs-action"
          onClick={() => void toggleComments(post)}
          aria-label="Комментарии"
        >
          <MessageCircle size={17} />
          {countLabel(post.comments_count)}
        </button>
        <button className="wcs-action" aria-label="Сохранить">
          <Bookmark size={17} />
        </button>
        <button
          className="wcs-action is-mine"
          onClick={() => void toggleComments(post)}
          aria-label="Обсудить"
        >
          <MoreHorizontal size={17} />
        </button>
      </div>

      {openComments === post.id && (
        <div className="wcs-comments">
          {commentsLoading === post.id ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                color: "rgba(255,255,255,0.5)",
                fontSize: 13,
              }}
            >
              <Loader2 size={14} className="animate-spin" /> Загружаем комментарии…
            </div>
          ) : (
            <div className="wcs-comments-list">
              {(comments[post.id] ?? []).length === 0 && (
                <p style={{ fontSize: 12.5, color: "rgba(255,255,255,0.4)" }}>
                  Комментариев пока нет — будьте первым.
                </p>
              )}
              {(comments[post.id] ?? []).map((comment) => (
                <div className="wcs-comment" key={comment.id}>
                  <span className="wcs-comment-avatar">
                    {comment.author?.avatar_url ? (
                      <img src={comment.author.avatar_url} alt="" />
                    ) : (
                      initials(authorName(comment.author))
                    )}
                  </span>
                  <div className="wcs-comment-body">
                    <div className="wcs-comment-bubble">
                      <p className="wcs-comment-name">{authorName(comment.author)}</p>
                      <p className="wcs-comment-text">{comment.content}</p>
                    </div>
                    <div className="wcs-comment-tools">
                      <button
                        className={`wcs-comment-tool${comment.liked_by_me ? " is-liked" : ""}`}
                        onClick={() => void likeComment(post, comment)}
                      >
                        ♥ {countLabel(comment.likes_count)}
                      </button>
                      <span className="wcs-comment-tool">{timeAgo(comment.created_at)}</span>
                      {comment.author_id === me.id && (
                        <button
                          className="wcs-comment-tool"
                          onClick={() => void removeComment(post, comment)}
                        >
                          Удалить
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="wcs-comment-form">
            <input
              className="wcs-comment-input"
              placeholder="Написать комментарий…"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void sendComment(post);
              }}
              maxLength={1000}
            />
            <button
              className="wcs-comment-send"
              onClick={() => void sendComment(post)}
              disabled={sendingComment || !commentText.trim()}
              aria-label="Отправить"
            >
              {sendingComment ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </div>
        </div>
      )}
    </article>
  );

  const personCard = (person: PersonResult) => (
    <div className="wcs-person" key={person.id}>
      <MiniAvatar
        url={person.avatar_url}
        name={person.nickname || person.username}
        seed={person.username}
        size={46}
        radius={16}
      />
      <div className="wcs-person-info">
        <button
          type="button"
          className="wcs-person-name wcs-person-name-btn"
          onClick={() => void openPersonChat(person)}
          title="Открыть диалог"
        >
          {person.nickname || person.display_name || person.username}
        </button>
        <p className="wcs-person-handle">@{person.username}</p>
        {person.bio && <p className="wcs-person-bio">{person.bio}</p>}
      </div>
      <button
        className={`wcs-follow${person.is_following ? " is-following" : ""}`}
        onClick={() => void followPerson(person)}
      >
        {person.is_following ? "Вы подписаны" : <><UserPlus size={14} /> Подписаться</>}
      </button>
    </div>
  );

  /* ---------------- секции ---------------- */

  const feedSection = (
    <>
      {storiesBar}

      <div className="wcs-composer">
        <div className="wcs-composer-top">
          <MiniAvatar url={me.avatar_url} name={me.nickname} seed={me.username} />
          <textarea
            className="wcs-composer-input"
            placeholder="Что нового? Фото, видео или просто мысли…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
          />
        </div>

        {pending.length > 0 && (
          <div className="wcs-attach">
            {pending.map((p, i) => (
              <div className="wcs-attach-item" key={p.url}>
                {p.isVideo ? <video src={p.url} muted playsInline /> : <img src={p.url} alt="" />}
                <button
                  className="wcs-attach-remove"
                  onClick={() => removePending(i)}
                  aria-label="Убрать файл"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        {showLocation && (
          <div className="wcs-attach" style={{ marginTop: 10 }}>
            <input
              className="wcs-comment-input"
              placeholder="Где вы? Например, Москва"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={80}
            />
          </div>
        )}

        <div className="wcs-composer-bar">
          <button
            className="wcs-chip"
            onClick={() => fileInputRef.current?.click()}
            title="Добавить фото или видео"
          >
            <ImagePlus size={15} />
            Медиа
          </button>
          <button
            className={`wcs-chip${showLocation ? " is-active" : ""}`}
            onClick={() => setShowLocation((v) => !v)}
            title="Добавить место"
          >
            <MapPin size={15} />
            Место
          </button>

          <button
            className="wcs-publish"
            onClick={() => void publish()}
            disabled={publishing || (!text.trim() && pending.length === 0)}
          >
            <span className="wcs-publish-shine" aria-hidden />
            {publishing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {publishing ? "Публикуем…" : "Опубликовать"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="wcs-feed">
          {Array.from({ length: 3 }).map((_, i) => (
            <div className="wcs-skeleton" key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="wcs-empty">
          <div className="wcs-empty-icon">
            <MessageCircle size={26} />
          </div>
          <p className="wcs-empty-title">Лента не открылась</p>
          <p className="wcs-empty-sub">{error}</p>
          <button className="wcs-chip" style={{ marginTop: 16 }} onClick={() => void refresh()}>
            Повторить
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className="wcs-empty">
          <div className="wcs-empty-icon">
            <Sparkles size={26} />
          </div>
          <p className="wcs-empty-title">Лента пока пуста</p>
          <p className="wcs-empty-sub">
            Станьте первым: поделитесь фото или видео прямо сейчас.
          </p>
        </div>
      ) : (
        <div className="wcs-feed">
          {posts.map(postCard)}
          <div className="wcs-load-more">
            <button onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? "Загружаем…" : "Показать ещё"}
            </button>
          </div>
        </div>
      )}
    </>
  );

  const storiesSection = (
    <div className="wcs-section">
      <div className="wcs-section-head">
        <h2 className="wcs-section-title">Истории</h2>
        <button className="wcs-chip" onClick={() => storyInputRef.current?.click()}>
          <Camera size={15} /> Добавить
        </button>
      </div>
      {storyGroups.length === 0 ? (
        <div className="wcs-empty">
          <div className="wcs-empty-icon">
            <Camera size={26} />
          </div>
          <p className="wcs-empty-title">Историй пока нет</p>
          <p className="wcs-empty-sub">Загрузите фото или видео — история живёт 24 часа.</p>
        </div>
      ) : (
        <div className="wcs-story-grid">
          {storyGroups.map((group) => (
            <button
              className="wcs-story-card"
              key={group.author.id}
              onClick={() => setViewer(group)}
            >
              <span className={`wcs-story-ring${group.hasUnseen ? "" : " is-seen"}`}>
                <span className="wcs-story-inner">
                  <MiniAvatar
                    url={group.author.avatar_url}
                    name={authorName(group.author)}
                    seed={group.author.username}
                    size={104}
                    radius={999}
                  />
                </span>
              </span>
              <span className="wcs-story-card-name">{authorName(group.author)}</span>
              <span className="wcs-story-card-meta">
                {group.stories.length} · {timeAgo(group.latest.created_at)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const peopleSection = (
    <div className="wcs-section">
      <div className="wcs-section-head">
        <h2 className="wcs-section-title">Люди</h2>
      </div>
      <div className="wcs-search">
        <Search size={16} />
        <input
          value={peopleQuery}
          onChange={(e) => setPeopleQuery(e.target.value)}
          placeholder="Найти человека по имени или @username"
        />
        {peopleQuery && (
          <button onClick={() => setPeopleQuery("")} aria-label="Очистить">
            <X size={15} />
          </button>
        )}
      </div>

      {peopleQuery.trim().length >= 2 ? (
        peopleLoading ? (
          <div className="wcs-inline-loading">
            <Loader2 size={15} className="animate-spin" /> Ищем людей…
          </div>
        ) : people.length ? (
          <div className="wcs-people">{people.map(personCard)}</div>
        ) : (
          <p className="wcs-inline-empty">Никого не нашли по запросу «{peopleQuery.trim()}»</p>
        )
      ) : suggested.length ? (
        <>
          <p className="wcs-section-label">Рекомендации</p>
          <div className="wcs-people">{suggested.map(personCard)}</div>
        </>
      ) : (
        <p className="wcs-inline-empty">Пока некого рекомендовать — начните поиск выше.</p>
      )}
    </div>
  );

  const profileSection = (
    <div className="wcs-section">
      <div className="wcs-profile-card">
        <span className="wcs-profile-cover" aria-hidden />
        <div className="wcs-profile-main">
          <MiniAvatar
            url={me.avatar_url}
            name={me.nickname}
            seed={me.username}
            size={86}
            radius={28}
          />
          <div className="wcs-profile-names">
            <p className="wcs-profile-name">
              {me.nickname}
              {verifyLevelOf(meAuthor) && (
                <Verified size="sm" level={verifyLevelOf(meAuthor)!} />
              )}
            </p>
            <p className="wcs-profile-handle">@{me.username}</p>
          </div>
        </div>
        {me.bio && <p className="wcs-profile-bio">{me.bio}</p>}
        <div className="wcs-profile-stats">
          <div>
            <strong>{socialMe?.posts_count ?? 0}</strong>
            <span>постов</span>
          </div>
          <div>
            <strong>{socialMe?.followers_count ?? 0}</strong>
            <span>подписчиков</span>
          </div>
          <div>
            <strong>{socialMe?.following_count ?? 0}</strong>
            <span>подписок</span>
          </div>
        </div>
        <div className="wcs-profile-actions">
          <button className="wcs-chip" onClick={() => void refresh()}>
            Обновить
          </button>
          <button className="wcs-chip" onClick={onLogout}>
            <LogOut size={15} /> Выйти
          </button>
        </div>
      </div>

      <p className="wcs-section-label">Мои посты</p>
      {posts.filter((p) => p.author_id === me.id).length ? (
        <div className="wcs-feed">{posts.filter((p) => p.author_id === me.id).map(postCard)}</div>
      ) : (
        <p className="wcs-inline-empty">Вы ещё ничего не публиковали.</p>
      )}
    </div>
  );

  /* Чаты — полноценный мессенджер (группы, каналы, голосовые, кружки,
     звонки) живёт отдельным полноэкранным слоем при активной вкладке. */
  const chatsSection = null;

  /* ---------------- настройки (перенос функций из Cordy) ---------------- */

  const [youSeed, setYouSeed] = useState<string>(() => getYouSeedId());
  const [routeInput, setRouteInput] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);

  const winPro = hasWinPro(me);

  const enableYou = (seedId?: string) => {
    if (!winPro) {
      flash("Material You доступна с WinPro");
      return;
    }
    const id = seedId ?? (getYouSeedId() === "default" ? YOU_SEEDS[0].id : getYouSeedId());
    setYouSeed(id);
    saveYouSeedId(id);
    applyYouPalette(id);
    saveThemeId(YOU_THEME_ID);
    applyTheme(getThemeById(YOU_THEME_ID) ?? getThemeById(CLASSIC_THEME_ID)!);
    flash("Тема Material You включена");
  };

  const disableYou = () => {
    const classic = getThemeById(CLASSIC_THEME_ID);
    if (classic) {
      saveThemeId(CLASSIC_THEME_ID);
      applyTheme(classic);
    }
    flash("Обычная тема включена");
  };

  const goRoute = () => {
    const raw = routeInput.trim();
    if (!raw) return;
    const path = raw.startsWith("/") ? raw : `/${raw}`;
    setRouteInput("");
    navigate(path);
  };

  const settingsSection = (
    <div className="wcs-section">
      <div className="wcs-section-head">
        <h2 className="wcs-section-title">Настройки</h2>
        <span className="wcs-setting-version" onClick={onVersionTap} title="Версия приложения">
          {APP_VERSION}
        </span>
      </div>

      {/* Тема Material You — только для WinPro */}
      <p className="wcs-section-label">Тема Material You</p>
      {winPro ? (
        <div className="wcs-settings-card">
          <div className="wcs-you-grid">
            {YOU_SEEDS.map((seed) => (
              <button
                key={seed.id}
                className={`wcs-you-swatch${youSeed === seed.id ? " is-active" : ""}`}
                onClick={() => enableYou(seed.id)}
                title={seed.name}
              >
                <span style={{ background: seed.primary }} />
                <span style={{ background: seed.secondary }} />
                <span style={{ background: seed.tertiary }} />
                <em>{seed.name}</em>
              </button>
            ))}
          </div>
          <div className="wcs-you-actions">
            <button className="wcs-chip" onClick={() => enableYou()}>
              <Palette size={15} /> Включить Material You
            </button>
            <button className="wcs-chip" onClick={disableYou}>
              Обычная тема
            </button>
          </div>
        </div>
      ) : (
        <div className="wcs-settings-card">
          <p className="wcs-setting-locked">
            <Crown size={15} /> Material You доступна только с подпиской WinPro
          </p>
        </div>
      )}

      {/* Переход по роуту */}
      <p className="wcs-section-label">Переход по роуту</p>
      <div className="wcs-settings-card">
        <div className="wcs-route-row">
          <input
            className="wcs-comment-input"
            placeholder="/feed, /chats, /themes/you/chat…"
            value={routeInput}
            onChange={(e) => setRouteInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") goRoute();
            }}
          />
          <button className="wcs-chip" onClick={goRoute}>
            Перейти
          </button>
        </div>
      </div>

      {/* Cordy Messenger — скрытая функция, открывается флагом из админ-терминала */}
      {flags.is_cordy_messenger_active && (
        <>
          <p className="wcs-section-label">Скрытые функции</p>
          <div className="wcs-settings-card">
            <div className="wcs-you-actions">
              <button className="wcs-chip" onClick={onOpenMessenger}>
                <MessagesSquare size={15} /> Cordy Messenger (архив)
              </button>
            </div>
          </div>
        </>
      )}

      {/* Инструменты разработчика */}
      {devMode && (
        <>
          <p className="wcs-section-label">Инструменты</p>
          <div className="wcs-settings-card">
            <div className="wcs-you-actions">
              <button className="wcs-chip" onClick={() => setDevOpen(true)}>
                <Bug size={15} /> Логи и dev mode
              </button>
            </div>
          </div>
        </>
      )}

      {/* Админ — только @admin */}
      {isAdmin && (
        <>
          <p className="wcs-section-label">Администрирование</p>
          <div className="wcs-settings-card">
            <div className="wcs-you-actions">
              <button className="wcs-chip" onClick={() => setTermOpen(true)}>
                <Terminal size={15} /> Admin Terminal
              </button>
              <button className="wcs-chip" onClick={() => setPanelOpen(true)}>
                <ShieldCheck size={15} /> Админ-панель
              </button>
            </div>
          </div>
        </>
      )}

      {/* Аккаунт */}
      <p className="wcs-section-label">Аккаунт</p>
      <div className="wcs-settings-card">
        <div className="wcs-you-actions">
          <button className="wcs-chip" onClick={onLogout}>
            <LogOut size={15} /> Выйти
          </button>
        </div>
      </div>
    </div>
  );

  const sections: Record<Tab, ReactNode> = {
    feed: feedSection,
    stories: storiesSection,
    people: peopleSection,
    profile: profileSection,
    chats: chatsSection,
    settings: settingsSection,
  };

  return (
    <div className="wcs-root wcs-app" role="application" aria-label="WinChat Open">
      <div className="wcs-bg" aria-hidden />
      <div className="wcs-grid" aria-hidden />

      <div className="wcs-layout">
        {/* Левая навигация (десктоп) */}
        <aside className="wcs-nav">
          <BrandMark onTap={onBrandTap} />

          <nav className="wcs-nav-items" aria-label="Разделы">
            {tabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={`wcs-nav-item${tab === id ? " is-active" : ""}`}
                onClick={() => goTab(id)}
                aria-current={tab === id}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <button className="wcs-nav-me" onClick={() => goTab("profile")}>
            <MiniAvatar
              url={me.avatar_url}
              name={me.nickname}
              seed={me.username}
              size={38}
              radius={13}
            />
            <span className="wcs-nav-me-text">
              <strong>{me.nickname}</strong>
              <em>@{me.username}</em>
            </span>
          </button>
        </aside>

        {/* Основная колонка */}
        <div className="wcs-main">
          <header className="wcs-head">
            <div className="wcs-head-mobile">
              <BrandMark compact onTap={onBrandTap} />
            </div>
            <h1 className="wcs-head-title">
              {tab === "feed"
                ? "Лента"
                : tab === "stories"
                  ? "Истории"
                  : tab === "people"
                    ? "Люди"
                    : tab === "profile"
                      ? "Профиль"
                      : tab === "chats"
                        ? "Чаты"
                        : "Настройки"}
            </h1>
            <div className="wcs-head-actions">
              <button
                className="wcs-icon-btn"
                onClick={() => goTab("people")}
                aria-label="Найти людей"
                title="Найти людей"
              >
                <Search size={17} />
              </button>
              <button
                className="wcs-icon-btn"
                onClick={() => storyInputRef.current?.click()}
                aria-label="Добавить историю"
                title="Добавить историю"
              >
                <Camera size={17} />
              </button>
            </div>
          </header>

          <div className="wcs-scroll" ref={scrollRef}>
            <div className="wcs-shell">
              {notice && <div className="wcs-toast">{notice}</div>}
              {sections[tab]}
            </div>
          </div>

          {/* Нижняя навигация (телефон) */}
          <nav className="wcs-bottom-nav" aria-label="Разделы">
            {tabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={`wcs-bottom-item${tab === id ? " is-active" : ""}`}
                onClick={() => goTab(id)}
                aria-current={tab === id}
              >
                <Icon size={20} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Чаты — полноценный мессенджер поверх соцсети */}
      {tab === "chats" && (
        <div className="wcs-chats-layer" role="region" aria-label="Чаты">
          <button className="wcs-chats-back" onClick={() => goTab("feed")}>
            <X size={17} />
            <span>Лента</span>
          </button>
          <Messenger
            me={me}
            onProfileSaved={onProfileSaved}
            onLogout={onLogout}
            onShowLegacy={onShowLegacy}
          />
        </div>
      )}

      {/* скрытые input-ы */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => pickFiles(e.target.files)}
      />
      <input
        ref={storyInputRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={(e) => void addStory(e.target.files)}
      />

      {viewer && (
        <StoryViewer
          group={viewer}
          me={me}
          onClose={() => setViewer(null)}
          onViewed={markViewed}
        />
      )}

      {/* Dev mode: логи, флаги, переход по роуту */}
      {devOpen && (
        <div className="wcs-lightbox" onClick={() => setDevOpen(false)} role="dialog" aria-modal="true">
          <div
            className="wcs-compose"
            style={{ maxWidth: 520, width: "min(520px, calc(100vw - 24px))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wcs-compose-head">
              <span style={{ fontWeight: 800, fontSize: 18 }}>Режим разработчика</span>
              <button className="wcs-icon-btn" onClick={() => setDevOpen(false)} aria-label="Закрыть">
                <X size={18} />
              </button>
            </div>
            <DevModePanel isAdmin={isAdmin} onOpenTerminal={() => setTermOpen(true)} />
          </div>
        </div>
      )}

      {/* Admin Terminal — только @admin */}
      {termOpen && isAdmin && (
        <AdminTerminal
          me={me}
          open={termOpen}
          onClose={() => setTermOpen(false)}
          onProfileUpdated={() => void refresh()}
        />
      )}

      {/* Админ-панель — только @admin */}
      {panelOpen && isAdmin && <AdminPanel meId={me.id} onClose={() => setPanelOpen(false)} />}

      {lightbox &&
        createPortal(
          <div className="wcs-lightbox" onClick={() => setLightbox(null)}>
            <button
              className="wcs-icon-btn wcs-lightbox-close"
              onClick={() => setLightbox(null)}
              aria-label="Закрыть"
            >
              <X size={18} />
            </button>
            {/\.(mp4|webm|mov|m4v)(\?|$)/i.test(lightbox) ? (
              <video
                src={lightbox}
                controls
                autoPlay
                playsInline
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <img src={lightbox} alt="" onClick={(e) => e.stopPropagation()} />
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
