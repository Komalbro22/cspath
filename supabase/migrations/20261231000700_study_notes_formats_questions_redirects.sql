-- Phase 8 Combined Migration:
--   1. public.study_notes (1 sanitized HTML study note per chapter)
--   2. public.chapter_questions (Q&A with answer HTML, source, attempt)
--   3. public.chapter_formats (renamed from Drafts — drafting templates/formats)
--   4. public.chapter_slug_redirects (308 permanent redirects on published slug change)
--   5. public.admin_update_chapter_slug() RPC (atomic slug edit + redirect recording)
--   6. Extend public.swap_item_order() to reorder chapter_questions & chapter_formats
--
-- Run AFTER 20261231000600_admin_pdf_upload.sql.
-- Previously applied migrations are NOT edited.

-- ============================================================
-- 1. STUDY NOTES (1 per chapter; stores server-sanitized HTML only)
-- ============================================================
create table if not exists public.study_notes (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null unique references public.chapters(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 160),
  summary text not null default '',
  sanitized_html text not null default '',
  published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_notes_published_idx on public.study_notes (published, updated_at desc);

drop trigger if exists set_study_notes_updated_at on public.study_notes;
create trigger set_study_notes_updated_at
  before update on public.study_notes
  for each row execute function private.set_updated_at();

alter table public.study_notes enable row level security;
revoke all on public.study_notes from public, anon, authenticated;
grant select on public.study_notes to anon, authenticated;
grant insert, update, delete on public.study_notes to authenticated;
grant select, insert, update, delete on public.study_notes to service_role;

drop policy if exists study_notes_public_read on public.study_notes;
create policy study_notes_public_read on public.study_notes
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
        where ch.id = study_notes.chapter_id
          and ch.published = true
          and p.published = true
          and c.published = true
      )
    )
  );

drop policy if exists study_notes_admin_insert on public.study_notes;
create policy study_notes_admin_insert on public.study_notes
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists study_notes_admin_update on public.study_notes;
create policy study_notes_admin_update on public.study_notes
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists study_notes_admin_delete on public.study_notes;
create policy study_notes_admin_delete on public.study_notes
  for delete to authenticated
  using ((select private.is_admin()));

-- ============================================================
-- 2. CHAPTER QUESTIONS (Q&A, revealable answer, source, attempt)
-- ============================================================
create table if not exists public.chapter_questions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  question_html text not null,
  answer_html text not null,
  source text not null default '',
  attempt text not null default '',
  sort_order integer not null default 0,
  published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chapter_questions_chapter_idx on public.chapter_questions (chapter_id, sort_order, created_at);
create index if not exists chapter_questions_published_idx on public.chapter_questions (published, updated_at desc);

drop trigger if exists set_chapter_questions_updated_at on public.chapter_questions;
create trigger set_chapter_questions_updated_at
  before update on public.chapter_questions
  for each row execute function private.set_updated_at();

alter table public.chapter_questions enable row level security;
revoke all on public.chapter_questions from public, anon, authenticated;
grant select on public.chapter_questions to anon, authenticated;
grant insert, update, delete on public.chapter_questions to authenticated;
grant select, insert, update, delete on public.chapter_questions to service_role;

drop policy if exists chapter_questions_public_read on public.chapter_questions;
create policy chapter_questions_public_read on public.chapter_questions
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
        where ch.id = chapter_questions.chapter_id
          and ch.published = true
          and p.published = true
          and c.published = true
      )
    )
  );

drop policy if exists chapter_questions_admin_insert on public.chapter_questions;
create policy chapter_questions_admin_insert on public.chapter_questions
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists chapter_questions_admin_update on public.chapter_questions;
create policy chapter_questions_admin_update on public.chapter_questions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists chapter_questions_admin_delete on public.chapter_questions;
create policy chapter_questions_admin_delete on public.chapter_questions
  for delete to authenticated
  using ((select private.is_admin()));

-- ============================================================
-- 3. CHAPTER FORMATS (drafting formats/templates at /formats)
-- ============================================================
create table if not exists public.chapter_formats (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 160),
  summary text not null default '',
  sanitized_html text not null default '',
  sort_order integer not null default 0,
  published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chapter_formats_chapter_idx on public.chapter_formats (chapter_id, sort_order, created_at);
create index if not exists chapter_formats_published_idx on public.chapter_formats (published, updated_at desc);

drop trigger if exists set_chapter_formats_updated_at on public.chapter_formats;
create trigger set_chapter_formats_updated_at
  before update on public.chapter_formats
  for each row execute function private.set_updated_at();

