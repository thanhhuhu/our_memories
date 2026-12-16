-- 006 · Notifications for changes too: tell the other person when something is added, edited or deleted
-- Run once in Supabase → SQL Editor (safe to run again). Needs 005_snaps_push.sql first.
-- Nothing else to set up: it uses the same push address and secret as 005 (README section 7).

-- One trigger function for insert, update and delete.
-- It sends: table, op (INSERT/UPDATE/DELETE), record (the new row, or the deleted row),
-- old_record (on UPDATE) and actor (who made the change).
create or replace function private.notify_push()
returns trigger
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  s private.push_settings;
  rec jsonb;
  old_rec jsonb;
  who uuid;
begin
  if tg_op = 'DELETE' then
    rec := to_jsonb(old);
  else
    rec := to_jsonb(new);
  end if;
  if tg_op = 'UPDATE' then
    old_rec := to_jsonb(old);
    -- Saved without changing anything that shows: stay quiet.
    -- (A wish only losing its linked memory happens when that memory is deleted: also quiet.)
    if (rec - 'updated_at' - 'memory_id') = (old_rec - 'updated_at' - 'memory_id')
       and (rec ->> 'memory_id' is null or rec ->> 'memory_id' = old_rec ->> 'memory_id') then
      return new;
    end if;
  end if;

  -- Memories removed because their chapter was deleted: the chapter's notification covers them.
  if tg_op = 'DELETE' and tg_table_name = 'memories'
     and not exists (select 1 from public.chapters where id = (rec ->> 'chapter_id')::uuid) then
    return old;
  end if;

  who := coalesce(auth.uid(), (rec ->> 'user_id')::uuid, (rec ->> 'created_by')::uuid);
  if who is null then
    return coalesce(new, old); -- not done by one of you (e.g. a script): no notification
  end if;

  select * into s from private.push_settings where id;
  if s.url is null then
    return coalesce(new, old); -- push not set up yet: do nothing
  end if;

  perform net.http_post(
    url := s.url,
    body := jsonb_build_object('table', tg_table_name, 'op', tg_op, 'record', rec, 'old_record', old_rec, 'actor', who),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s.secret),
    timeout_milliseconds := 5000
  );
  return coalesce(new, old);
exception when others then
  return coalesce(new, old); -- never block saving because of a notification problem
end;
$$;

do $$
declare t text;
begin
  -- Something new
  foreach t in array array[
    'snaps', 'memories', 'chapters', 'journal_entries', 'bucket_items', 'bucket_todos', 'bucket_savings',
    'comments', 'entry_comments', 'bucket_comments', 'reactions', 'entry_reactions'
  ] loop
    execute format('drop trigger if exists push_on_insert on public.%I', t);
    execute format('create trigger push_on_insert after insert on public.%I for each row execute function private.notify_push()', t);
  end loop;

  -- Something edited
  foreach t in array array['memories', 'chapters', 'journal_entries', 'bucket_items', 'bucket_todos', 'members'] loop
    execute format('drop trigger if exists push_on_update on public.%I', t);
    execute format('create trigger push_on_update after update on public.%I for each row execute function private.notify_push()', t);
  end loop;

  -- Something deleted
  foreach t in array array['snaps', 'memories', 'chapters', 'journal_entries', 'bucket_items'] loop
    execute format('drop trigger if exists push_on_delete on public.%I', t);
    execute format('create trigger push_on_delete after delete on public.%I for each row execute function private.notify_push()', t);
  end loop;
end $$;
