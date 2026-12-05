-- =====================================================================
--  WinChat Open  -  social layer
--  ВЫПОЛНЯТЬ ТОЛЬКО НА CORDY-CORE (Server 1):
--  https://iksgubxxxspkjwsazrwq.supabase.co  ->  SQL Editor  ->  Run
--
--  Остальные серверы (AUTH, CALLS, MEDIA-1, MEDIA-2, STICKERS) ничего
--  не требуют: приложение использует их уже существующие таблицы/бакеты.
--
--  Скрипт идемпотентный: можно запускать повторно.
--  Существующие колонки не удаляются и не переименовываются,
--  добавляются только недостающие (add column if not exists).
--  Допущение: id чатов - uuid (значение по умолчанию в Supabase).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Базовые таблицы (на случай, если чего-то нет)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key,
  username text,
  created_at timestamptz default now()
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_members (
  chat_id uuid not null,
  user_id uuid not null,
  role text default 'member'
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now()
);

create table if not exists public.app_settings (
  key text primary key,
  value text,
  updated_at timestamptz default now()
);

-- ---------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------

-- Глобальный админ - профиль с username admin (без учёта регистра)
create or replace function public.open_is_admin(_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = _uid and lower(p.username) = 'admin'
  );
$$;

create or replace function public.open_require_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.open_is_admin(auth.uid()) then
    raise exception 'forbidden: admin only' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. profiles: новые колонки профиля соцсети
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists username text,
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists cover_url text,
  add column if not exists bio text,
  add column if not exists website text,
  add column if not exists location text,
  add column if not exists followers_count integer not null default 0,
  add column if not exists following_count integer not null default 0,
  add column if not exists posts_count integer not null default 0,
  add column if not exists last_seen_at timestamptz,
  add column if not exists verify_status text default 'user',
  add column if not exists badges text default '',
  add column if not exists winpro_until timestamptz,
  add column if not exists is_winchat_glass text default 'is_winchat_glass_no',
  add column if not exists ban_reason text,
  add column if not exists banned_at timestamptz,
  add column if not exists nickname text,
  add column if not exists verified boolean default false,
  add column if not exists is_winchat_legacy text default 'is_winchat_legacy_false',
  add column if not exists oobe_version text,
  add column if not exists legacy_welcome_seen_at timestamptz,
  add column if not exists created_at timestamptz default now();

do $$
begin
  create unique index if not exists profiles_username_lower_uidx
    on public.profiles (lower(username));
exception when others then
  raise notice 'profiles_username_lower_uidx skipped: %', sqlerrm;
end $$;

create index if not exists profiles_created_idx on public.profiles (created_at);

-- В Cordy имя профиля хранится в nickname. WinChat Open использует display_name:
-- колонки синхронизируются в обе стороны, старые клиенты продолжают работать.
create or replace function public.open_profiles_sync_name()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.display_name := coalesce(nullif(new.display_name, ''), new.nickname);
    new.nickname := coalesce(nullif(new.nickname, ''), new.display_name, new.username);
  else
    if new.display_name is distinct from old.display_name then
      new.nickname := coalesce(nullif(new.display_name, ''), new.username);
    elsif new.nickname is distinct from old.nickname then
      new.display_name := new.nickname;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists open_profiles_sync_name_biu on public.profiles;
create trigger open_profiles_sync_name_biu
  before insert or update on public.profiles
  for each row execute function public.open_profiles_sync_name();

update public.profiles
set display_name = nickname
where display_name is null and nickname is not null;

-- ---------------------------------------------------------------------
-- 3. chats / chat_members / messages: новые колонки
-- ---------------------------------------------------------------------
-- В Cordy тип чата задаётся флагами is_group / is_channel
-- (оба false - личный диалог)
alter table public.chats
  add column if not exists title text,
  add column if not exists name text,
  add column if not exists description text,
  add column if not exists avatar_url text,
  add column if not exists created_by uuid,
  add column if not exists is_group boolean not null default false,
  add column if not exists is_channel boolean not null default false,
  add column if not exists verified boolean not null default false,
  add column if not exists is_official boolean not null default false,
  add column if not exists dm_key text,
  add column if not exists last_message_at timestamptz,
  add column if not exists last_message_preview text,
  add column if not exists last_sender_id uuid;

alter table public.chat_members
  add column if not exists role text default 'member',
  add column if not exists joined_at timestamptz default now(),
  add column if not exists last_read_at timestamptz,
  add column if not exists is_muted boolean not null default false;

