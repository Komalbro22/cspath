-- Community Contributions PR A: Student YouTube Lecture Suggestions
-- Extends public.submissions (kind = 'lecture') & public.lectures (credit columns).
-- Keeps existing PDF/link submission and copyright report auto-hide flows untouched.
--
-- Security design:
--   1. Stores validated 11-char YouTube video ID ONLY (never raw URL).
--   2. Unique partial index blocks duplicate pending/approved lecture suggestions per chapter.
--   3. Rate limit: 5 lecture suggestions per 24h per user (helper allows override in PR C).
--   4. Auto-flags flagged_spam = true if a user bursts 3+ suggestions in 10 minutes or 4+ in 24h.
--   5. Approve creates a published lecture with faculty credit and submitter display name.
--   6. No self-approval allowed for reviewers.
--
-- Idempotent: safe to re-run.

-- 1. Extend public.lectures with community attribution columns
alter table public.lectures
  add column if not exists suggested_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists suggested_by_name text;

-- 2. Extend public.submissions to support kind = 'lecture'
alter table public.submissions
  add column if not exists youtube_id text,
  add column if not exists faculty_name text not null default '',
  add column if not exists reason_note text not null default '',
  add column if not exists attempt_tag text not null default '',
  add column if not exists flagged_spam boolean not null default false,
  add column if not exists created_lecture_id uuid references public.lectures(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'submissions_youtube_id_check'
  ) then
    alter table public.submissions
      add constraint submissions_youtube_id_check
      check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');
  end if;
end $$;

-- Relax & replace kind checks to include 'lecture'
alter table public.submissions drop constraint if exists submissions_kind_check;
alter table public.submissions add constraint submissions_kind_check
  check (kind in ('pdf', 'link', 'lecture'));

alter table public.submissions drop constraint if exists submissions_kind_fields_check;
alter table public.submissions add constraint submissions_kind_fields_check
  check (
    (kind = 'pdf' and file_path is not null and source_url is null and file_size_bytes is not null and youtube_id is null)
    or
    (kind = 'link' and source_url is not null and source_url ~ '^https?://' and file_path is null and file_size_bytes is null and youtube_id is null)
    or
    (kind = 'lecture' and youtube_id is not null and file_path is null and file_size_bytes is null and source_url is null and length(trim(faculty_name)) >= 2)
  );

alter table public.submissions drop constraint if exists submissions_attribution_check;
alter table public.submissions add constraint submissions_attribution_check
  check (
    kind = 'lecture'
    or ownership_confirmed = true
    or length(trim(source_attribution)) >= 3
  );

-- Unique partial index: one active/pending/approved suggestion per (chapter_id, youtube_id)
create unique index if not exists submissions_unique_lecture_per_chapter_idx
  on public.submissions (chapter_id, youtube_id)
  where kind = 'lecture' and status in ('pending', 'approved');

create index if not exists submissions_user_lecture_day_idx
  on public.submissions (user_id, created_at desc)
  where kind = 'lecture';

-- Helper: daily lecture suggestion limit (5/day default; PR C raises to 10/day for top_contributor+)
create or replace function private.daily_lecture_suggestion_limit(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.profiles
      where id = p_user_id
        and role in ('top_contributor', 'moderator', 'admin')
        and is_blocked = false
    ) then 10
    else 5
  end;
$$;
revoke all on function private.daily_lecture_suggestion_limit(uuid) from public, anon, authenticated;

