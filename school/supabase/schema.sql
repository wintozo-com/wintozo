-- =====================================================================
--  CORDY  -  школьное приложение 5 класса
--  Схема базы данных для Supabase
--
--  Как запустить:
--    Supabase  ->  SQL Editor  ->  New query  ->  вставь всё  ->  Run
--  Скрипт можно запускать повторно, ничего не сломается.
--
--  ВАЖНО: сначала зарегистрируйся в приложении под именем "Никита" -
--  этот аккаунт автоматически станет админом (только первый такой).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;


-- ---------------------------------------------------------------------
--  1. cordy_accounts  -  аккаунты
--     (пароль хранится только в виде bcrypt-хеша, таблица закрыта от чтения)
-- ---------------------------------------------------------------------
create table if not exists public.cordy_accounts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 24),
  pass_hash   text not null,
  token       uuid not null unique default gen_random_uuid(),
  created_at  timestamptz not null default now()
);

create unique index if not exists cordy_accounts_name_uq
  on public.cordy_accounts (lower(name));


-- ---------------------------------------------------------------------
--  2. nik_admin  -  админские штуки
--     kind = 'admin'   -> аккаунт-админ (Никита)
--     kind = 'lesson'  -> уроки, которые админ создал сам
-- ---------------------------------------------------------------------
create table if not exists public.nik_admin (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('admin', 'lesson')),
  account_id  uuid references public.cordy_accounts (id) on delete cascade,
  title       text,
  color       text,
  icon        text,
  created_at  timestamptz not null default now()
);

create unique index if not exists nik_admin_admin_uq
  on public.nik_admin (account_id) where kind = 'admin';

create unique index if not exists nik_admin_lesson_uq
  on public.nik_admin (lower(title)) where kind = 'lesson';


