-- Phase 2 Schema for CS Path
-- Run on the dedicated CS Path Supabase project ONLY.

create extension if not exists pgcrypto;

-- Non-exposed schema for internal helper functions & triggers
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Updated-at trigger helper
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 1. courses
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  short_name text not null,
  stage_label text not null,
  summary text not null default '',
  sort_order integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. attempts (exam dates per course)
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  label text not null,
  exam_start_date date not null,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, label)
);
create index if not exists attempts_course_id_idx on public.attempts (course_id);
create index if not exists attempts_published_idx on public.attempts (course_id, published, exam_start_date);

-- 3. papers
create table if not exists public.papers (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  group_name text not null,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  code text not null default '',
  title text not null,
  is_elective boolean not null default false,
  sort_order integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, slug)
);
create index if not exists papers_course_id_idx on public.papers (course_id, sort_order);

-- 4. chapters
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.papers(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  effort_hours numeric(5,2) not null default 1 check (effort_hours > 0 and effort_hours <= 200),
  weightage integer not null default 0 check (weightage >= 0 and weightage <= 100),
  sort_order integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (paper_id, slug)
);
create index if not exists chapters_paper_id_idx on public.chapters (paper_id, sort_order);

-- 5. lectures (YouTube embeds)
create table if not exists public.lectures (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  faculty text not null default '',
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  sort_order integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lectures_chapter_id_idx on public.lectures (chapter_id, sort_order);

-- 6. notes (external note links)
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null,
  source_url text not null check (source_url ~ '^https?://'),
  author text not null default '',
  sort_order integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_chapter_id_idx on public.notes (chapter_id, sort_order);

-- 7. profiles (roles default to 'student'; admins promoted via SQL only)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student', 'admin')),
  course_id uuid references public.courses(id) on delete set null,
  attempt_id uuid references public.attempts(id) on delete set null,
  daily_hours numeric(4,2) check (daily_hours is null or (daily_hours > 0 and daily_hours <= 16)),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_course_id_idx on public.profiles (course_id);
create index if not exists profiles_attempt_id_idx on public.profiles (attempt_id);

-- 8. student_papers (join table for onboarding selected papers)
create table if not exists public.student_papers (
  user_id uuid not null references public.profiles(id) on delete cascade,
  paper_id uuid not null references public.papers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, paper_id)
);
create index if not exists student_papers_paper_id_idx on public.student_papers (paper_id);

-- Updated-at triggers
drop trigger if exists set_courses_updated_at on public.courses;
create trigger set_courses_updated_at before update on public.courses for each row execute function private.set_updated_at();

drop trigger if exists set_attempts_updated_at on public.attempts;
create trigger set_attempts_updated_at before update on public.attempts for each row execute function private.set_updated_at();

drop trigger if exists set_papers_updated_at on public.papers;
create trigger set_papers_updated_at before update on public.papers for each row execute function private.set_updated_at();

drop trigger if exists set_chapters_updated_at on public.chapters;
create trigger set_chapters_updated_at before update on public.chapters for each row execute function private.set_updated_at();

drop trigger if exists set_lectures_updated_at on public.lectures;
create trigger set_lectures_updated_at before update on public.lectures for each row execute function private.set_updated_at();

drop trigger if exists set_notes_updated_at on public.notes;
create trigger set_notes_updated_at before update on public.notes for each row execute function private.set_updated_at();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles for each row execute function private.set_updated_at();

-- Helper: check if calling user is an admin (private schema, never public RPC)
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;
revoke execute on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated, service_role;

-- Trigger: auto-create student profile on signup (never trusts user_metadata for role)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Defense in depth: block ANY role change coming from client API roles
create or replace function private.prevent_role_change_from_api()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and current_user in ('authenticated', 'anon') then
    raise exception 'Role changes are restricted to direct SQL administration.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists prevent_profile_role_change on public.profiles;
create trigger prevent_profile_role_change
  before update on public.profiles
  for each row execute function private.prevent_role_change_from_api();