alter table public.messages
  add column if not exists sender_id uuid,
  add column if not exists content text,
  add column if not exists image_url text,
  add column if not exists video_url text,
  add column if not exists file_url text,
  add column if not exists file_name text,
  add column if not exists sticker_url text,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

alter table public.admin_audit
  add column if not exists admin_id uuid,
  add column if not exists action text,
  add column if not exists target_id uuid,
  add column if not exists details jsonb default '{}'::jsonb;

-- ---------------------------------------------------------------------
-- 4. Соцсеть: посты
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text,
  -- Медиа: массив публичных URL (фото/видео на MEDIA-1/MEDIA-2).
  media_urls jsonb not null default '[]'::jsonb,
  -- 'photo' | 'video' | 'mixed' | 'text'
  media_type text not null default 'text',
  location text,
  -- 'public' | 'followers' | 'private'
  visibility text not null default 'public',
  likes_count integer not null default 0,
  comments_count integer not null default 0,
  shares_count integer not null default 0,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Таблица могла существовать раньше (в другом виде) — доводим колонки.
alter table public.posts
  add column if not exists author_id uuid,
  add column if not exists content text,
  add column if not exists media_urls jsonb not null default '[]'::jsonb,
  add column if not exists media_type text not null default 'text',
  add column if not exists location text,
  add column if not exists visibility text not null default 'public',
  add column if not exists likes_count integer not null default 0,
  add column if not exists comments_count integer not null default 0,
  add column if not exists shares_count integer not null default 0,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists posts_created_idx
  on public.posts (created_at desc) where deleted_at is null;
create index if not exists posts_author_created_idx
  on public.posts (author_id, created_at desc) where deleted_at is null;

-- ---------------------------------------------------------------------
-- 5. Соцсеть: лайки постов
-- ---------------------------------------------------------------------
create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_likes_user_idx on public.post_likes (user_id);

-- ---------------------------------------------------------------------
-- 6. Соцсеть: комментарии (с ответами и лайками)
-- ---------------------------------------------------------------------
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.post_comments(id) on delete cascade,
  content text not null,
  likes_count integer not null default 0,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

-- Таблица могла существовать раньше (в другом виде) — доводим колонки.
alter table public.post_comments
  add column if not exists post_id uuid,
  add column if not exists author_id uuid,
  add column if not exists parent_id uuid,
  add column if not exists content text,
  add column if not exists likes_count integer not null default 0,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

create index if not exists post_comments_post_idx
  on public.post_comments (post_id, created_at) where deleted_at is null;

create table if not exists public.post_comment_likes (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

-- ---------------------------------------------------------------------
-- 7. Соцсеть: истории
-- ---------------------------------------------------------------------
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  media_url text not null,
  -- 'photo' | 'video'
  media_type text not null default 'photo',
  caption text,
  -- Закреплённая история (не истекает) — «актуальное».
  is_highlight boolean not null default false,
  views_count integer not null default 0,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

-- Таблица могла существовать раньше (в другом виде) — доводим колонки.
alter table public.stories
  add column if not exists author_id uuid,
  add column if not exists media_url text,
  add column if not exists media_type text not null default 'photo',
  add column if not exists caption text,
  add column if not exists is_highlight boolean not null default false,
  add column if not exists views_count integer not null default 0,
  add column if not exists expires_at timestamptz not null default (now() + interval '24 hours'),
  add column if not exists created_at timestamptz not null default now();

create index if not exists stories_author_idx
  on public.stories (author_id, created_at desc);
create index if not exists stories_expires_idx
  on public.stories (expires_at);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

-- ---------------------------------------------------------------------
-- 8. Соцсеть: подписки (follow)
-- ---------------------------------------------------------------------
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_no_self check (follower_id <> following_id)
);

-- Таблица могла существовать раньше (в другом виде) — доводим колонки.
alter table public.follows
  add column if not exists follower_id uuid,
  add column if not exists following_id uuid,
  add column if not exists created_at timestamptz not null default now();

create index if not exists follows_following_idx on public.follows (following_id);

-- ---------------------------------------------------------------------
-- 9. Счётчики: триггеры (лайки, комментарии, истории, подписки, посты)
-- ---------------------------------------------------------------------

-- likes_count у поста
create or replace function public.open_posts_like_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts
      set likes_count = likes_count + 1
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.posts
      set likes_count = greatest(0, likes_count - 1)
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists open_post_likes_count on public.post_likes;
create trigger open_post_likes_count
  after insert or delete on public.post_likes
  for each row execute function public.open_posts_like_count();

