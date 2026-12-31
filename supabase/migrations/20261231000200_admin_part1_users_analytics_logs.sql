-- Phase 4 (Part 1) Migration: Admin Dashboard, Users, Analytics, Audit Logs,
-- Blocked User Enforcement, and Last-Active Tracking.
--
-- Run AFTER:
--   1. 20261230000100_phase2_schema.sql
--   2. 20261230000200_phase2_rls.sql
--   3. 20261230000300_check_profile_attempt.sql
--   4. 20261230000400_phase3_subjects_and_admin.sql
--   5. 20261231000100_course_readiness_guard.sql
--
-- Previously applied migrations are NOT edited.
-- Part 2 (submissions, reports, submission-files storage, chapter pages) will
-- be added in a separate follow-up migration.

-- ============================================================
-- 1. EXTEND public.profiles (block state + last_active_at)
-- ============================================================
alter table public.profiles
  add column if not exists is_blocked boolean not null default false,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text,
  add column if not exists last_active_at timestamptz;

create index if not exists profiles_created_at_idx on public.profiles (created_at desc);
create index if not exists profiles_last_active_at_idx on public.profiles (last_active_at desc);
create index if not exists profiles_is_blocked_idx on public.profiles (is_blocked) where is_blocked = true;

-- Ensure students can ONLY update full_name & updated_at (never role, is_blocked,
-- blocked_at, blocked_reason, last_active_at, course_id, attempt_id, etc.)
revoke update on public.profiles from public, anon, authenticated;
grant update (full_name, updated_at) on public.profiles to authenticated;

-- Helper: returns true only when caller has a profile and is not blocked.
create or replace function private.is_not_blocked()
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
      and is_blocked = false
  );
$$;
revoke execute on function private.is_not_blocked() from public;
grant execute on function private.is_not_blocked() to authenticated, service_role;

-- Update private.is_admin() so a blocked admin (if ever toggled via SQL) cannot act as admin.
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
      and is_blocked = false
  );
$$;
revoke execute on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated, service_role;

-- ============================================================
-- 2. APPEND-ONLY ADMIN AUDIT LOG (survives account deletion)
-- ============================================================
create table if not exists public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_label text not null default '',
  action text not null,
  target_type text not null,
  target_id text,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_logs_created_at_idx on public.admin_logs (created_at desc);
create index if not exists admin_logs_action_idx on public.admin_logs (action, created_at desc);
create index if not exists admin_logs_admin_id_idx on public.admin_logs (admin_id);

alter table public.admin_logs enable row level security;

revoke all on public.admin_logs from public, anon, authenticated;
grant select on public.admin_logs to authenticated;
grant select, insert on public.admin_logs to service_role;

drop policy if exists admin_logs_admin_select on public.admin_logs;
create policy admin_logs_admin_select on public.admin_logs
  for select to authenticated
  using ((select private.is_admin()));

