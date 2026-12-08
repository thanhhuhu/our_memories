-- 005 · Snaps (quick photo + caption, like Locket), push notifications, animated GIF uploads
-- Run once in Supabase → SQL Editor (safe to run again). Needs 004_diary_wish_details.sql first.
-- After running it, finish the push setup with the last step of README section 7 (it tells the database where to send notifications).

-- Snaps -------------------------------------------------------------------------------
create table if not exists public.snaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_path text not null,
  caption text not null default '' check (char_length(caption) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists snaps_created_idx on public.snaps (created_at desc);

alter table public.snaps enable row level security;
drop policy if exists "members read" on public.snaps;
create policy "members read" on public.snaps for select to authenticated using (public.is_member());
drop policy if exists "members add own" on public.snaps;
create policy "members add own" on public.snaps
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
drop policy if exists "members delete own" on public.snaps;
create policy "members delete own" on public.snaps
  for delete to authenticated using (public.is_member() and user_id = auth.uid());
grant select, insert, delete on public.snaps to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.snaps;
exception when duplicate_object then null;
end $$;

-- Phones/browsers that asked for notifications ------------------------------------------
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own subscriptions" on public.push_subscriptions;
create policy "own subscriptions" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (public.is_member() and user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Animated GIFs keep their animation when uploaded ----------------------------------------
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'photos';

-- Tell the push server when something new is added ------------------------------------------
-- The address and secret live in a private table the app can't read. Fill it in with README section 7.
create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from anon, authenticated;
create table if not exists private.push_settings (
  id boolean primary key default true check (id), -- only one row
  url text not null,
  secret text not null
);

create or replace function private.notify_push()
returns trigger
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare s private.push_settings;
begin
  select * into s from private.push_settings where id;
  if s.url is null then
    return new; -- push not set up yet: do nothing
  end if;
  perform net.http_post(
    url := s.url,
    body := jsonb_build_object('table', tg_table_name, 'record', to_jsonb(new)),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s.secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  return new; -- never block saving because of a notification problem
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['snaps', 'memories', 'journal_entries', 'comments', 'entry_comments', 'bucket_comments', 'reactions', 'entry_reactions'] loop
    execute format('drop trigger if exists push_on_insert on public.%I', t);
    execute format('create trigger push_on_insert after insert on public.%I for each row execute function private.notify_push()', t);
  end loop;
end $$;
