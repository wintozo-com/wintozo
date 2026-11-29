-- ============================================================
-- Cordy 8.0 — отдельный сервер только для звонков
-- Проект: https://aldaxgqrzargwjmmhfqp.supabase.co
--
-- Примените этот файл в Supabase SQL Editor на сервере звонков.
-- Профили, чаты и сообщения остаются на основном сервере; сюда
-- пишутся только события сигнализации WebRTC (call_signals).
-- ============================================================

create table if not exists public.call_signals (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  chat_id     text not null,
  event       text not null,
  call_id     text not null,
  from_user   text not null,
  to_user     text not null,
  device_id   text,
  kind        text,
  role        text,
  source      text default 'web',
  sdp         text,
  candidate   jsonb,
  reason      text
);

-- Миграция для уже созданной таблицы без ролей.
alter table public.call_signals add column if not exists role text;
alter table public.call_signals add column if not exists source text default 'web';

create index if not exists call_signals_chat_created_idx
  on public.call_signals (chat_id, created_at desc);

create index if not exists call_signals_call_id_idx
  on public.call_signals (call_id);

alter table public.call_signals enable row level security;

-- Звонки работают с publishable (anon) ключом без пользовательской сессии,
-- поэтому политики открытые. Идентификаторы чатов/звонков не являются
-- секретом для участников, а фильтр подписки Realtime идёт по chat_id.
drop policy if exists "call_signals_select" on public.call_signals;
create policy "call_signals_select"
  on public.call_signals for select
  using (true);

drop policy if exists "call_signals_insert" on public.call_signals;
create policy "call_signals_insert"
  on public.call_signals for insert
  with check (true);

-- Разрешить периодическую очистку старых сигналов.
drop policy if exists "call_signals_delete" on public.call_signals;
create policy "call_signals_delete"
  on public.call_signals for delete
  using (true);

grant usage on schema public to anon, authenticated;
grant select, insert, delete on public.call_signals to anon, authenticated;

-- Включить Realtime для таблицы (идентично повторному запуску).
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'call_signals'
  ) then
    alter publication supabase_realtime add table public.call_signals;
  end if;
end $$;

-- Полезно для ручной проверки в SQL Editor:
-- select * from public.call_signals order by created_at desc limit 20;
