-- Per-user wrapped data-encryption key. The passphrase never leaves the browser;
-- the server only stores salt + AES-GCM wrap of the DEK.
create table if not exists public.vault_keys (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  salt text not null,
  wrapped_dek text not null,
  created_at timestamptz not null default now()
);

alter table public.vault_keys enable row level security;

revoke all on table public.vault_keys from anon;
grant select, insert, update on table public.vault_keys to authenticated;

create policy "vault_keys_select_own"
  on public.vault_keys
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "vault_keys_insert_own"
  on public.vault_keys
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "vault_keys_update_own"
  on public.vault_keys
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
