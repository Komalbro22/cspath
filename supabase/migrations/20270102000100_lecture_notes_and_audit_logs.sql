-- Lecture Update Notes (freshness + amendment/coverage flags) + Append-only Audit Trail
--
-- Part 1: public.lectures gains:
--   - freshness_status: 'latest' | 'mostly_latest' | 'outdated_points' | 'unknown' (default 'unknown')
--   - attempt_label: text nullable (e.g. 'Dec 2026', 'June 2027')
--   - coverage_note: one-line summary comparing multiple videos in a chapter
--   - update_notes: jsonb array of { type, title, detail, effective_from?, source_name?, source_url? }
--
-- Part 2: public.audit_logs (append-only, separate from legacy admin_logs):
--   - Tracks every admin, moderator, API key (Muse AI), and system action with
--     actor snapshots, resource title snapshots (readable after delete), old->new JSON diff,
--     IP address, and user agent.
--   - RLS: SELECT for admins only; INSERT via service_role only. No UPDATE/DELETE from app.
--
-- Safe & idempotent: re-runnable without losing existing data.

-- ============================================================================
-- PART 1: Lecture freshness & update notes
-- ============================================================================

alter table public.lectures
  add column if not exists freshness_status text not null default 'unknown',
  add column if not exists attempt_label text,
  add column if not exists coverage_note text not null default '',
  add column if not exists update_notes jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'lectures_freshness_status_check'
      and conrelid = 'public.lectures'::regclass
  ) then
    alter table public.lectures
      add constraint lectures_freshness_status_check
      check (freshness_status in ('latest', 'mostly_latest', 'outdated_points', 'unknown'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'lectures_update_notes_array_check'
      and conrelid = 'public.lectures'::regclass
  ) then
    alter table public.lectures
      add constraint lectures_update_notes_array_check
      check (jsonb_typeof(update_notes) = 'array');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'lectures_update_notes_max_check'
      and conrelid = 'public.lectures'::regclass
  ) then
    alter table public.lectures
      add constraint lectures_update_notes_max_check
      check (jsonb_array_length(update_notes) <= 20);
  end if;
end $$;

create index if not exists lectures_freshness_status_idx
  on public.lectures (freshness_status);

-- ============================================================================
-- PART 2: Append-only public.audit_logs
-- ============================================================================

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_type text not null check (
    actor_type in ('admin', 'moderator', 'contributor', 'student', 'api_key', 'system')
  ),
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  actor_name text,
  api_key_id uuid,
  api_key_name text,
  action text not null check (
    action in (
      'create',
      'update',
      'delete',
      'publish',
      'unpublish',
      'approve',
      'reject',
      'role_change',
      'login',
      'other'
    )
  ),
  resource_type text not null check (
    resource_type in (
      'chapter',
      'lecture',
      'note',
      'study_note',
      'question',
      'quiz_question',
      'format',
      'update',
      'submission',
      'report',
      'user',
      'course',
      'paper',
      'attempt',
      'elective_slot',
      'api_key',
      'contributor_points'
    )
  ),
  resource_id text,
  resource_title text,
  changes jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text
);

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

create index if not exists audit_logs_actor_email_idx
  on public.audit_logs (actor_email)
  where actor_email is not null;

create index if not exists audit_logs_actor_type_idx
  on public.audit_logs (actor_type);

create index if not exists audit_logs_resource_idx
  on public.audit_logs (resource_type, resource_id);

create index if not exists audit_logs_action_idx
  on public.audit_logs (action);

create index if not exists audit_logs_api_key_name_idx
  on public.audit_logs (api_key_name)
  where api_key_name is not null;

-- Strict append-only RLS:
--   - Admin users can SELECT only (never INSERT/UPDATE/DELETE directly from client).
--   - Server-side code uses service_role to INSERT.
--   - Nobody can UPDATE or DELETE audit rows via the app.
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;
grant select, insert on public.audit_logs to service_role;

drop policy if exists audit_logs_admin_select on public.audit_logs;
create policy audit_logs_admin_select on public.audit_logs
  for select to authenticated
  using ((select private.is_admin()));