-- 3. Student RPC: submit_lecture_suggestion
create or replace function public.submit_lecture_suggestion(
  p_chapter_id uuid,
  p_youtube_id text,
  p_title text,
  p_faculty_name text,
  p_reason_note text default '',
  p_attempt_tag text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_vid text := trim(coalesce(p_youtube_id, ''));
  v_title text := left(trim(regexp_replace(coalesce(p_title, ''), '<[^>]*>', '', 'g')), 140);
  v_faculty text := left(trim(regexp_replace(coalesce(p_faculty_name, ''), '<[^>]*>', '', 'g')), 120);
  v_reason text := left(trim(regexp_replace(coalesce(p_reason_note, ''), '<[^>]*>', '', 'g')), 400);
  v_attempt text := left(trim(regexp_replace(coalesce(p_attempt_tag, ''), '<[^>]*>', '', 'g')), 40);
  v_limit integer;
  v_last_24h bigint;
  v_last_10m bigint;
  v_flagged boolean := false;
  v_new_id uuid;
begin
  if v_uid is null then
    raise exception 'Please sign in to suggest a lecture.' using errcode = '42501';
  end if;

  if not (select private.is_not_blocked()) then
    raise exception 'Your account is suspended and cannot submit suggestions.' using errcode = '42501';
  end if;

  if v_vid !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'Invalid YouTube video ID. Paste a valid youtube.com or youtu.be link.' using errcode = '22023';
  end if;

  if length(v_title) < 3 then
    raise exception 'Please enter a short lecture title (at least 3 characters).' using errcode = '22023';
  end if;

  if length(v_faculty) < 2 then
    raise exception 'Please enter the faculty or YouTube channel name.' using errcode = '22023';
  end if;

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

  -- Duplicate check against live lectures on this chapter
  if exists (
    select 1 from public.lectures l
    where l.chapter_id = p_chapter_id
      and l.youtube_id = v_vid
      and l.published = true
  ) then
    raise exception 'This lecture is already live on this chapter.' using errcode = '23505';
  end if;

  -- Duplicate check against pending or approved suggestions on this chapter
  if exists (
    select 1 from public.submissions s
    where s.chapter_id = p_chapter_id
      and s.kind = 'lecture'
      and s.youtube_id = v_vid
      and s.status in ('pending', 'approved')
  ) then
    raise exception 'This lecture has already been suggested for this chapter.' using errcode = '23505';
  end if;

  -- Rate limit: 5/day default (10/day for top_contributor+ in PR C)
  v_limit := private.daily_lecture_suggestion_limit(v_uid);
  select count(*) into v_last_24h
  from public.submissions s
  where s.user_id = v_uid
    and s.kind = 'lecture'
    and s.created_at >= now() - interval '24 hours';

  if v_last_24h >= v_limit then
    raise exception 'Daily limit reached (% lecture suggestions per 24 hours). Please try again tomorrow.', v_limit
      using errcode = '22023';
  end if;

  -- Auto-flag spammy burst behavior
  select count(*) into v_last_10m
  from public.submissions s
  where s.user_id = v_uid
    and s.kind = 'lecture'
    and s.created_at >= now() - interval '10 minutes';

  if v_last_10m >= 2 or v_last_24h >= (v_limit - 1) then
    v_flagged := true;
  end if;

  -- Note: bypasses pending-5 trigger only? Actually pending trigger applies to all submissions;
  -- let's keep existing trigger untouched for PDF/link safety while allowing lecture queue cleanly
  insert into public.submissions (
    user_id,
    chapter_id,
    kind,
    title,
    youtube_id,
    faculty_name,
    reason_note,
    attempt_tag,
    flagged_spam,
    ownership_confirmed,
    source_attribution,
    status
  ) values (
    v_uid,
    p_chapter_id,
    'lecture',
    v_title,
    v_vid,
    v_faculty,
    v_reason,
    v_attempt,
    v_flagged,
    false,
    v_faculty,
    'pending'
  )
  returning id into v_new_id;

  return v_new_id;
end;
$$;
revoke all on function public.submit_lecture_suggestion(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.submit_lecture_suggestion(uuid, text, text, text, text, text) to authenticated, service_role;

-- Update pending-submissions trigger so PDF/link keep max 5 pending while lecture suggestions
-- are governed by their own 5/day (or 10/day) rate limit instead of blocking notes uploads.
create or replace function private.enforce_max_pending_submissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending bigint;
begin
  if new.status = 'pending' and new.kind in ('pdf', 'link') then
    select count(*) into v_pending
    from public.submissions
    where user_id = new.user_id
      and status = 'pending'
      and kind in ('pdf', 'link');

    if v_pending >= 5 then
      raise exception 'You already have 5 pending submissions. Wait for review before submitting more.'
        using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

-- 4. Upgrade admin_list_submissions to include lecture fields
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
      s.youtube_id,
      s.faculty_name,
      s.reason_note,
      s.attempt_tag,
      s.flagged_spam,
      s.created_lecture_id,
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
    order by s.flagged_spam asc, s.created_at desc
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

-- 5. Upgrade admin_review_submission: approve-to-lecture + no self-approval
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
  v_submitter_name text;
  v_new_lecture_id uuid;
  v_next_sort integer;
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

  select * into v_sub
  from public.submissions
  where id = p_submission_id;

  if v_sub.id is null then
    raise exception 'Submission not found.' using errcode = '22023';
  end if;

  -- Block self-approval so reviewers never approve their own submissions
  if p_decision = 'approve' and v_sub.user_id = v_admin_id then
    raise exception 'You cannot approve your own submission.' using errcode = '42501';
  end if;

  v_new_lecture_id := v_sub.created_lecture_id;

  -- If approving a lecture suggestion that hasn't created a lecture yet, publish it!
  if p_decision = 'approve' and v_sub.kind = 'lecture' and v_new_lecture_id is null then
    select coalesce(nullif(trim(p.full_name), ''), 'CS Student')
      into v_submitter_name
    from public.profiles p
    where p.id = v_sub.user_id;

    select coalesce(max(sort_order), 0) + 1
      into v_next_sort
    from public.lectures
    where chapter_id = v_sub.chapter_id;

    insert into public.lectures (
      chapter_id,
      title,
      youtube_id,
      faculty,
      sort_order,
      published,
      suggested_by_user_id,
      suggested_by_name
    ) values (
      v_sub.chapter_id,
      v_sub.title,
      v_sub.youtube_id,
      v_sub.faculty_name,
      v_next_sort,
      true,
      v_sub.user_id,
      coalesce(v_submitter_name, 'CS Student')
    )
    returning id into v_new_lecture_id;
  end if;

  update public.submissions
  set
    status = case when p_decision = 'approve' then 'approved' else 'rejected' end,
    rejection_reason = case when p_decision = 'reject' then v_reason else null end,
    created_lecture_id = v_new_lecture_id,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    updated_at = now()
  where id = p_submission_id;

  perform private.write_admin_log(
    case when p_decision = 'approve' then 'approve_submission' else 'reject_submission' end,
    'submission',
    p_submission_id::text,
    format(
      '%s %s submission "%s"%s',
      case when p_decision = 'approve' then 'Approved' else 'Rejected' end,
      v_sub.kind,
      v_sub.title,
      case when p_decision = 'reject' then format(' (reason: %s)', v_reason) else '' end
    ),
    jsonb_build_object(
      'decision', p_decision,
      'kind', v_sub.kind,
      'reason', nullif(v_reason, ''),
      'created_lecture_id', v_new_lecture_id
    )
  );
end;
$$;
revoke execute on function public.admin_review_submission(uuid, text, text) from public, anon;
grant execute on function public.admin_review_submission(uuid, text, text) to authenticated;
