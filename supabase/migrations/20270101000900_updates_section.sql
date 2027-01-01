-- Updates Section PR A: ICSI Updates / Blog (SEO + AI-SEO)
--
-- Security & schema:
--   1. public.updates stores verified ICSI / CS student announcements.
--      source_url is MANDATORY (http/https only) — never publish unverified rumours.
--   2. body_html is sanitized server-side before saving (same cs-study-note styling).
--   3. RLS: anon/authenticated can read status = 'published' ONLY; admins have full access.
--   4. public.update_slug_redirects preserves permanent 308 redirects when a published
--      update's slug is changed.
--
-- Idempotent: safe to re-run.

create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) between 5 and 180),
  summary text not null default '' check (char_length(summary) <= 360),
  quick_answer text not null default '' check (char_length(quick_answer) <= 600),
  body_html text not null check (char_length(trim(body_html)) > 0),
  category text not null check (
    category in (
      'ICSI Announcements',
      'Exam Dates',
      'Registration & Forms',
      'Results',
      'Syllabus & Amendments',
      'Student Guides'
    )
  ),
  course_tag text not null default 'all' check (
    course_tag in ('cseet', 'executive', 'professional', 'all')
  ),
  source_name text not null default 'ICSI' check (char_length(trim(source_name)) between 2 and 120),
  source_url text not null check (source_url ~ '^https?://'),
  published_at timestamptz,
  author_name text not null default 'CS Path Editorial',
  seo_title text not null default '' check (char_length(seo_title) <= 75),
  seo_description text not null default '' check (char_length(seo_description) <= 180),
  faq jsonb not null default '[]'::jsonb check (jsonb_typeof(faq) = 'array'),
  key_dates jsonb not null default '[]'::jsonb check (jsonb_typeof(key_dates) = 'array'),
  internal_links jsonb not null default '[]'::jsonb check (jsonb_typeof(internal_links) = 'array'),
  status text not null default 'draft' check (status in ('draft', 'published')),
  featured_image_url text check (featured_image_url is null or featured_image_url ~ '^https?://'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists updates_status_pub_idx
  on public.updates (status, published_at desc, updated_at desc);

create index if not exists updates_category_pub_idx
  on public.updates (category, published_at desc)
  where status = 'published';

create index if not exists updates_course_pub_idx
  on public.updates (course_tag, published_at desc)
  where status = 'published';

drop trigger if exists set_updates_updated_at on public.updates;
create trigger set_updates_updated_at
  before update on public.updates
  for each row execute function private.set_updated_at();

alter table public.updates enable row level security;
revoke all on public.updates from public, anon, authenticated;
grant select on public.updates to anon;
grant select, insert, update, delete on public.updates to authenticated;
grant select, insert, update, delete on public.updates to service_role;

drop policy if exists updates_public_read on public.updates;
create policy updates_public_read on public.updates
  for select to anon, authenticated
  using (status = 'published' or (select private.is_admin()));

drop policy if exists updates_admin_write on public.updates;
create policy updates_admin_write on public.updates
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Slug redirects for published updates (308 permanent redirects when slug changes)
create table if not exists public.update_slug_redirects (
  old_slug text primary key,
  update_id uuid not null references public.updates(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists update_slug_redirects_update_id_idx
  on public.update_slug_redirects (update_id);

alter table public.update_slug_redirects enable row level security;
revoke all on public.update_slug_redirects from public, anon, authenticated;
grant select on public.update_slug_redirects to anon;
grant select, insert, update, delete on public.update_slug_redirects to authenticated;
grant select, insert, update, delete on public.update_slug_redirects to service_role;

drop policy if exists update_slug_redirects_public_read on public.update_slug_redirects;
create policy update_slug_redirects_public_read on public.update_slug_redirects
  for select to anon, authenticated
  using (true);

drop policy if exists update_slug_redirects_admin_write on public.update_slug_redirects;
create policy update_slug_redirects_admin_write on public.update_slug_redirects
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
