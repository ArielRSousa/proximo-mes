-- One row per person: their whole plan (months, cards and card purchases) as JSON.
create table public.ledgers (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.ledgers enable row level security;

revoke all on table public.ledgers from anon;
grant select, insert, update on table public.ledgers to authenticated;

create policy "ledgers: read own" on public.ledgers
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ledgers: create own" on public.ledgers
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ledgers: update own" on public.ledgers
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
