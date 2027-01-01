-- PR 7: Content Management API (Scoped Hashed API Keys & Idempotency)
--
-- Security design:
--   1. public.api_keys stores ONLY key_hash (SHA-256 hex) and a short display key_prefix.
--      The raw key (csp_live_...) is shown ONCE at creation and never stored anywhere.
--   2. Admins only can view/create/revoke API keys via RLS (private.is_admin()).
--   3. public.api_idempotency_keys stores deterministic POST responses per (api_key_id, key)
--      plus request_hash (SHA-256 of body) so conflicting payloads return HTTP 409.
--      Accessible to service_role only (no anon/student/admin direct access).
--   4. Service-role key stays strictly server-side inside Vercel env var SUPABASE_SECRET_KEY.
--
-- Idempotent: safe to re-run.

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{}',
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists api_keys_active_hash_idx
  on public.api_keys (key_hash)
  where revoked_at is null;

alter table public.api_keys enable row level security;
revoke all on public.api_keys from public, anon, authenticated;
grant select, insert, update, delete on public.api_keys to authenticated;
grant select, insert, update, delete on public.api_keys to service_role;

drop policy if exists api_keys_admin_all on public.api_keys;
create policy api_keys_admin_all on public.api_keys
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create table if not exists public.api_idempotency_keys (
  api_key_id uuid not null references public.api_keys(id) on delete cascade,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  method text not null,
  path text not null,
  request_hash text not null,
  status_code integer not null,
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  primary key (api_key_id, idempotency_key)
);

create index if not exists api_idempotency_created_idx
  on public.api_idempotency_keys (created_at);

alter table public.api_idempotency_keys enable row level security;
revoke all on public.api_idempotency_keys from public, anon, authenticated;
grant select, insert, update, delete on public.api_idempotency_keys to service_role;