alter table public.chapter_formats enable row level security;
revoke all on public.chapter_formats from public, anon, authenticated;
grant select on public.chapter_formats to anon, authenticated;
grant insert, update, delete on public.chapter_formats to authenticated;
grant select, insert, update, delete on public.chapter_formats to service_role;

drop policy if exists chapter_formats_public_read on public.chapter_formats;
create policy chapter_formats_public_read on public.chapter_formats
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
        where ch.id = chapter_formats.chapter_id
          and ch.published = true
          and p.published = true
          and c.published = true
      )
    )
  );

drop policy if exists chapter_formats_admin_insert on public.chapter_formats;
create policy chapter_formats_admin_insert on public.chapter_formats
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists chapter_formats_admin_update on public.chapter_formats;
create policy chapter_formats_admin_update on public.chapter_formats
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists chapter_formats_admin_delete on public.chapter_formats;
create policy chapter_formats_admin_delete on public.chapter_formats
  for delete to authenticated
  using ((select private.is_admin()));

-- ============================================================
-- 4. CHAPTER SLUG REDIRECTS (308 permanent redirect history)
-- ============================================================
create table if not exists public.chapter_slug_redirects (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.papers(id) on delete cascade,
  old_slug text not null check (old_slug ~ '^[a-z0-9-]+$'),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (paper_id, old_slug)
);

create index if not exists chapter_slug_redirects_chapter_idx on public.chapter_slug_redirects (chapter_id);

alter table public.chapter_slug_redirects enable row level security;
revoke all on public.chapter_slug_redirects from public, anon, authenticated;
grant select on public.chapter_slug_redirects to anon, authenticated;
grant select, insert, update, delete on public.chapter_slug_redirects to service_role;

drop policy if exists chapter_slug_redirects_public_read on public.chapter_slug_redirects;
create policy chapter_slug_redirects_public_read on public.chapter_slug_redirects
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.chapters ch
      join public.papers p on p.id = ch.paper_id
      join public.courses c on c.id = p.course_id
      where ch.id = chapter_slug_redirects.chapter_id
        and ch.published = true
        and p.published = true
        and c.published = true
    )
  );

-- ============================================================
-- 5. EXTEND AUDIT DELETE TRIGGER + ATOMIC SLUG UPDATE RPC
-- ============================================================
create or replace function private.audit_content_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
  v_target_type text;
  v_summary text;
begin
  if v_admin_id is null then
    return old;
  end if;

  case tg_table_name
    when 'courses' then
      v_target_type := 'course';
      v_summary := format('Deleted course "%s"', old.name);
    when 'papers' then
      v_target_type := 'paper';
      v_summary := format('Deleted paper %s: %s', coalesce(old.code, ''), old.title);
    when 'chapters' then
      v_target_type := 'chapter';
      v_summary := format('Deleted chapter "%s"', old.title);
    when 'attempts' then
      v_target_type := 'attempt';
      v_summary := format('Deleted exam attempt "%s" (%s)', old.label, old.exam_start_date);
    when 'lectures' then
      v_target_type := 'lecture';
      v_summary := format('Deleted lecture "%s"', old.title);
    when 'notes' then
      v_target_type := 'note';
      v_summary := format('Deleted note link "%s"', old.title);
    when 'study_notes' then
      v_target_type := 'study_note';
      v_summary := format('Deleted study note "%s"', old.title);
    when 'chapter_questions' then
      v_target_type := 'question';
      v_summary := format('Deleted chapter question (%s)', old.id::text);
    when 'chapter_formats' then
      v_target_type := 'format';
      v_summary := format('Deleted format "%s"', old.title);
    else
      v_target_type := tg_table_name;
      v_summary := format('Deleted %s', tg_table_name);
  end case;

  perform private.write_admin_log(
    'delete_' || v_target_type,
    v_target_type,
    old.id::text,
    v_summary,
    jsonb_build_object('table', tg_table_name)
  );

  return old;
end;
$$;
revoke all on function private.audit_content_delete() from public, anon, authenticated;

drop trigger if exists audit_study_notes_delete on public.study_notes;
create trigger audit_study_notes_delete after delete on public.study_notes
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_chapter_questions_delete on public.chapter_questions;
create trigger audit_chapter_questions_delete after delete on public.chapter_questions
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_chapter_formats_delete on public.chapter_formats;
create trigger audit_chapter_formats_delete after delete on public.chapter_formats
  for each row execute function private.audit_content_delete();

