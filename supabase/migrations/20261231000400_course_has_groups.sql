-- Phase 5 Migration: Optional Groups per Course (e.g. CSEET has subjects only, no groups).
-- Run AFTER 20261231000300_admin_part2_submissions_reports.sql.
-- Previously applied migrations are NOT edited.

alter table public.courses
  add column if not exists has_groups boolean not null default true;

-- Default CSEET to subjects-only (no Group 1 / Group 2).
update public.courses
set has_groups = false
where slug = 'cseet';

-- Update save_student_subjects() so courses with has_groups = false automatically
-- store group_number = 1 without requiring a student group choice.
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
  v_has_groups boolean;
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

  select c.has_groups into v_has_groups
  from public.courses c
  where c.id = p_course_id and c.published = true;

  if v_has_groups is null then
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

  if not v_has_groups then
    -- Subjects-only courses (e.g. CSEET) internally map to group_number = 1.
    v_groups := array[1::smallint];
  else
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
  end if;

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

-- Update admin_get_analytics() so courses with has_groups = false (e.g. CSEET)
-- do not inflate the "Group 1" count.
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
    join public.courses c on c.id = p.course_id
    where p.role = 'student'
      and c.has_groups = true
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