-- Internal helper to append audit entries safely. Never exposed to API callers.
create or replace function private.write_admin_log(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_summary text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
  v_label text := 'System';
begin
  if v_admin_id is not null then
    select coalesce(
      nullif(trim(p.full_name), ''),
      u.email::text,
      'Admin'
    )
      into v_label
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.id = v_admin_id;
  end if;

  insert into public.admin_logs (
    admin_id,
    admin_label,
    action,
    target_type,
    target_id,
    summary,
    metadata
  )
  values (
    v_admin_id,
    coalesce(nullif(trim(v_label), ''), 'Admin'),
    p_action,
    p_target_type,
    p_target_id,
    left(coalesce(trim(p_summary), p_action), 500),
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;
revoke all on function private.write_admin_log(text, text, text, text, jsonb) from public, anon, authenticated;

-- AFTER DELETE audit trigger for content tables (logs admin-initiated deletes automatically)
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
  -- Only log deletions performed via an authenticated admin session.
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

drop trigger if exists audit_courses_delete on public.courses;
create trigger audit_courses_delete after delete on public.courses
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_papers_delete on public.papers;
create trigger audit_papers_delete after delete on public.papers
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_chapters_delete on public.chapters;
create trigger audit_chapters_delete after delete on public.chapters
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_attempts_delete on public.attempts;
create trigger audit_attempts_delete after delete on public.attempts
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_lectures_delete on public.lectures;
create trigger audit_lectures_delete after delete on public.lectures
  for each row execute function private.audit_content_delete();

drop trigger if exists audit_notes_delete on public.notes;
create trigger audit_notes_delete after delete on public.notes
  for each row execute function private.audit_content_delete();

-- ============================================================
-- 3. ACTIVITY TRACKING RPC (students update own last_active_at)
-- ============================================================
create or replace function public.touch_last_active()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    return;
  end if;

  update public.profiles
  set last_active_at = now()
  where id = v_user_id
    and (last_active_at is null or last_active_at < now() - interval '15 minutes');
end;
$$;
revoke execute on function public.touch_last_active() from public, anon;
grant execute on function public.touch_last_active() to authenticated;

-- ============================================================
-- 4. ENFORCE BLOCKED CHECK INSIDE save_student_subjects()
--    (keeps all readiness & future-attempt checks from 20261231000100)
-- ============================================================
create or replace function public.save_student_subjects(
  p_full_name text,
  p_course_id uuid,
  p_groups smallint[],
  p_attempt_id uuid,
  p_daily_hours numeric,
  p_compulsory_removals jsonb default '[]'::jsonb,
  p_elective_choices jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_groups smallint[];
  v_group smallint;
  v_paper record;
  v_slot record;
  v_choice jsonb;
  v_choice_paper_id uuid;
  v_choice_reason text;
  v_removal_reason text;
  v_active_elective_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not (select private.is_not_blocked()) then
    raise exception 'Your account has been suspended. Please contact support.'
      using errcode = '42501';
  end if;

  if p_course_id is null or not exists (
    select 1 from public.courses where id = p_course_id and published = true
  ) then
    raise exception 'Selected course is not available.' using errcode = '22023';
  end if;

  -- Course readiness guard: must have >=1 published paper, >=1 published chapter
  -- inside a published paper, and >=1 published future attempt (Asia/Kolkata).
  if not exists (
    select 1
    from public.papers p
    where p.course_id = p_course_id
      and p.published = true
  ) or not exists (
    select 1
    from public.chapters ch
    join public.papers p on p.id = ch.paper_id
    where p.course_id = p_course_id
      and p.published = true
      and ch.published = true
  ) or not exists (
    select 1
    from public.attempts a
    where a.course_id = p_course_id
      and a.published = true
      and a.exam_start_date >= v_today_ist
  ) then
    raise exception 'This course is coming soon and cannot be selected yet.'
      using errcode = '22023';
  end if;

  if p_daily_hours is null or p_daily_hours < 0.5 or p_daily_hours > 16 then
    raise exception 'Daily study hours must be between 0.5 and 16.' using errcode = '22023';
  end if;

  select array_agg(distinct g order by g)
    into v_groups
  from unnest(coalesce(p_groups, '{}'::smallint[])) as g;

  if v_groups is null or array_length(v_groups, 1) is null or array_length(v_groups, 1) = 0 then
    raise exception 'Choose Group 1, Group 2, or both.' using errcode = '22023';
  end if;

  foreach v_group in array v_groups loop
    if v_group not in (1, 2) then
      raise exception 'Invalid group number: %', v_group using errcode = '22023';
    end if;
  end loop;

  if p_attempt_id is not null and not exists (
    select 1 from public.attempts a
    where a.id = p_attempt_id
      and a.course_id = p_course_id
      and a.published = true
      and a.exam_start_date >= v_today_ist
  ) then
    raise exception 'Selected exam attempt must be upcoming and belong to this course.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_compulsory_removals, '[]'::jsonb)) elem
    where not (elem ? 'paper_id')
       or (elem ->> 'reason') not in ('exempted', 'already_cleared', 'studying_later')
       or not exists (
         select 1 from public.papers p
         where p.id = (elem ->> 'paper_id')::uuid
           and p.course_id = p_course_id
           and p.paper_type = 'compulsory'
           and p.published = true
       )
  ) then
    raise exception 'Invalid compulsory paper removal entry.' using errcode = '22023';
  end if;

  for v_choice in select value from jsonb_array_elements(coalesce(p_elective_choices, '[]'::jsonb))
  loop
    select * into v_slot
    from public.elective_slots s
    where s.id = (v_choice ->> 'slot_id')::uuid
      and s.course_id = p_course_id;

    if v_slot.id is null then
      raise exception 'Elective slot does not belong to this course.' using errcode = '22023';
    end if;

    v_choice_paper_id := nullif(v_choice ->> 'paper_id', '')::uuid;
    v_choice_reason := nullif(v_choice ->> 'reason', '');

    if v_choice_paper_id is not null and v_choice_reason is not null then
      raise exception 'Provide either an elective option or a removal reason, not both.' using errcode = '22023';
    end if;

    if v_choice_paper_id is null and (v_choice_reason is null or v_choice_reason not in ('exempted', 'already_cleared', 'studying_later')) then
      raise exception 'Pick an elective option for % or select a removal reason.', v_slot.label using errcode = '22023';
    end if;

    if v_choice_paper_id is not null and not exists (
      select 1 from public.papers p
      where p.id = v_choice_paper_id
        and p.course_id = p_course_id
        and p.slot_id = v_slot.id
        and p.paper_type = 'elective'
        and p.published = true
    ) then
      raise exception 'Selected elective option is not published or does not match its slot.' using errcode = '22023';
    end if;
  end loop;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_elective_choices, '[]'::jsonb)) elem
    group by (elem ->> 'slot_id')
    having count(*) > 1
  ) then
    raise exception 'Only one elective choice per slot is allowed.' using errcode = '22023';
  end if;

  update public.profiles
  set
    full_name = left(coalesce(trim(p_full_name), ''), 80),
    course_id = p_course_id,
    attempt_id = p_attempt_id,
    daily_hours = p_daily_hours,
    onboarding_completed = true,
    last_active_at = now(),
    updated_at = now()
  where id = v_user_id;

  delete from public.student_groups where user_id = v_user_id;
  insert into public.student_groups (user_id, group_number)
  select v_user_id, g from unnest(v_groups) as g;

  update public.student_papers sp
  set status = 'removed',
      removed_reason = coalesce(sp.removed_reason, 'studying_later'),
      updated_at = now()
  where sp.user_id = v_user_id
    and sp.status = 'active'
    and not exists (
      select 1 from public.papers p
      where p.id = sp.paper_id
        and p.course_id = p_course_id
        and p.group_number = any(v_groups)
    );

  for v_paper in
    select p.id
    from public.papers p
    where p.course_id = p_course_id
      and p.paper_type = 'compulsory'
      and p.published = true
      and p.group_number = any(v_groups)
  loop
    select (elem ->> 'reason') into v_removal_reason
    from jsonb_array_elements(coalesce(p_compulsory_removals, '[]'::jsonb)) elem
    where (elem ->> 'paper_id')::uuid = v_paper.id
    limit 1;

    if v_removal_reason is not null then
      insert into public.student_papers (user_id, paper_id, status, removed_reason)
      values (v_user_id, v_paper.id, 'removed', v_removal_reason)
      on conflict (user_id, paper_id) do update
        set status = 'removed',
            removed_reason = excluded.removed_reason,
            updated_at = now();
    else
      insert into public.student_papers (user_id, paper_id, status, removed_reason)
      values (v_user_id, v_paper.id, 'active', null)
      on conflict (user_id, paper_id) do update
        set status = 'active',
            removed_reason = null,
            updated_at = now();
    end if;
  end loop;

  update public.student_papers sp
  set status = 'removed',
      removed_reason = coalesce(sp.removed_reason, 'studying_later'),
      updated_at = now()
  from public.papers p
  where sp.user_id = v_user_id
    and sp.paper_id = p.id
    and p.course_id = p_course_id
    and p.paper_type = 'elective'
    and sp.status = 'active';

  delete from public.student_elective_slots ses
  using public.elective_slots s
  where ses.user_id = v_user_id
    and ses.slot_id = s.id
    and (s.course_id <> p_course_id or not (s.group_number = any(v_groups)));

  for v_slot in
    select s.*
    from public.elective_slots s
    where s.course_id = p_course_id
      and s.group_number = any(v_groups)
  loop
    select value into v_choice
    from jsonb_array_elements(coalesce(p_elective_choices, '[]'::jsonb)) elem
    where (elem ->> 'slot_id')::uuid = v_slot.id
    limit 1;

    if v_choice is null then
      if exists (
        select 1 from public.papers p
        where p.slot_id = v_slot.id and p.published = true
      ) then
        raise exception 'Pick an elective option for % or choose a removal reason.', v_slot.label
          using errcode = '22023';
      end if;
      continue;
    end if;

    v_choice_paper_id := nullif(v_choice ->> 'paper_id', '')::uuid;
    v_choice_reason := nullif(v_choice ->> 'reason', '');

    if v_choice_paper_id is not null then
      insert into public.student_elective_slots (user_id, slot_id, status, selected_paper_id, removed_reason)
      values (v_user_id, v_slot.id, 'selected', v_choice_paper_id, null)
      on conflict (user_id, slot_id) do update
        set status = 'selected',
            selected_paper_id = excluded.selected_paper_id,
            removed_reason = null,
            updated_at = now();

      insert into public.student_papers (user_id, paper_id, status, removed_reason)
      values (v_user_id, v_choice_paper_id, 'active', null)
      on conflict (user_id, paper_id) do update
        set status = 'active',
            removed_reason = null,
            updated_at = now();
    else
      insert into public.student_elective_slots (user_id, slot_id, status, selected_paper_id, removed_reason)
      values (v_user_id, v_slot.id, 'removed', null, v_choice_reason)
      on conflict (user_id, slot_id) do update
        set status = 'removed',
            selected_paper_id = null,
            removed_reason = excluded.removed_reason,
            updated_at = now();
    end if;
  end loop;

  select max(cnt) into v_active_elective_count
  from (
    select p.group_number, count(*) as cnt
    from public.student_papers sp
    join public.papers p on p.id = sp.paper_id
    where sp.user_id = v_user_id
      and sp.status = 'active'
      and p.paper_type = 'elective'
    group by p.group_number
  ) t;

  if coalesce(v_active_elective_count, 0) > 1 then
    raise exception 'Only one active elective per group is allowed.'
      using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.save_student_subjects(text, uuid, smallint[], uuid, numeric, jsonb, jsonb)
  from public, anon;