-- ---------------------------------------------------------------------
--  3. winchat_raspisanie  -  расписание (одна строка = один урок в дне)
-- ---------------------------------------------------------------------
create table if not exists public.winchat_raspisanie (
  id           uuid primary key default gen_random_uuid(),
  lesson_date  date not null,
  lesson_no    smallint not null check (lesson_no between 1 and 12),
  subject      text not null,
  created_by   uuid references public.cordy_accounts (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (lesson_date, lesson_no)
);

create index if not exists winchat_raspisanie_date_idx
  on public.winchat_raspisanie (lesson_date);


-- ---------------------------------------------------------------------
--  4. domaska  -  домашнее задание (по уроку и дате)
-- ---------------------------------------------------------------------
create table if not exists public.domaska (
  id           uuid primary key default gen_random_uuid(),
  lesson_date  date not null,
  subject      text not null,
  task         text not null check (char_length(task) between 1 and 1000),
  author_id    uuid references public.cordy_accounts (id) on delete set null,
  author_name  text not null default 'Аноним',
  created_at   timestamptz not null default now()
);

create index if not exists domaska_date_idx
  on public.domaska (lesson_date);


-- ---------------------------------------------------------------------
--  5. cordy_messeges  -  сообщения чата
-- ---------------------------------------------------------------------
create table if not exists public.cordy_messeges (
  id           bigint generated always as identity primary key,
  account_id   uuid references public.cordy_accounts (id) on delete set null,
  author_name  text not null,
  body         text not null check (char_length(body) between 1 and 500),
  created_at   timestamptz not null default now()
);

create index if not exists cordy_messeges_created_idx
  on public.cordy_messeges (created_at desc);


-- ---------------------------------------------------------------------
--  ЗАЩИТА (RLS)
--  Читать можно расписание, ДЗ, чат и список уроков.
--  Любые изменения идут ТОЛЬКО через функции ниже, которые проверяют
--  токен пользователя и права админа.
-- ---------------------------------------------------------------------
alter table public.cordy_accounts     enable row level security;
alter table public.nik_admin          enable row level security;
alter table public.winchat_raspisanie enable row level security;
alter table public.domaska            enable row level security;
alter table public.cordy_messeges     enable row level security;

revoke all on public.cordy_accounts     from anon, authenticated;
revoke all on public.nik_admin          from anon, authenticated;
revoke all on public.winchat_raspisanie from anon, authenticated;
revoke all on public.domaska            from anon, authenticated;
revoke all on public.cordy_messeges     from anon, authenticated;

grant select on public.nik_admin          to anon, authenticated;
grant select on public.winchat_raspisanie to anon, authenticated;
grant select on public.domaska            to anon, authenticated;
grant select on public.cordy_messeges     to anon, authenticated;

drop policy if exists "read lessons" on public.nik_admin;
create policy "read lessons" on public.nik_admin
  for select to anon, authenticated using (kind = 'lesson');

drop policy if exists "read schedule" on public.winchat_raspisanie;
create policy "read schedule" on public.winchat_raspisanie
  for select to anon, authenticated using (true);

drop policy if exists "read homework" on public.domaska;
create policy "read homework" on public.domaska
  for select to anon, authenticated using (true);

drop policy if exists "read messages" on public.cordy_messeges;
create policy "read messages" on public.cordy_messeges
  for select to anon, authenticated using (true);


-- ---------------------------------------------------------------------
--  ВНУТРЕННЯЯ функция: токен -> id аккаунта (снаружи недоступна)
-- ---------------------------------------------------------------------
create or replace function public._cordy_uid(p_token uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.cordy_accounts where token = p_token limit 1;
$$;

revoke all on function public._cordy_uid(uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------
--  check_admin_nikita_winchat  -  проверка админа
--  true, если токен принадлежит админу (Никите)
-- ---------------------------------------------------------------------
create or replace function public.check_admin_nikita_winchat(p_token uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.nik_admin n
    join public.cordy_accounts a on a.id = n.account_id
    where n.kind = 'admin' and a.token = p_token
  );
$$;


-- ---------------------------------------------------------------------
--  АККАУНТЫ: регистрация / вход / сессия / смена пароля
-- ---------------------------------------------------------------------
create or replace function public.cordy_register(p_name text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_acc  public.cordy_accounts;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 24 then
    raise exception 'Имя должно быть от 2 до 24 символов';
  end if;
  if char_length(coalesce(p_password, '')) < 4 then
    raise exception 'Пароль должен быть не короче 4 символов';
  end if;
  if exists (select 1 from public.cordy_accounts where lower(name) = lower(v_name)) then
    raise exception 'Это имя уже занято';
  end if;

  begin
    insert into public.cordy_accounts (name, pass_hash)
    values (v_name, crypt(p_password, gen_salt('bf')))
    returning * into v_acc;
  exception when unique_violation then
    raise exception 'Это имя уже занято';
  end;

  -- аккаунт с именем "Никита" становится админом (если админа ещё нет)
  if (v_name = 'Никита' or lower(v_name) = 'никита')
     and not exists (select 1 from public.nik_admin where kind = 'admin') then
    insert into public.nik_admin (kind, account_id, title)
    values ('admin', v_acc.id, 'Никита');
  end if;

  return json_build_object(
    'id', v_acc.id,
    'name', v_acc.name,
    'token', v_acc.token,
    'is_admin', public.check_admin_nikita_winchat(v_acc.token)
  );
end;
$$;


create or replace function public.cordy_login(p_name text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_acc public.cordy_accounts;
begin
  select * into v_acc
  from public.cordy_accounts
  where lower(name) = lower(btrim(coalesce(p_name, '')))
  limit 1;

  if not found or v_acc.pass_hash <> crypt(coalesce(p_password, ''), v_acc.pass_hash) then
    raise exception 'Неверное имя или пароль';
  end if;

  return json_build_object(
    'id', v_acc.id,
    'name', v_acc.name,
    'token', v_acc.token,
    'is_admin', public.check_admin_nikita_winchat(v_acc.token)
  );
end;
$$;


create or replace function public.cordy_me(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acc public.cordy_accounts;
begin
  select * into v_acc from public.cordy_accounts where token = p_token;
  if not found then
    return null;
  end if;

  return json_build_object(
    'id', v_acc.id,
    'name', v_acc.name,
    'token', v_acc.token,
    'is_admin', public.check_admin_nikita_winchat(v_acc.token)
  );
end;
$$;


create or replace function public.cordy_change_password(p_token uuid, p_old text, p_new text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_acc public.cordy_accounts;
begin
  select * into v_acc from public.cordy_accounts where token = p_token;
  if not found then
    raise exception 'Войди в аккаунт заново';
  end if;
  if v_acc.pass_hash <> crypt(coalesce(p_old, ''), v_acc.pass_hash) then
    raise exception 'Старый пароль неверный';
  end if;
  if char_length(coalesce(p_new, '')) < 4 then
    raise exception 'Новый пароль должен быть не короче 4 символов';
  end if;

  update public.cordy_accounts
     set pass_hash = crypt(p_new, gen_salt('bf')),
         token = gen_random_uuid()
   where id = v_acc.id
   returning * into v_acc;

  return json_build_object(
    'id', v_acc.id,
    'name', v_acc.name,
    'token', v_acc.token,
    'is_admin', public.check_admin_nikita_winchat(v_acc.token)
  );
end;
$$;


-- ---------------------------------------------------------------------
--  РАСПИСАНИЕ (только админ):
--  сохранить день целиком (создание и редактирование) / удалить день
-- ---------------------------------------------------------------------
create or replace function public.winchat_save_day(p_token uuid, p_date date, p_subjects text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  if not public.check_admin_nikita_winchat(p_token) then
    raise exception 'Расписание может менять только Никита';
  end if;
  if p_date is null then
    raise exception 'Выбери дату';
  end if;
  if coalesce(array_length(p_subjects, 1), 0) > 12 then
    raise exception 'В день можно поставить не больше 12 уроков';
  end if;

  v_uid := public._cordy_uid(p_token);

  delete from public.winchat_raspisanie where lesson_date = p_date;

  if coalesce(array_length(p_subjects, 1), 0) = 0 then
    return;
  end if;

  insert into public.winchat_raspisanie (lesson_date, lesson_no, subject, created_by)
  select p_date, t.n::smallint, btrim(t.s), v_uid
  from unnest(p_subjects) with ordinality as t(s, n)
  where btrim(t.s) <> '';
end;
$$;


create or replace function public.winchat_delete_day(p_token uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.check_admin_nikita_winchat(p_token) then
    raise exception 'Расписание может менять только Никита';
  end if;
  delete from public.winchat_raspisanie where lesson_date = p_date;
end;
$$;


-- ---------------------------------------------------------------------
--  ДОМАШКА: добавить может любой, удалить - админ (и автор своё)
-- ---------------------------------------------------------------------
create or replace function public.domaska_add(p_token uuid, p_date date, p_subject text, p_task text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acc public.cordy_accounts;
begin
  select * into v_acc from public.cordy_accounts where token = p_token;
  if not found then
    raise exception 'Войди в аккаунт, чтобы добавить ДЗ';
  end if;
  if p_date is null then
    raise exception 'Выбери дату урока';
  end if;
  if btrim(coalesce(p_subject, '')) = '' then
    raise exception 'Выбери урок';
  end if;
  if btrim(coalesce(p_task, '')) = '' then
    raise exception 'Напиши задание';
  end if;

  insert into public.domaska (lesson_date, subject, task, author_id, author_name)
  values (p_date, btrim(p_subject), btrim(p_task), v_acc.id, v_acc.name);
end;
$$;


create or replace function public.domaska_delete(p_token uuid, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := public._cordy_uid(p_token);
  if v_uid is null then
    raise exception 'Войди в аккаунт';
  end if;

  if public.check_admin_nikita_winchat(p_token) then
    delete from public.domaska where id = p_id;
  else
    delete from public.domaska where id = p_id and author_id = v_uid;
  end if;
end;
$$;


-- ---------------------------------------------------------------------
--  СВОИ УРОКИ АДМИНА (хранятся в nik_admin, kind = 'lesson')
-- ---------------------------------------------------------------------
create or replace function public.nik_add_lesson(p_token uuid, p_title text, p_color text, p_icon text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.check_admin_nikita_winchat(p_token) then
    raise exception 'Уроки может создавать только Никита';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) < 2 or char_length(btrim(p_title)) > 30 then
    raise exception 'Название урока: от 2 до 30 символов';
  end if;

  begin
    insert into public.nik_admin (kind, title, color, icon)
    values ('lesson', btrim(p_title), p_color, p_icon);
  exception when unique_violation then
    raise exception 'Такой урок уже есть';
  end;
end;
$$;


create or replace function public.nik_delete_lesson(p_token uuid, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.check_admin_nikita_winchat(p_token) then
    raise exception 'Уроки может удалять только Никита';
  end if;
  delete from public.nik_admin where id = p_id and kind = 'lesson';
end;
$$;


-- ---------------------------------------------------------------------
--  ЧАТ: отправить / удалить сообщение (админ - любое, автор - своё)
-- ---------------------------------------------------------------------
create or replace function public.cordy_send_message(p_token uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acc public.cordy_accounts;
begin
  select * into v_acc from public.cordy_accounts where token = p_token;
  if not found then
    raise exception 'Войди в аккаунт, чтобы писать в чат';
  end if;
  if btrim(coalesce(p_body, '')) = '' then
    raise exception 'Сообщение пустое';
  end if;
  if char_length(btrim(p_body)) > 500 then
    raise exception 'Сообщение слишком длинное (максимум 500 символов)';
  end if;

  insert into public.cordy_messeges (account_id, author_name, body)
  values (v_acc.id, v_acc.name, btrim(p_body));
end;
$$;


create or replace function public.cordy_delete_message(p_token uuid, p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := public._cordy_uid(p_token);
  if v_uid is null then
    raise exception 'Войди в аккаунт';
  end if;

  if public.check_admin_nikita_winchat(p_token) then
    delete from public.cordy_messeges where id = p_id;
  else
    delete from public.cordy_messeges where id = p_id and account_id = v_uid;
  end if;
end;
$$;


-- ---------------------------------------------------------------------
--  ПРАВА НА ВЫЗОВ ФУНКЦИЙ
-- ---------------------------------------------------------------------
grant execute on function public.check_admin_nikita_winchat(uuid)               to anon, authenticated;
grant execute on function public.cordy_register(text, text)                     to anon, authenticated;
grant execute on function public.cordy_login(text, text)                        to anon, authenticated;
grant execute on function public.cordy_me(uuid)                                 to anon, authenticated;
grant execute on function public.cordy_change_password(uuid, text, text)        to anon, authenticated;
grant execute on function public.winchat_save_day(uuid, date, text[])           to anon, authenticated;
grant execute on function public.winchat_delete_day(uuid, date)                 to anon, authenticated;
grant execute on function public.domaska_add(uuid, date, text, text)            to anon, authenticated;
grant execute on function public.domaska_delete(uuid, uuid)                     to anon, authenticated;
grant execute on function public.nik_add_lesson(uuid, text, text, text)         to anon, authenticated;
grant execute on function public.nik_delete_lesson(uuid, uuid)                  to anon, authenticated;
grant execute on function public.cordy_send_message(uuid, text)                 to anon, authenticated;
grant execute on function public.cordy_delete_message(uuid, bigint)             to anon, authenticated;


-- ---------------------------------------------------------------------
--  REALTIME: чтобы новое ДЗ, расписание и сообщения появлялись сразу
-- ---------------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.cordy_messeges;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.domaska;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.winchat_raspisanie;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.nik_admin;
  exception when others then null;
  end;
end
$$;

-- Готово! Теперь открой приложение и зарегистрируйся как "Никита".
