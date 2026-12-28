-- Planet Rally: accounts and cloud saves.
-- In Supabase, open SQL Editor, paste this whole file and press Run. It is safe to run again.

create table if not exists public.saves (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  rev        integer not null default 1,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  constraint saves_size check (octet_length(data::text) < 800000)
);

-- Every player can reach their own save and nobody else's.
alter table public.saves enable row level security;

drop policy if exists "read own save" on public.saves;
create policy "read own save" on public.saves
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "create own save" on public.saves;
create policy "create own save" on public.saves
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "update own save" on public.saves;
create policy "update own save" on public.saves
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.saves from anon, authenticated;
grant select, insert, update on public.saves to authenticated;

-- Lets a signed-in player delete their own account. The save goes with it.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = ''
as $$ delete from auth.users where id = (select auth.uid()) $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