grant execute on function public.save_student_subjects(text, uuid, smallint[], uuid, numeric, jsonb, jsonb)
  to authenticated;

-- ============================================================
-- 5. ADMIN RPCs (ALL guarded in Postgres by private.is_admin())
-- ============================================================

-- 5a. Dashboard real counts (Part 2 upgrades pending_submissions & open_reports)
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

  select count(*) into v_courses from public.courses;
  select count(*), count(*) filter (where not published) into v_papers, v_draft_papers from public.papers;
  select count(*), count(*) filter (where not published) into v_chapters, v_draft_chapters from public.chapters;
  select count(*) into v_slots from public.elective_slots;
  select count(*), count(*) filter (where not published) into v_attempts, v_draft_attempts from public.attempts;
  select count(*) into v_lectures from public.lectures;
  select count(*) into v_notes from public.notes;

  -- Compute needs-attention count matching the Overview list rules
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
    'pending_submissions', 0,
    'open_reports', 0,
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

-- 5b. Users list (emails visible ONLY to admins via this guarded RPC)
create or replace function public.admin_list_users(
  p_search text default '',
  p_filter text default 'all',
  p_page integer default 1,
  p_page_size integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := trim(coalesce(p_search, ''));
  v_filter text := coalesce(nullif(trim(p_filter), ''), 'all');
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(50, coalesce(p_page_size, 20)));
  v_offset integer := (v_page - 1) * v_size;
  v_total bigint;
  v_items jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if v_filter not in ('all', 'new_7d', 'active_7d', 'active_30d', 'blocked', 'onboarded', 'not_onboarded', 'admins') then
    v_filter := 'all';
  end if;

  with enriched as (
    select
      p.id,
      p.full_name,
      u.email::text as email,
      p.role,
      p.onboarding_completed,
      p.is_blocked,
      p.blocked_at,
      p.created_at,
      coalesce(p.last_active_at, u.last_sign_in_at) as last_active_at,
      c.short_name as course_name,
      a.label as attempt_label
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.courses c on c.id = p.course_id
    left join public.attempts a on a.id = p.attempt_id
    where
      (
        (v_filter = 'all' and p.role = 'student')
        or (v_filter = 'new_7d' and p.role = 'student' and p.created_at >= now() - interval '7 days')
        or (v_filter = 'active_7d' and p.role = 'student' and coalesce(p.last_active_at, u.last_sign_in_at) >= now() - interval '7 days')
        or (v_filter = 'active_30d' and p.role = 'student' and coalesce(p.last_active_at, u.last_sign_in_at) >= now() - interval '30 days')
        or (v_filter = 'blocked' and p.is_blocked = true)
        or (v_filter = 'onboarded' and p.role = 'student' and p.onboarding_completed = true)
        or (v_filter = 'not_onboarded' and p.role = 'student' and p.onboarding_completed = false)
        or (v_filter = 'admins' and p.role = 'admin')
      )
      and (
        v_search = ''
        or p.full_name ilike '%' || v_search || '%'
        or u.email::text ilike '%' || v_search || '%'
        or coalesce(c.short_name, '') ilike '%' || v_search || '%'
        or coalesce(c.name, '') ilike '%' || v_search || '%'
      )
  )
  select
    (select count(*) from enriched),
    coalesce(
      (
        select jsonb_agg(row_to_json(t)::jsonb)
        from (
          select *
          from enriched
          order by created_at desc
          limit v_size offset v_offset
        ) t
      ),
      '[]'::jsonb
    )
    into v_total, v_items;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;