-- comments_count у поста
create or replace function public.open_post_comments_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.deleted_at is null then
    update public.posts
      set comments_count = comments_count + 1
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.posts
      set comments_count = greatest(0, comments_count - 1)
      where id = old.post_id;
    return old;
  elsif tg_op = 'UPDATE' then
    if old.deleted_at is null and new.deleted_at is not null then
      update public.posts
        set comments_count = greatest(0, comments_count - 1)
        where id = new.post_id;
    elsif old.deleted_at is not null and new.deleted_at is null then
      update public.posts
        set comments_count = comments_count + 1
        where id = new.post_id;
    end if;
    return new;
  end if;
  return null;
end;
$$;

drop trigger if exists open_post_comments_count on public.post_comments;
create trigger open_post_comments_count
  after insert or update or delete on public.post_comments
  for each row execute function public.open_post_comments_count();

-- likes_count у комментария
create or replace function public.open_comment_like_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.post_comments
      set likes_count = likes_count + 1
      where id = new.comment_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.post_comments
      set likes_count = greatest(0, likes_count - 1)
      where id = old.comment_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists open_comment_likes_count on public.post_comment_likes;
create trigger open_comment_likes_count
  after insert or delete on public.post_comment_likes
  for each row execute function public.open_comment_like_count();

-- views_count у истории
create or replace function public.open_story_view_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.stories
      set views_count = views_count + 1
      where id = new.story_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.stories
      set views_count = greatest(0, views_count - 1)
      where id = old.story_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists open_story_views_count on public.story_views;
create trigger open_story_views_count
  after insert or delete on public.story_views
  for each row execute function public.open_story_view_count();

-- posts_count у профиля
create or replace function public.open_profiles_posts_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.deleted_at is null then
    update public.profiles
      set posts_count = posts_count + 1
      where id = new.author_id;
    return new;
  elsif tg_op = 'DELETE' then
    if old.deleted_at is null then
      update public.profiles
        set posts_count = greatest(0, posts_count - 1)
        where id = old.author_id;
    end if;
    return old;
  elsif tg_op = 'UPDATE' then
    if old.deleted_at is null and new.deleted_at is not null then
      update public.profiles
        set posts_count = greatest(0, posts_count - 1)
        where id = new.author_id;
    elsif old.deleted_at is not null and new.deleted_at is null then
      update public.profiles
        set posts_count = posts_count + 1
        where id = new.author_id;
    end if;
    return new;
  end if;
  return null;
end;
$$;

drop trigger if exists open_profiles_posts_count on public.posts;
create trigger open_profiles_posts_count
  after insert or update or delete on public.posts
  for each row execute function public.open_profiles_posts_count();

-- followers_count / following_count у профиля
create or replace function public.open_follows_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles
      set following_count = following_count + 1
      where id = new.follower_id;
    update public.profiles
      set followers_count = followers_count + 1
      where id = new.following_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.profiles
      set following_count = greatest(0, following_count - 1)
      where id = old.follower_id;
    update public.profiles
      set followers_count = greatest(0, followers_count - 1)
      where id = old.following_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists open_follows_count on public.follows;
create trigger open_follows_count
  after insert or delete on public.follows
  for each row execute function public.open_follows_count();

-- updated_at у поста
create or replace function public.open_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists open_posts_touch on public.posts;
create trigger open_posts_touch
  before update on public.posts
  for each row execute function public.open_touch_updated_at();

-- ---------------------------------------------------------------------
-- 10. RLS и политики
-- ---------------------------------------------------------------------
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_comment_likes enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.follows enable row level security;

-- Посты: читают все, пишут/меняют только авторы (и админ).
drop policy if exists open_posts_read on public.posts;
create policy open_posts_read on public.posts
  for select using (deleted_at is null or public.open_is_admin(auth.uid()));

drop policy if exists open_posts_insert on public.posts;
create policy open_posts_insert on public.posts
  for insert with check (auth.uid() = author_id);

drop policy if exists open_posts_update on public.posts;
create policy open_posts_update on public.posts
  for update using (auth.uid() = author_id or public.open_is_admin(auth.uid()));

drop policy if exists open_posts_delete on public.posts;
create policy open_posts_delete on public.posts
  for delete using (auth.uid() = author_id or public.open_is_admin(auth.uid()));

