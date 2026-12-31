-- Phase 4 (Part 2) Migration: Community Submissions, Private Storage Rules,
-- Upload Limits, Orphan File Cleanup, Copyright Reports (auto-hide + restore lock),
-- and Upgraded Admin Overview / User Detail / Analytics RPCs.
--
-- Run AFTER:
--   1. 20261230000100_phase2_schema.sql
--   2. 20261230000200_phase2_rls.sql
--   3. 20261230000300_check_profile_attempt.sql
--   4. 20261230000400_phase3_subjects_and_admin.sql
--   5. 20261231000100_course_readiness_guard.sql
--   6. 20261231000200_admin_part1_users_analytics_logs.sql
--
-- Previously applied migrations are NOT edited.

-- ============================================================
-- 1. ADD REPORT-HIDE & RESTORE-LOCK COLUMNS TO lectures & notes
-- ============================================================
alter table public.lectures
  add column if not exists hidden_by_report boolean not null default false,
  add column if not exists auto_hide_disabled boolean not null default false;

alter table public.notes
  add column if not exists hidden_by_report boolean not null default false,
  add column if not exists auto_hide_disabled boolean not null default false;

-- Public/student SELECT must exclude items hidden by an open copyright report.
drop policy if exists lectures_public_read on public.lectures;
create policy lectures_public_read on public.lectures
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and hidden_by_report = false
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

drop policy if exists notes_public_read on public.notes;
create policy notes_public_read on public.notes
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or (
      published = true
      and hidden_by_report = false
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

-- ============================================================
-- 2. SUBMISSIONS TABLE (PDFs stay in private bucket; never reuse path)
-- ============================================================
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  kind text not null check (kind in ('pdf', 'link')),
  title text not null check (length(trim(title)) between 3 and 140),
  source_url text,
  file_path text unique,
  original_filename text,
  file_size_bytes bigint check (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 10485760)),
  ownership_confirmed boolean not null default false,
  source_attribution text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  auto_hide_disabled boolean not null default false,
  rejection_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint submissions_kind_fields_check check (
    (kind = 'pdf' and file_path is not null and source_url is null and file_size_bytes is not null)
    or
    (kind = 'link' and source_url is not null and source_url ~ '^https?://' and file_path is null and file_size_bytes is null)
  ),
  constraint submissions_attribution_check check (
    ownership_confirmed = true or length(trim(source_attribution)) >= 3
  )
);

create index if not exists submissions_user_id_idx on public.submissions (user_id, created_at desc);
create index if not exists submissions_chapter_status_idx on public.submissions (chapter_id, status, created_at desc);
create index if not exists submissions_status_idx on public.submissions (status, created_at desc);

drop trigger if exists set_submissions_updated_at on public.submissions;
create trigger set_submissions_updated_at
  before update on public.submissions
  for each row execute function private.set_updated_at();

alter table public.submissions enable row level security;

-- Direct writes blocked: students MUST go through create_submission(), admins via admin_review_submission().
revoke all on public.submissions from public, anon, authenticated;
grant select on public.submissions to authenticated;
grant select, insert, update, delete on public.submissions to service_role;

drop policy if exists submissions_select_own_or_admin on public.submissions;
create policy submissions_select_own_or_admin on public.submissions
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- Defense-in-depth trigger: enforce max 5 pending submissions per student even on direct inserts.
create or replace function private.enforce_max_pending_submissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending bigint;
begin
  if new.status = 'pending' then
    select count(*) into v_pending
    from public.submissions
    where user_id = new.user_id and status = 'pending';

    if v_pending >= 5 then
      raise exception 'You already have 5 pending submissions. Wait for review before submitting more.'
        using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_max_pending_submissions() from public, anon, authenticated;

drop trigger if exists enforce_max_pending_submissions on public.submissions;
create trigger enforce_max_pending_submissions
  before insert on public.submissions
  for each row execute function private.enforce_max_pending_submissions();

-- ============================================================
-- 3. REPORTS TABLE (copyright auto-hides unless restored by admin)
-- ============================================================
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  item_type text not null check (item_type in ('note', 'lecture', 'submission')),
  item_id uuid not null,
  kind text not null check (kind in ('copyright', 'error', 'spam', 'other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved_kept', 'resolved_removed')),
  resolution_note text,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists reports_status_idx on public.reports (status, created_at desc);
create index if not exists reports_item_idx on public.reports (item_type, item_id, status);
create index if not exists reports_reporter_day_idx on public.reports (reporter_id, kind, created_at desc);

alter table public.reports enable row level security;

revoke all on public.reports from public, anon, authenticated;
grant select on public.reports to authenticated;
grant select, insert, update, delete on public.reports to service_role;

drop policy if exists reports_select_own_or_admin on public.reports;
create policy reports_select_own_or_admin on public.reports
  for select to authenticated
  using ((select auth.uid()) = reporter_id or (select private.is_admin()));