revoke execute on function public.admin_list_users(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_users(text, text, integer, integer) to authenticated;

-- 5c. User detail (no passwords, no role editing)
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

  return jsonb_build_object(
    'profile', v_profile,
    'groups', v_groups,
    'papers', v_papers,
    'elective_slots', v_slots,
    'submissions', '[]'::jsonb,
    'reports', '[]'::jsonb
  );
end;
$$;
revoke execute on function public.admin_get_user_detail(uuid) from public, anon;
grant execute on function public.admin_get_user_detail(uuid) to authenticated;

-- 5d. Block / unblock student account (cannot block admin accounts)
create or replace function public.admin_set_user_blocked(
  p_user_id uuid,
  p_blocked boolean,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target record;
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select p.id, p.role, p.full_name, u.email::text as email, p.is_blocked
    into v_target
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id = p_user_id;

  if v_target.id is null then
    raise exception 'User not found.' using errcode = '22023';
  end if;

  if v_target.role = 'admin' then
    raise exception 'Admin accounts cannot be blocked.' using errcode = '42501';
  end if;

  update public.profiles
  set
    is_blocked = p_blocked,
    blocked_at = case when p_blocked then now() else null end,
    blocked_reason = case when p_blocked then nullif(v_reason, '') else null end,
    updated_at = now()
  where id = p_user_id;

  perform private.write_admin_log(
    case when p_blocked then 'block_user' else 'unblock_user' end,
    'user',
    p_user_id::text,
    format(
      '%s student %s%s',
      case when p_blocked then 'Blocked' else 'Unblocked' end,
      coalesce(nullif(trim(v_target.full_name), ''), v_target.email),
      case when p_blocked and v_reason <> '' then format(' (reason: %s)', v_reason) else '' end
    ),
    jsonb_build_object('blocked', p_blocked, 'reason', nullif(v_reason, ''))
  );
end;
$$;
revoke execute on function public.admin_set_user_blocked(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_blocked(uuid, boolean, text) to authenticated;

-- 5e. Non-PII Analytics (aggregate counts only, IST dates)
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

  -- Guard max range to 366 days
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
    'submissions_by_status', '[]'::jsonb
  );
end;
$$;
revoke execute on function public.admin_get_analytics(date, date) from public, anon;
grant execute on function public.admin_get_analytics(date, date) to authenticated;

-- 5f. Audit log list (paginated, admin only)
create or replace function public.admin_list_logs(
  p_action text default 'all',
  p_page integer default 1,
  p_page_size integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_action text := coalesce(nullif(trim(p_action), ''), 'all');
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(100, coalesce(p_page_size, 30)));
  v_offset integer := (v_page - 1) * v_size;
  v_total bigint;
  v_items jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select count(*) into v_total
  from public.admin_logs l
  where v_action = 'all' or l.action = v_action;

  select coalesce(
    jsonb_agg(row_to_json(t)::jsonb),
    '[]'::jsonb
  )
    into v_items
  from (
    select id, admin_id, admin_label, action, target_type, target_id, summary, metadata, created_at
    from public.admin_logs l
    where v_action = 'all' or l.action = v_action
    order by created_at desc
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
revoke execute on function public.admin_list_logs(text, integer, integer) from public, anon;
grant execute on function public.admin_list_logs(text, integer, integer) to authenticated;