-- Лайки постов.
drop policy if exists open_post_likes_read on public.post_likes;
create policy open_post_likes_read on public.post_likes
  for select using (true);

drop policy if exists open_post_likes_insert on public.post_likes;
create policy open_post_likes_insert on public.post_likes
  for insert with check (auth.uid() = user_id);

drop policy if exists open_post_likes_delete on public.post_likes;
create policy open_post_likes_delete on public.post_likes
  for delete using (auth.uid() = user_id);

-- Комментарии.
drop policy if exists open_post_comments_read on public.post_comments;
create policy open_post_comments_read on public.post_comments
  for select using (deleted_at is null or public.open_is_admin(auth.uid()));

drop policy if exists open_post_comments_insert on public.post_comments;
create policy open_post_comments_insert on public.post_comments
  for insert with check (auth.uid() = author_id);

drop policy if exists open_post_comments_update on public.post_comments;
create policy open_post_comments_update on public.post_comments
  for update using (auth.uid() = author_id or public.open_is_admin(auth.uid()));

drop policy if exists open_post_comments_delete on public.post_comments;
create policy open_post_comments_delete on public.post_comments
  for delete using (auth.uid() = author_id or public.open_is_admin(auth.uid()));

-- Лайки комментариев.
drop policy if exists open_comment_likes_read on public.post_comment_likes;
create policy open_comment_likes_read on public.post_comment_likes
  for select using (true);

drop policy if exists open_comment_likes_insert on public.post_comment_likes;
create policy open_comment_likes_insert on public.post_comment_likes
  for insert with check (auth.uid() = user_id);

drop policy if exists open_comment_likes_delete on public.post_comment_likes;
create policy open_comment_likes_delete on public.post_comment_likes
  for delete using (auth.uid() = user_id);

-- Истории: видны всем, создаёт/удаляет автор.
drop policy if exists open_stories_read on public.stories;
create policy open_stories_read on public.stories
  for select using (true);

drop policy if exists open_stories_insert on public.stories;
create policy open_stories_insert on public.stories
  for insert with check (auth.uid() = author_id);

drop policy if exists open_stories_update on public.stories;
create policy open_stories_update on public.stories
  for update using (auth.uid() = author_id or public.open_is_admin(auth.uid()));

drop policy if exists open_stories_delete on public.stories;
create policy open_stories_delete on public.stories
  for delete using (auth.uid() = author_id or public.open_is_admin(auth.uid()));

-- Просмотры историй.
drop policy if exists open_story_views_read on public.story_views;
create policy open_story_views_read on public.story_views
  for select using (true);

drop policy if exists open_story_views_insert on public.story_views;
create policy open_story_views_insert on public.story_views
  for insert with check (auth.uid() = viewer_id);

-- Подписки.
drop policy if exists open_follows_read on public.follows;
create policy open_follows_read on public.follows
  for select using (true);

drop policy if exists open_follows_insert on public.follows;
create policy open_follows_insert on public.follows
  for insert with check (auth.uid() = follower_id);

drop policy if exists open_follows_delete on public.follows;
create policy open_follows_delete on public.follows
  for delete using (auth.uid() = follower_id);

-- ---------------------------------------------------------------------
-- 11. Realtime: лента, лайки, комментарии и истории в публикации
-- ---------------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.posts;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.post_likes;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.post_comments;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.stories;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.story_views;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.follows;
  exception when duplicate_object then null;
  end;
end $$;

-- ---------------------------------------------------------------------
-- 12. Гранты (publishable-ключ работает как anon/authenticated)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.posts, public.post_likes, public.post_comments,
  public.post_comment_likes, public.stories, public.story_views, public.follows
  to anon, authenticated;

grant insert, update, delete on public.posts, public.post_likes,
  public.post_comments, public.post_comment_likes, public.stories,
  public.story_views, public.follows
  to authenticated;

-- ---------------------------------------------------------------------
-- 13. Медиа: бакеты
-- ---------------------------------------------------------------------
-- Фото и видео постов и историй грузятся на CORDY-MEDIA-1 / CORDY-MEDIA-2
-- в уже существующие бакеты: attachments, video-attachments.
-- Здесь, на CORE, хранятся только публичные URL (posts.media_urls,
-- stories.media_url). Ничего создавать на медиа-серверах не нужно.

-- ---------------------------------------------------------------------
-- Готово. Повторный запуск безопасен.
-- ---------------------------------------------------------------------
