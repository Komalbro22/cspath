-- Phase 9 (PR 2): Personal Chapter Progress Tracking & Spaced Revision Schedule
--
-- Statuses:
--   not_started    -> not begun yet
--   learning       -> currently studying (no revision due yet)
--   done           -> first reading finished  -> next revision +1 day  (IST)
--   revised_once   -> revision 1 finished     -> next revision +7 days (IST)
--   revised_twice  -> revision 2 finished     -> next revision +21 days (IST)
--   revised_thrice -> revision 3 finished     -> next revision +30 days (IST)
--
-- Strict RLS: authenticated users can read and write ONLY their own rows.
-- Suspended (blocked) users cannot insert/update progress rows.
-- Idempotent: safe to re-run.

create table if not exists public.chapter_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  status text not null default 'not_started' check (
    status in (
      'not_started',
      'learning',
      'done',
      'revised_once',
      'revised_twice',
      'revised_thrice'
    )
  ),
  first_completed_at timestamptz,
  last_revised_at timestamptz,
  next_revision_due_at date,
  revision_count integer not null default 0 check (revision_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, chapter_id)
);

create index if not exists chapter_progress_user_due_idx
  on public.chapter_progress (user_id, next_revision_due_at)
  where next_revision_due_at is not null;

create index if not exists chapter_progress_user_status_idx
  on public.chapter_progress (user_id, status);

drop trigger if exists set_chapter_progress_updated_at on public.chapter_progress;
create trigger set_chapter_progress_updated_at
  before update on public.chapter_progress
  for each row execute function private.set_updated_at();

alter table public.chapter_progress enable row level security;
revoke all on public.chapter_progress from public, anon, authenticated;
grant select, insert, update, delete on public.chapter_progress to authenticated;
grant select, insert, update, delete on public.chapter_progress to service_role;

drop policy if exists chapter_progress_select_own on public.chapter_progress;
create policy chapter_progress_select_own on public.chapter_progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists chapter_progress_insert_own on public.chapter_progress;
create policy chapter_progress_insert_own on public.chapter_progress
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select private.is_not_blocked())
    and exists (
      select 1
      from public.chapters ch
      join public.papers p on p.id = ch.paper_id
      join public.courses c on c.id = p.course_id
      where ch.id = chapter_progress.chapter_id
        and ch.published = true
        and p.published = true
        and c.published = true
    )
  );

drop policy if exists chapter_progress_update_own on public.chapter_progress;
create policy chapter_progress_update_own on public.chapter_progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (select private.is_not_blocked())
  );

drop policy if exists chapter_progress_delete_own on public.chapter_progress;
create policy chapter_progress_delete_own on public.chapter_progress
  for delete to authenticated
  using ((select auth.uid()) = user_id);
