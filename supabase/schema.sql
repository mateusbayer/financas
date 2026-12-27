-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar de novo sem perder dados.
create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  key        text        not null check (length(key) <= 200),
  data       jsonb       not null default '{}'::jsonb check (pg_column_size(data) < 20000),
  deleted    boolean     not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, key)
);
create index if not exists records_sync on public.records (user_id, updated_at, key);

-- a hora é sempre a do servidor, nunca a do aparelho
create or replace function public.records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end $$;
drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
  for each row execute function public.records_touch();

-- cada pessoa só enxerga e altera os próprios registros
alter table public.records enable row level security;
revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;

drop policy if exists "ler os proprios" on public.records;
create policy "ler os proprios" on public.records for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "criar os proprios" on public.records;
create policy "criar os proprios" on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "alterar os proprios" on public.records;
create policy "alterar os proprios" on public.records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