-- ============================================================
-- 4. PRIVATE STORAGE BUCKET + STRICT UPLOAD/DELETE/NO-OVERWRITE POLICIES
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submission-files', 'submission-files', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf'];

-- Helper: enforces upload limits in Storage INSERT RLS (Rule 3):
--   - caller is authenticated and NOT blocked
--   - < 5 pending submission rows
--   - < 5 unlinked (orphan) files in caller's folder
--   - < 10 total files uploaded by caller in the last 24 hours
create or replace function private.can_upload_submission_file()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and (select private.is_not_blocked())
    and (
      select count(*)
      from public.submissions s
      where s.user_id = (select auth.uid())
        and s.status = 'pending'
    ) < 5
    and (
      select count(*)
      from storage.objects o
      where o.bucket_id = 'submission-files'
        and (storage.foldername(o.name))[1] = (select auth.uid())::text
        and not exists (
          select 1 from public.submissions s where s.file_path = o.name
        )
    ) < 5
    and (
      select count(*)
      from storage.objects o
      where o.bucket_id = 'submission-files'
        and (storage.foldername(o.name))[1] = (select auth.uid())::text
        and o.created_at >= now() - interval '24 hours'
    ) < 10;
$$;
revoke execute on function private.can_upload_submission_file() from public, anon;
grant execute on function private.can_upload_submission_file() to authenticated, service_role;

drop policy if exists "submission_files_student_insert_own" on storage.objects;
drop policy if exists "submission_files_select_own_or_admin" on storage.objects;
drop policy if exists "submission_files_delete_own_unlinked_or_admin" on storage.objects;

-- INSERT: strictly own folder, UUID.pdf name (never reused), PDF only, upload limits enforced.
create policy "submission_files_student_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'submission-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~* ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$')
    and (select private.can_upload_submission_file())
  );

-- SELECT: strictly own folder OR admin (no student can open another student's pending PDF).
create policy "submission_files_select_own_or_admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'submission-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );

-- NO UPDATE POLICY on storage.objects for submission-files -> overwrite/upsert is BLOCKED!

-- DELETE: students can ONLY delete their own file if it is NOT linked to ANY submission row.
-- Admins can delete any file (e.g. cleanup of unused files).
create policy "submission_files_delete_own_unlinked_or_admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'submission-files'
    and (
      (select private.is_admin())
      or (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and not exists (
          select 1 from public.submissions s where s.file_path = storage.objects.name
        )
      )
    )
  );

-- ============================================================
-- 5. STUDENT / PUBLIC RPCs
-- ============================================================