-- Atomic chapter update that saves a 308 redirect when a PUBLISHED chapter's slug changes
create or replace function public.admin_update_chapter_slug(
  p_chapter_id uuid,
  p_title text,
  p_new_slug text,
  p_effort_hours numeric,
  p_weightage integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ch record;
  v_title text := trim(coalesce(p_title, ''));
  v_slug text := lower(trim(coalesce(p_new_slug, '')));
  v_redirect_saved boolean := false;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if v_title = '' then
    raise exception 'Chapter title is required.' using errcode = '22023';
  end if;

  if v_slug !~ '^[a-z0-9-]+$' then
    raise exception 'Slug can only contain lowercase letters, numbers, and hyphens.' using errcode = '22023';
  end if;

  if p_effort_hours is null or p_effort_hours <= 0 or p_effort_hours > 200 then
    raise exception 'Effort hours must be between 0.5 and 200.' using errcode = '22023';
  end if;

  if p_weightage is null or p_weightage < 0 or p_weightage > 100 then
    raise exception 'Weightage must be between 0 and 100.' using errcode = '22023';
  end if;

  select * into v_ch from public.chapters where id = p_chapter_id;
  if v_ch.id is null then
    raise exception 'Chapter not found.' using errcode = '22023';
  end if;

  -- Check uniqueness within paper
  if v_slug <> v_ch.slug and exists (
    select 1 from public.chapters
    where paper_id = v_ch.paper_id and slug = v_slug and id <> p_chapter_id
  ) then
    raise exception 'Another chapter in this paper already uses the slug "%".', v_slug
      using errcode = '23505';
  end if;

  -- Remove any stale redirect entry matching the new slug in this paper
  delete from public.chapter_slug_redirects
  where paper_id = v_ch.paper_id and old_slug = v_slug;

  -- Save redirect if this chapter is published and its slug changed
  if v_ch.published and v_slug <> v_ch.slug then
    insert into public.chapter_slug_redirects (paper_id, old_slug, chapter_id)
    values (v_ch.paper_id, v_ch.slug, v_ch.id)
    on conflict (paper_id, old_slug) do update
      set chapter_id = excluded.chapter_id;
    v_redirect_saved := true;

    perform private.write_admin_log(
      'update_chapter_slug',
      'chapter',
      v_ch.id::text,
      format('Changed published chapter slug from "%s" to "%s" (308 redirect saved)', v_ch.slug, v_slug),
      jsonb_build_object('old_slug', v_ch.slug, 'new_slug', v_slug, 'paper_id', v_ch.paper_id)
    );
  end if;

  update public.chapters
  set
    title = v_title,
    slug = v_slug,
    effort_hours = p_effort_hours,
    weightage = p_weightage,
    updated_at = now()
  where id = p_chapter_id;

  return jsonb_build_object(
    'slug', v_slug,
    'redirect_saved', v_redirect_saved,
    'old_slug', v_ch.slug
  );
end;
$$;
revoke execute on function public.admin_update_chapter_slug(uuid, text, text, numeric, integer) from public, anon;
grant execute on function public.admin_update_chapter_slug(uuid, text, text, numeric, integer) to authenticated;

-- Extend atomic reorder RPC to cover chapter_questions and chapter_formats
create or replace function public.swap_item_order(
  p_table text,
  p_id_a uuid,
  p_id_b uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_a integer;
  v_order_b integer;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_table not in ('courses', 'papers', 'chapters', 'lectures', 'notes', 'chapter_questions', 'chapter_formats') then
    raise exception 'Invalid table for reorder.' using errcode = '22023';
  end if;

  execute format('select sort_order from public.%I where id = $1', p_table)
    into v_order_a using p_id_a;
  execute format('select sort_order from public.%I where id = $1', p_table)
    into v_order_b using p_id_b;

  if v_order_a is null or v_order_b is null then
    raise exception 'Item not found.' using errcode = '22023';
  end if;

  if v_order_a = v_order_b then
    execute format('update public.%I set sort_order = $1 where id = $2', p_table)
      using v_order_b + 1, p_id_a;
  else
    execute format('update public.%I set sort_order = $1 where id = $2', p_table)
      using v_order_b, p_id_a;
    execute format('update public.%I set sort_order = $1 where id = $2', p_table)
      using v_order_a, p_id_b;
  end if;
end;
$$;
revoke execute on function public.swap_item_order(text, uuid, uuid) from public, anon;
grant execute on function public.swap_item_order(text, uuid, uuid) to authenticated;
