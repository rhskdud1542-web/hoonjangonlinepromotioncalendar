create extension if not exists btree_gist;

create table if not exists public.promotion_events (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  product text not null,
  platform text not null,
  price integer not null check (price >= 0),
  discount numeric not null check (discount between 0 and 100),
  name text not null,
  status text not null default '확정' check (status in ('확정', '제안중', '취소')),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

alter table public.promotion_events
  add column if not exists status text not null default '확정';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'promotion_events_status_check') then
    alter table public.promotion_events add constraint promotion_events_status_check
      check (status in ('확정', '제안중', '취소'));
  end if;
end $$;

alter table public.promotion_events drop constraint if exists promotion_events_no_overlap;
alter table public.promotion_events add constraint promotion_events_no_overlap
  exclude using gist (product with =, platform with =, daterange(start_date, end_date, '[]') with &&, id with <>)
  where (status <> '취소');

alter table public.promotion_events enable row level security;
drop policy if exists "promotion_events_read" on public.promotion_events;
drop policy if exists "promotion_events_insert" on public.promotion_events;
drop policy if exists "promotion_events_update" on public.promotion_events;
drop policy if exists "promotion_events_delete" on public.promotion_events;
create policy "promotion_events_read" on public.promotion_events for select to anon, authenticated using (true);
create policy "promotion_events_insert" on public.promotion_events for insert to anon, authenticated with check (true);
create policy "promotion_events_update" on public.promotion_events for update to anon, authenticated using (true) with check (true);
create policy "promotion_events_delete" on public.promotion_events for delete to anon, authenticated using (true);
grant select, insert, update, delete on public.promotion_events to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'promotion_events'
  ) then
    alter publication supabase_realtime add table public.promotion_events;
  end if;
end $$;