-- 5a. Create submission (Rule 1 + Rule 2: verifies file exists in Storage, belongs to caller,
--     and reads size & MIME type from storage.objects — NEVER trusts client size/type!)
create or replace function public.create_submission(
  p_chapter_id uuid,
  p_kind text,
  p_title text,
  p_source_url text default null,
  p_file_path text default null,
  p_original_filename text default null,
  p_ownership_confirmed boolean default false,
  p_source_attribution text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_title text := trim(coalesce(p_title, ''));
  v_source text := trim(coalesce(p_source_attribution, ''));
  v_url text := nullif(trim(coalesce(p_source_url, '')), '');
  v_path text := nullif(trim(coalesce(p_file_path, '')), '');
  v_orig_name text := left(coalesce(nullif(trim(p_original_filename), ''), 'document.pdf'), 180);
  v_obj record;
  v_size bigint;
  v_mime text;
  v_new_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not (select private.is_not_blocked()) then
    raise exception 'Your account has been suspended. Please contact support.'
      using errcode = '42501';
  end if;

  if p_kind not in ('pdf', 'link') then
    raise exception 'Submission type must be pdf or link.' using errcode = '22023';
  end if;

  if length(v_title) < 3 or length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters.' using errcode = '22023';
  end if;

  if not coalesce(p_ownership_confirmed, false) and length(v_source) < 3 then
    raise exception 'Confirm this is your own work or provide the original source.'
      using errcode = '22023';
  end if;

  -- Chapter chain must exist and be published.
  if not exists (
    select 1
    from public.chapters ch
    join public.papers p on p.id = ch.paper_id
    join public.courses c on c.id = p.course_id
    where ch.id = p_chapter_id
      and ch.published = true
      and p.published = true
      and c.published = true
  ) then
    raise exception 'Selected chapter is not published.' using errcode = '22023';
  end if;

  if p_kind = 'link' then
    if v_url is null or v_url !~ '^https?://' then
      raise exception 'Please provide a valid http(s) URL.' using errcode = '22023';
    end if;
    v_path := null;
    v_size := null;
    v_orig_name := null;
  else
    -- Strict path shape: {auth.uid()}/{uuid}.pdf (prevents path traversal & reuse)
    if v_path is null or v_path !~* ('^' || v_user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$') then
      raise exception 'Invalid uploaded file path.' using errcode = '22023';
    end if;

    if exists (select 1 from public.submissions s where s.file_path = v_path) then
      raise exception 'This file path is already linked to a submission. Upload a new file.'
        using errcode = '23505';
    end if;

    -- Read file existence, ownership, size, and MIME type directly from storage.objects!
    select o.id, o.name, o.owner_id, o.owner, o.metadata
      into v_obj
    from storage.objects o
    where o.bucket_id = 'submission-files'
      and o.name = v_path;

    if v_obj.id is null then
      raise exception 'Uploaded file not found in private storage.' using errcode = '22023';
    end if;

    if coalesce(v_obj.owner_id, v_obj.owner::text, '') <> v_user_id::text then
      raise exception 'Uploaded file does not belong to your account.' using errcode = '42501';
    end if;

    v_size := nullif(v_obj.metadata ->> 'size', '')::bigint;
    v_mime := lower(coalesce(v_obj.metadata ->> 'mimetype', ''));

    if v_size is null or v_size <= 0 or v_size > 10485760 then
      raise exception 'Uploaded PDF must be between 1 byte and 10 MB.' using errcode = '22023';
    end if;

    if v_mime <> 'application/pdf' then
      raise exception 'Only valid PDF files (application/pdf) are allowed.' using errcode = '22023';
    end if;

    v_url := null;
  end if;

  insert into public.submissions (
    user_id,
    chapter_id,
    kind,
    title,
    source_url,
    file_path,
    original_filename,
    file_size_bytes,
    ownership_confirmed,
    source_attribution,
    status
  )
  values (
    v_user_id,
    p_chapter_id,
    p_kind,
    v_title,
    v_url,
    v_path,
    v_orig_name,
    v_size,
    coalesce(p_ownership_confirmed, false),
    v_source,
    'pending'
  )
  returning id into v_new_id;

  update public.profiles
  set last_active_at = now()
  where id = v_user_id;

  return v_new_id;
end;
$$;
revoke execute on function public.create_submission(uuid, text, text, text, text, text, boolean, text) from public, anon;
grant execute on function public.create_submission(uuid, text, text, text, text, text, boolean, text) to authenticated;

-- 5b. Create report (Rule 4: copyright requires details, max 3/user/day IST,
--     and NEVER auto-hides an item previously restored by an admin!)
create or replace function public.create_report(
  p_item_type text,
  p_item_id uuid,
  p_kind text,
  p_details text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_details text := left(trim(coalesce(p_details, '')), 1000);
  v_today_start timestamptz := ((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata');
  v_copyright_today bigint;
  v_new_id uuid;
  v_auto_hide_disabled boolean := false;
  v_exists boolean := false;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not (select private.is_not_blocked()) then
    raise exception 'Your account has been suspended. Please contact support.'
      using errcode = '42501';
  end if;

  if p_item_type not in ('note', 'lecture', 'submission') then
    raise exception 'Invalid item type.' using errcode = '22023';
  end if;

  if p_kind not in ('copyright', 'error', 'spam', 'other') then
    raise exception 'Invalid report category.' using errcode = '22023';
  end if;

  -- Copyright report rules: require details + max 3 per user per IST day.
  if p_kind = 'copyright' then
    if length(v_details) < 10 then
      raise exception 'Please provide details (at least 10 characters) for a copyright report.'
        using errcode = '22023';
    end if;

    select count(*) into v_copyright_today
    from public.reports r
    where r.reporter_id = v_user_id
      and r.kind = 'copyright'
      and r.created_at >= v_today_start;

    if v_copyright_today >= 3 then
      raise exception 'You can submit at most 3 copyright reports per day.'
        using errcode = '22023';
    end if;
  end if;

  -- Prevent duplicate open report by same user for same item
  if exists (
    select 1 from public.reports r
    where r.reporter_id = v_user_id
      and r.item_type = p_item_type
      and r.item_id = p_item_id
      and r.status = 'open'
  ) then
    raise exception 'You already have an open report for this item.' using errcode = '22023';
  end if;

  -- Confirm item exists and is publicly visible
  if p_item_type = 'note' then
    select true, n.auto_hide_disabled into v_exists, v_auto_hide_disabled
    from public.notes n
    where n.id = p_item_id and n.published = true;
  elsif p_item_type = 'lecture' then
    select true, l.auto_hide_disabled into v_exists, v_auto_hide_disabled
    from public.lectures l
    where l.id = p_item_id and l.published = true;
  else
    select true, s.auto_hide_disabled into v_exists, v_auto_hide_disabled
    from public.submissions s
    where s.id = p_item_id and s.status in ('approved', 'hidden');
  end if;

  if not coalesce(v_exists, false) then
    raise exception 'Item not found or no longer published.' using errcode = '22023';
  end if;

  insert into public.reports (reporter_id, item_type, item_id, kind, details, status)
  values (v_user_id, p_item_type, p_item_id, p_kind, v_details, 'open')
  returning id into v_new_id;

  -- Auto-hide ONLY on copyright reports when item has NOT been previously restored by an admin.
  if p_kind = 'copyright' and not coalesce(v_auto_hide_disabled, false) then
    if p_item_type = 'note' then
      update public.notes set hidden_by_report = true where id = p_item_id;
    elsif p_item_type = 'lecture' then
      update public.lectures set hidden_by_report = true where id = p_item_id;
    else
      update public.submissions set status = 'hidden' where id = p_item_id and status = 'approved';
    end if;
  end if;

  return v_new_id;
end;
$$;
revoke execute on function public.create_report(text, uuid, text, text) from public, anon;
grant execute on function public.create_report(text, uuid, text, text) to authenticated;

-- 5c. Public/student read for approved community submissions on a chapter page
--     (exposes contributor display name ONLY — NEVER email or user_id!)
create or replace function public.get_approved_chapter_submissions(p_chapter_id uuid)
returns table (
  id uuid,
  kind text,
  title text,
  source_url text,
  original_filename text,
  file_size_bytes bigint,
  contributor_name text,
  source_attribution text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.kind,
    s.title,
    s.source_url,
    s.original_filename,
    s.file_size_bytes,
    coalesce(nullif(trim(p.full_name), ''), 'CS Path student') as contributor_name,
    s.source_attribution,
    s.created_at
  from public.submissions s
  join public.chapters ch on ch.id = s.chapter_id
  join public.papers pa on pa.id = ch.paper_id
  join public.courses c on c.id = pa.course_id
  left join public.profiles p on p.id = s.user_id
  where s.chapter_id = p_chapter_id
    and s.status = 'approved'
    and ch.published = true
    and pa.published = true
    and c.published = true
  order by s.reviewed_at desc nulls last, s.created_at desc;
$$;
revoke execute on function public.get_approved_chapter_submissions(uuid) from public;
grant execute on function public.get_approved_chapter_submissions(uuid) to anon, authenticated;

-- ============================================================
-- 6. ADMIN QUEUE, REPORT RESOLUTION, CLEANUP & UPGRADED STATS RPCs
-- ============================================================

-- 6a. List submissions for admin queue (includes contributor email for admins ONLY)
create or replace function public.admin_list_submissions(
  p_status text default 'pending',
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status text := coalesce(nullif(trim(p_status), ''), 'pending');
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(50, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_size;
  v_total bigint;
  v_items jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if v_status not in ('all', 'pending', 'approved', 'rejected', 'hidden') then
    v_status := 'pending';
  end if;

  select count(*) into v_total
  from public.submissions s
  where v_status = 'all' or s.status = v_status;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
    into v_items
  from (
    select
      s.id,
      s.user_id,
      coalesce(nullif(trim(p.full_name), ''), u.email::text, 'Student') as contributor_name,
      u.email::text as contributor_email,
      s.chapter_id,
      ch.title as chapter_title,
      pa.code as paper_code,
      pa.title as paper_title,
      c.short_name as course_name,
      s.kind,
      s.title,
      s.source_url,
      s.file_path,
      s.original_filename,
      s.file_size_bytes,
      s.ownership_confirmed,
      s.source_attribution,
      s.status,
      s.auto_hide_disabled,
      s.rejection_reason,
      s.reviewed_at,
      s.created_at
    from public.submissions s
    join public.chapters ch on ch.id = s.chapter_id
    join public.papers pa on pa.id = ch.paper_id
    join public.courses c on c.id = pa.course_id
    left join public.profiles p on p.id = s.user_id
    left join auth.users u on u.id = s.user_id
    where v_status = 'all' or s.status = v_status
    order by s.created_at desc
    limit v_size offset v_offset
  ) t;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;
revoke execute on function public.admin_list_submissions(text, integer, integer) from public, anon;
grant execute on function public.admin_list_submissions(text, integer, integer) to authenticated;

-- 6b. Approve or reject submission (requires reason on reject, writes admin_logs)
create or replace function public.admin_review_submission(
  p_submission_id uuid,
  p_decision text,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
  v_reason text := left(trim(coalesce(p_reason, '')), 400);
  v_sub record;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject.' using errcode = '22023';
  end if;

  if p_decision = 'reject' and length(v_reason) < 3 then
    raise exception 'Please enter a rejection reason.' using errcode = '22023';
  end if;

  select id, title, status into v_sub
  from public.submissions
  where id = p_submission_id;

  if v_sub.id is null then
    raise exception 'Submission not found.' using errcode = '22023';
  end if;

  update public.submissions
  set
    status = case when p_decision = 'approve' then 'approved' else 'rejected' end,
    rejection_reason = case when p_decision = 'reject' then v_reason else null end,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    updated_at = now()
  where id = p_submission_id;

  perform private.write_admin_log(
    case when p_decision = 'approve' then 'approve_submission' else 'reject_submission' end,
    'submission',
    p_submission_id::text,
    format(
      '%s submission "%s"%s',
      case when p_decision = 'approve' then 'Approved' else 'Rejected' end,
      v_sub.title,
      case when p_decision = 'reject' then format(' (reason: %s)', v_reason) else '' end
    ),
    jsonb_build_object('decision', p_decision, 'reason', nullif(v_reason, ''))
  );
end;
$$;
revoke execute on function public.admin_review_submission(uuid, text, text) from public, anon;
grant execute on function public.admin_review_submission(uuid, text, text) to authenticated;

-- 6c. List reports for admin queue
create or replace function public.admin_list_reports(
  p_status text default 'open',
  p_kind text default 'all',
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status text := coalesce(nullif(trim(p_status), ''), 'open');
  v_kind text := coalesce(nullif(trim(p_kind), ''), 'all');
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(50, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_size;
  v_total bigint;
  v_items jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if v_status not in ('all', 'open', 'resolved_kept', 'resolved_removed') then
    v_status := 'open';
  end if;
  if v_kind not in ('all', 'copyright', 'error', 'spam', 'other') then
    v_kind := 'all';
  end if;

  select count(*) into v_total
  from public.reports r
  where (v_status = 'all' or r.status = v_status)
    and (v_kind = 'all' or r.kind = v_kind);

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
    into v_items
  from (
    select
      r.id,
      r.item_type,
      r.item_id,
      r.kind,
      r.details,
      r.status,
      r.resolution_note,
      r.resolved_at,
      r.created_at,
      coalesce(nullif(trim(p.full_name), ''), u.email::text, 'Deleted user') as reporter_label,
      u.email::text as reporter_email,
      case
        when r.item_type = 'note' then (select n.title from public.notes n where n.id = r.item_id)
        when r.item_type = 'lecture' then (select l.title from public.lectures l where l.id = r.item_id)
        else (select s.title from public.submissions s where s.id = r.item_id)
      end as item_title,
      case
        when r.item_type = 'note' then (select n.chapter_id from public.notes n where n.id = r.item_id)
        when r.item_type = 'lecture' then (select l.chapter_id from public.lectures l where l.id = r.item_id)
        else (select s.chapter_id from public.submissions s where s.id = r.item_id)
      end as chapter_id,
      case
        when r.item_type = 'note' then coalesce((select n.hidden_by_report from public.notes n where n.id = r.item_id), false)
        when r.item_type = 'lecture' then coalesce((select l.hidden_by_report from public.lectures l where l.id = r.item_id), false)
        else coalesce((select s.status = 'hidden' from public.submissions s where s.id = r.item_id), false)
      end as is_hidden,
      case
        when r.item_type = 'note' then coalesce((select n.auto_hide_disabled from public.notes n where n.id = r.item_id), false)
        when r.item_type = 'lecture' then coalesce((select l.auto_hide_disabled from public.lectures l where l.id = r.item_id), false)
        else coalesce((select s.auto_hide_disabled from public.submissions s where s.id = r.item_id), false)
      end as auto_hide_disabled
    from public.reports r
    left join public.profiles p on p.id = r.reporter_id
    left join auth.users u on u.id = r.reporter_id
    where (v_status = 'all' or r.status = v_status)
      and (v_kind = 'all' or r.kind = v_kind)
    order by r.created_at desc
    limit v_size offset v_offset
  ) t;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;
revoke execute on function public.admin_list_reports(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_reports(text, text, integer, integer) to authenticated;

-- 6d. Resolve report:
--     'keep' -> restores item (if no other open copyright report) AND sets auto_hide_disabled = true
--               so future student copyright reports do NOT auto-hide it again!
--     'remove' -> unpublishes note/lecture or marks submission rejected.
create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_resolution text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
  v_note text := left(trim(coalesce(p_note, '')), 400);
  v_rep record;
  v_other_open_copyright boolean := false;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_resolution not in ('keep', 'remove') then
    raise exception 'Resolution must be keep or remove.' using errcode = '22023';
  end if;

  select * into v_rep from public.reports where id = p_report_id;
  if v_rep.id is null then
    raise exception 'Report not found.' using errcode = '22023';
  end if;

  update public.reports
  set
    status = case when p_resolution = 'keep' then 'resolved_kept' else 'resolved_removed' end,
    resolution_note = nullif(v_note, ''),
    resolved_by = v_admin_id,
    resolved_at = now()
  where id = p_report_id;

  select exists (
    select 1 from public.reports r
    where r.item_type = v_rep.item_type
      and r.item_id = v_rep.item_id
      and r.kind = 'copyright'
      and r.status = 'open'
      and r.id <> p_report_id
  ) into v_other_open_copyright;

  if p_resolution = 'keep' then
    -- Restore visibility (unless another open copyright claim exists) and lock out future auto-hide!
    if v_rep.item_type = 'note' then
      update public.notes
      set
        auto_hide_disabled = true,
        hidden_by_report = case when v_other_open_copyright then true else false end
      where id = v_rep.item_id;
    elsif v_rep.item_type = 'lecture' then
      update public.lectures
      set
        auto_hide_disabled = true,
        hidden_by_report = case when v_other_open_copyright then true else false end
      where id = v_rep.item_id;
    else
      update public.submissions
      set
        auto_hide_disabled = true,
        status = case
          when status = 'hidden' and not v_other_open_copyright then 'approved'
          else status
        end
      where id = v_rep.item_id;
    end if;
  else
    -- Remove item from public view
    if v_rep.item_type = 'note' then
      update public.notes set published = false, hidden_by_report = false where id = v_rep.item_id;
    elsif v_rep.item_type = 'lecture' then
      update public.lectures set published = false, hidden_by_report = false where id = v_rep.item_id;
    else
      update public.submissions
      set
        status = 'rejected',
        rejection_reason = coalesce(nullif(v_note, ''), 'Removed after report review.'),
        reviewed_by = v_admin_id,
        reviewed_at = now()
      where id = v_rep.item_id;
    end if;
  end if;

  perform private.write_admin_log(
    case when p_resolution = 'keep' then 'resolve_report_keep' else 'resolve_report_remove' end,
    v_rep.item_type,
    v_rep.item_id::text,
    format(
      'Resolved %s report on %s: %s%s',
      v_rep.kind,
      v_rep.item_type,
      case when p_resolution = 'keep' then 'kept & auto-hide locked' else 'removed' end,
      case when v_note <> '' then format(' (%s)', v_note) else '' end
    ),
    jsonb_build_object('report_id', p_report_id, 'resolution', p_resolution, 'note', nullif(v_note, ''))
  );
end;
$$;
revoke execute on function public.admin_resolve_report(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text, text) to authenticated;

-- 6e. List orphan (unlinked) uploaded PDFs older than N hours for cleanup (Rule 3)
create or replace function public.admin_list_orphan_submission_files(
  p_older_than_hours integer default 24
)
returns table (
  name text,
  size_bytes bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hours integer := greatest(1, least(720, coalesce(p_older_than_hours, 24)));
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
    select
      o.name,
      nullif(o.metadata ->> 'size', '')::bigint as size_bytes,
      o.created_at
    from storage.objects o
    where o.bucket_id = 'submission-files'
      and o.created_at < now() - make_interval(hours => v_hours)
      and not exists (
        select 1 from public.submissions s where s.file_path = o.name
      )
    order by o.created_at asc
    limit 200;
end;
$$;
revoke execute on function public.admin_list_orphan_submission_files(integer) from public, anon;
grant execute on function public.admin_list_orphan_submission_files(integer) to authenticated;

-- 6f. Log helper for server-verified admin cleanup actions
create or replace function public.admin_log_cleanup(
  p_deleted_count integer,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  perform private.write_admin_log(
    'cleanup_orphan_files',
    'storage',
    'submission-files',
    format('Cleaned up %s unused PDF upload(s)%s', coalesce(p_deleted_count, 0),
      case when trim(coalesce(p_note, '')) <> '' then format(' (%s)', trim(p_note)) else '' end),
    jsonb_build_object('deleted_count', coalesce(p_deleted_count, 0))
  );
end;
$$;
revoke execute on function public.admin_log_cleanup(integer, text) from public, anon;
grant execute on function public.admin_log_cleanup(integer, text) to authenticated;

-- ============================================================
-- 7. UPGRADE PART 1 RPCs WITH REAL SUBMISSION & REPORT DATA
-- ============================================================
create or replace function public.admin_dashboard_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_total_students bigint;
  v_new_7d bigint;
  v_active_7d bigint;
  v_active_30d bigint;
  v_blocked_students bigint;
  v_pending_submissions bigint;
  v_open_reports bigint;
  v_courses bigint;
  v_papers bigint;
  v_draft_papers bigint;
  v_chapters bigint;
  v_draft_chapters bigint;
  v_slots bigint;
  v_attempts bigint;
  v_draft_attempts bigint;
  v_lectures bigint;
  v_notes bigint;
  v_needs_attention bigint := 0;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select
    count(*) filter (where p.role = 'student'),
    count(*) filter (where p.role = 'student' and p.created_at >= now() - interval '7 days'),
    count(*) filter (where p.role = 'student' and coalesce(p.last_active_at, u.last_sign_in_at) >= now() - interval '7 days'),
    count(*) filter (where p.role = 'student' and coalesce(p.last_active_at, u.last_sign_in_at) >= now() - interval '30 days'),
    count(*) filter (where p.role = 'student' and p.is_blocked = true)
    into v_total_students, v_new_7d, v_active_7d, v_active_30d, v_blocked_students
  from public.profiles p
  left join auth.users u on u.id = p.id;

  select count(*) into v_pending_submissions from public.submissions where status = 'pending';
  select count(*) into v_open_reports from public.reports where status = 'open';

  select count(*) into v_courses from public.courses;
  select count(*), count(*) filter (where not published) into v_papers, v_draft_papers from public.papers;
  select count(*), count(*) filter (where not published) into v_chapters, v_draft_chapters from public.chapters;
  select count(*) into v_slots from public.elective_slots;
  select count(*), count(*) filter (where not published) into v_attempts, v_draft_attempts from public.attempts;
  select count(*) into v_lectures from public.lectures;
  select count(*) into v_notes from public.notes;

  v_needs_attention :=
    (select count(*) from public.courses c where not c.published)
    + (select count(*) from public.courses c
       where c.published and not exists (
         select 1 from public.attempts a
         where a.course_id = c.id and a.published and a.exam_start_date >= v_today_ist
       ))
    + (select count(*) from public.elective_slots s
       where not exists (
         select 1 from public.papers p
         where p.slot_id = s.id and p.paper_type = 'elective' and p.published
       ))
    + (select count(*) from public.papers p
       where not exists (
         select 1 from public.chapters ch where ch.paper_id = p.id
       ))
    + v_draft_papers;

  return jsonb_build_object(
    'total_students', v_total_students,
    'new_7d', v_new_7d,
    'active_7d', v_active_7d,
    'active_30d', v_active_30d,
    'blocked_students', v_blocked_students,
    'pending_submissions', v_pending_submissions,
    'open_reports', v_open_reports,
    'needs_attention', v_needs_attention,
    'courses', v_courses,
    'papers', v_papers,
    'draft_papers', v_draft_papers,
    'chapters', v_chapters,
    'draft_chapters', v_draft_chapters,
    'elective_slots', v_slots,
    'attempts', v_attempts,
    'draft_attempts', v_draft_attempts,
    'lectures', v_lectures,
    'notes', v_notes
  );
end;
$$;
revoke execute on function public.admin_dashboard_counts() from public, anon;
grant execute on function public.admin_dashboard_counts() to authenticated;

create or replace function public.admin_get_user_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile jsonb;
  v_groups jsonb;
  v_papers jsonb;
  v_slots jsonb;
  v_submissions jsonb;
  v_reports jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select to_jsonb(row) into v_profile
  from (
    select
      p.id,
      p.full_name,
      u.email::text as email,
      p.role,
      p.daily_hours,
      p.onboarding_completed,
      p.is_blocked,
      p.blocked_at,
      p.blocked_reason,
      p.created_at,
      coalesce(p.last_active_at, u.last_sign_in_at) as last_active_at,
      c.name as course_name,
      c.short_name as course_short_name,
      a.label as attempt_label,
      a.exam_start_date as attempt_date
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.courses c on c.id = p.course_id
    left join public.attempts a on a.id = p.attempt_id
    where p.id = p_user_id
  ) row;

  if v_profile is null then
    return null;
  end if;

  select coalesce(jsonb_agg(sg.group_number order by sg.group_number), '[]'::jsonb)
    into v_groups
  from public.student_groups sg
  where sg.user_id = p_user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'paper_id', p.id,
        'code', p.code,
        'title', p.title,
        'group_number', p.group_number,
        'paper_type', p.paper_type,
        'status', sp.status,
        'removed_reason', sp.removed_reason,
        'published', p.published
      )
      order by p.group_number, p.sort_order, p.code
    ),
    '[]'::jsonb
  )
    into v_papers
  from public.student_papers sp
  join public.papers p on p.id = sp.paper_id
  where sp.user_id = p_user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'slot_id', s.id,
        'label', s.label,
        'group_number', s.group_number,
        'status', ses.status,
        'selected_paper_code', p.code,
        'selected_paper_title', p.title,
        'removed_reason', ses.removed_reason
      )
      order by s.group_number, s.sort_order
    ),
    '[]'::jsonb
  )
    into v_slots
  from public.student_elective_slots ses
  join public.elective_slots s on s.id = ses.slot_id
  left join public.papers p on p.id = ses.selected_paper_id
  where ses.user_id = p_user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'title', s.title,
        'kind', s.kind,
        'status', s.status,
        'created_at', s.created_at
      )
      order by s.created_at desc
    ),
    '[]'::jsonb
  )
    into v_submissions
  from public.submissions s
  where s.user_id = p_user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'item_type', r.item_type,
        'kind', r.kind,
        'status', r.status,
        'created_at', r.created_at
      )
      order by r.created_at desc
    ),
    '[]'::jsonb
  )
    into v_reports
  from public.reports r
  where r.reporter_id = p_user_id;

  return jsonb_build_object(
    'profile', v_profile,
    'groups', v_groups,
    'papers', v_papers,
    'elective_slots', v_slots,
    'submissions', v_submissions,
    'reports', v_reports
  );
end;
$$;
revoke execute on function public.admin_get_user_detail(uuid) from public, anon;
grant execute on function public.admin_get_user_detail(uuid) to authenticated;

create or replace function public.admin_get_analytics(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_to date := coalesce(p_to, v_today_ist);
  v_from date := coalesce(p_from, v_to - 29);
  v_signups jsonb;
  v_by_course jsonb;
  v_by_group jsonb;
  v_by_elective jsonb;
  v_by_attempt jsonb;
  v_submissions_by_status jsonb;
  v_signed_up bigint;
  v_chose_course bigint;
  v_completed bigint;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if v_from > v_to then
    raise exception 'Start date must be on or before end date.' using errcode = '22023';
  end if;

  if v_to - v_from > 366 then
    v_from := v_to - 366;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('day', d::text, 'count', coalesce(c.cnt, 0))
      order by d
    ),
    '[]'::jsonb
  )
    into v_signups
  from generate_series(v_from, v_to, interval '1 day') as gs(d_ts)
  cross join lateral (select gs.d_ts::date as d) day_row
  left join (
    select (p.created_at at time zone 'Asia/Kolkata')::date as signup_day, count(*) as cnt
    from public.profiles p
    where p.role = 'student'
      and (p.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
    group by 1
  ) c on c.signup_day = day_row.d;

  select coalesce(
    jsonb_agg(jsonb_build_object('label', label, 'count', cnt) order by cnt desc, label),
    '[]'::jsonb
  )
    into v_by_course
  from (
    select coalesce(c.short_name, 'Not chosen') as label, count(*) as cnt
    from public.profiles p
    left join public.courses c on c.id = p.course_id
    where p.role = 'student'
      and (p.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
    group by 1
  ) t;

  select coalesce(
    jsonb_agg(jsonb_build_object('label', 'Group ' || group_number::text, 'count', cnt) order by group_number),
    '[]'::jsonb
  )
    into v_by_group
  from (
    select sg.group_number, count(distinct sg.user_id) as cnt
    from public.student_groups sg
    join public.profiles p on p.id = sg.user_id
    where p.role = 'student'
      and (p.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
    group by sg.group_number
  ) t;

  select coalesce(
    jsonb_agg(jsonb_build_object('label', label, 'count', cnt) order by cnt desc, label),
    '[]'::jsonb
  )
    into v_by_elective
  from (
    select (p_paper.code || ' — ' || p_paper.title) as label, count(distinct ses.user_id) as cnt
    from public.student_elective_slots ses
    join public.papers p_paper on p_paper.id = ses.selected_paper_id
    join public.profiles p on p.id = ses.user_id
    where p.role = 'student'
      and ses.status = 'selected'
      and (p.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
    group by 1
  ) t;

  select coalesce(
    jsonb_agg(jsonb_build_object('label', label, 'count', cnt) order by cnt desc, label),
    '[]'::jsonb
  )
    into v_by_attempt
  from (
    select coalesce(a.label, 'Not chosen') as label, count(*) as cnt
    from public.profiles p
    left join public.attempts a on a.id = p.attempt_id
    where p.role = 'student'
      and (p.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
    group by 1
  ) t;

  select coalesce(
    jsonb_agg(jsonb_build_object('label', status, 'count', cnt) order by cnt desc, status),
    '[]'::jsonb
  )
    into v_submissions_by_status
  from (
    select s.status, count(*) as cnt
    from public.submissions s
    where (s.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
    group by s.status
  ) t;

  select
    count(*),
    count(*) filter (where p.course_id is not null),
    count(*) filter (where p.onboarding_completed = true)
    into v_signed_up, v_chose_course, v_completed
  from public.profiles p
  where p.role = 'student'
    and (p.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to;

  return jsonb_build_object(
    'range', jsonb_build_object('from', v_from::text, 'to', v_to::text),
    'signups_over_time', v_signups,
    'by_course', v_by_course,
    'by_group', v_by_group,
    'by_elective', v_by_elective,
    'by_attempt', v_by_attempt,
    'onboarding_funnel', jsonb_build_object(
      'signed_up', v_signed_up,
      'chose_course', v_chose_course,
      'completed_onboarding', v_completed
    ),
    'submissions_by_status', v_submissions_by_status
  );
end;
$$;
revoke execute on function public.admin_get_analytics(date, date) from public, anon;
grant execute on function public.admin_get_analytics(date, date) to authenticated;
