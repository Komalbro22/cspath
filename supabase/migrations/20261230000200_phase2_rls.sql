-- Phase 2 Grants and Row-Level Security Policies for CS Path

-- Enable RLS on every exposed table
alter table public.courses enable row level security;
alter table public.attempts enable row level security;
alter table public.papers enable row level security;
alter table public.chapters enable row level security;
alter table public.lectures enable row level security;
alter table public.notes enable row level security;
alter table public.profiles enable row level security;
alter table public.student_papers enable row level security;

-- Least-privilege table & column grants
revoke all on public.courses, public.attempts, public.papers, public.chapters,
  public.lectures, public.notes, public.profiles, public.student_papers
  from public, anon, authenticated;

-- Explicit grants for service_role (administrative / server scripts only)
grant select, insert, update, delete on public.courses, public.attempts,
  public.papers, public.chapters, public.lectures, public.notes,
  public.profiles, public.student_papers to service_role;

-- Public content reads (filtered by RLS)
grant select on public.courses, public.attempts, public.papers,
  public.chapters, public.lectures, public.notes to anon, authenticated;

-- Content writes for authenticated (RLS restricts to admins only)
grant insert, update, delete on public.courses, public.attempts, public.papers,
  public.chapters, public.lectures, public.notes to authenticated;

-- profiles: authenticated users can read own row and update ONLY non-role columns
grant select on public.profiles to authenticated;
grant update (full_name, course_id, attempt_id, daily_hours, onboarding_completed, updated_at)
  on public.profiles to authenticated;

-- student_papers: authenticated users can manage only their own selections
grant select, insert, delete on public.student_papers to authenticated;

-- Drop policies first so the script can be re-run safely
drop policy if exists courses_public_read on public.courses;
drop policy if exists courses_admin_insert on public.courses;
drop policy if exists courses_admin_update on public.courses;
drop policy if exists courses_admin_delete on public.courses;

drop policy if exists attempts_public_read on public.attempts;
drop policy if exists attempts_admin_insert on public.attempts;
drop policy if exists attempts_admin_update on public.attempts;
drop policy if exists attempts_admin_delete on public.attempts;

drop policy if exists papers_public_read on public.papers;
drop policy if exists papers_admin_insert on public.papers;
drop policy if exists papers_admin_update on public.papers;
drop policy if exists papers_admin_delete on public.papers;

drop policy if exists chapters_public_read on public.chapters;
drop policy if exists chapters_admin_insert on public.chapters;
drop policy if exists chapters_admin_update on public.chapters;
drop policy if exists chapters_admin_delete on public.chapters;

drop policy if exists lectures_public_read on public.lectures;
drop policy if exists lectures_admin_insert on public.lectures;
drop policy if exists lectures_admin_update on public.lectures;
drop policy if exists lectures_admin_delete on public.lectures;

drop policy if exists notes_public_read on public.notes;
drop policy if exists notes_admin_insert on public.notes;
drop policy if exists notes_admin_update on public.notes;
drop policy if exists notes_admin_delete on public.notes;

drop policy if exists profiles_select_own_or_admin on public.profiles;
drop policy if exists profiles_update_own on public.profiles;

drop policy if exists student_papers_select_own on public.student_papers;
drop policy if exists student_papers_insert_own on public.student_papers;
drop policy if exists student_papers_delete_own on public.student_papers;

-- =========================
-- COURSES
-- =========================
create policy courses_public_read on public.courses
  for select to anon, authenticated
  using (published = true or (select private.is_admin()));

create policy courses_admin_insert on public.courses
  for insert to authenticated
  with check ((select private.is_admin()));

create policy courses_admin_update on public.courses
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy courses_admin_delete on public.courses
  for delete to authenticated
  using ((select private.is_admin()));

-- =========================
-- ATTEMPTS
-- =========================
create policy attempts_public_read on public.attempts
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and exists (
        select 1 from public.courses c
        where c.id = attempts.course_id and c.published = true
      )
    )
  );

create policy attempts_admin_insert on public.attempts
  for insert to authenticated
  with check ((select private.is_admin()));

create policy attempts_admin_update on public.attempts
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy attempts_admin_delete on public.attempts
  for delete to authenticated
  using ((select private.is_admin()));

-- =========================
-- PAPERS
-- =========================
create policy papers_public_read on public.papers
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and exists (
        select 1 from public.courses c
        where c.id = papers.course_id and c.published = true
      )
    )
  );

create policy papers_admin_insert on public.papers
  for insert to authenticated
  with check ((select private.is_admin()));

create policy papers_admin_update on public.papers
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy papers_admin_delete on public.papers
  for delete to authenticated
  using ((select private.is_admin()));

-- =========================
-- CHAPTERS
-- =========================
create policy chapters_public_read on public.chapters
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and exists (
        select 1
        from public.papers p
        join public.courses c on c.id = p.course_id
        where p.id = chapters.paper_id
          and p.published = true
          and c.published = true
      )
    )
  );

create policy chapters_admin_insert on public.chapters
  for insert to authenticated
  with check ((select private.is_admin()));

create policy chapters_admin_update on public.chapters
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy chapters_admin_delete on public.chapters
  for delete to authenticated
  using ((select private.is_admin()));

-- =========================
-- LECTURES
-- =========================
create policy lectures_public_read on public.lectures
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and exists (
        select 1
        from public.chapters ch
        join public.papers p on p.id = ch.paper_id
        join public.courses c on c.id = p.course_id
        where ch.id = lectures.chapter_id
          and ch.published = true
          and p.published = true
          and c.published = true
      )
    )
  );

create policy lectures_admin_insert on public.lectures
  for insert to authenticated
  with check ((select private.is_admin()));

create policy lectures_admin_update on public.lectures
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy lectures_admin_delete on public.lectures
  for delete to authenticated
  using ((select private.is_admin()));

-- =========================
-- NOTES
-- =========================
create policy notes_public_read on public.notes
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and exists (
        select 1
        from public.chapters ch
        join public.papers p on p.id = ch.paper_id
        join public.courses c on c.id = p.course_id
        where ch.id = notes.chapter_id
          and ch.published = true
          and p.published = true
          and c.published = true
      )
    )
  );

create policy notes_admin_insert on public.notes
  for insert to authenticated
  with check ((select private.is_admin()));

create policy notes_admin_update on public.notes
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy notes_admin_delete on public.notes
  for delete to authenticated
  using ((select private.is_admin()));

-- =========================
-- PROFILES (students read/update ONLY their own row; role column locked)
-- =========================
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- =========================
-- STUDENT_PAPERS (students manage ONLY their own selected papers)
-- =========================
create policy student_papers_select_own on public.student_papers
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy student_papers_insert_own on public.student_papers
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.papers p
      join public.courses c on c.id = p.course_id
      where p.id = student_papers.paper_id
        and p.published = true
        and c.published = true
    )
  );

create policy student_papers_delete_own on public.student_papers
  for delete to authenticated
  using ((select auth.uid()) = user_id);
