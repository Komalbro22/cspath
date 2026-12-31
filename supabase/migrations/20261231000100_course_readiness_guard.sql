-- Phase 3.1 Migration: Course readiness guard + reject past exam attempts in save_student_subjects.
-- Run AFTER 20261230000400_phase3_subjects_and_admin.sql.
-- Previously applied migrations are NOT edited.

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

  -- Deduplicate and validate selected groups (must be subset of {1, 2}, at least 1)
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

  -- Attempt must be published, belong to p_course_id, AND not be in the past (Asia/Kolkata)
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

  -- Validate compulsory removals jsonb entries reference valid published compulsory papers in course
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

  -- Validate elective choices belong to selected course, valid slot, and have either 1 published option OR a valid reason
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

  -- Reject duplicate slot entries inside p_elective_choices
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_elective_choices, '[]'::jsonb)) elem
    group by (elem ->> 'slot_id')
    having count(*) > 1
  ) then
    raise exception 'Only one elective choice per slot is allowed.' using errcode = '22023';
  end if;

  -- Update profile atomically (never touches role!)
  update public.profiles
  set
    full_name = left(coalesce(trim(p_full_name), ''), 80),
    course_id = p_course_id,
    attempt_id = p_attempt_id,
    daily_hours = p_daily_hours,
    onboarding_completed = true,
    updated_at = now()
  where id = v_user_id;

  -- Sync student_groups
  delete from public.student_groups where user_id = v_user_id;
  insert into public.student_groups (user_id, group_number)
  select v_user_id, g from unnest(v_groups) as g;

  -- Soft-deactivate any previously active papers outside selected groups or course (NEVER deletes progress!)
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

  -- Upsert published COMPULSORY papers for the selected groups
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

  -- Deactivate any elective papers in this course before applying chosen ones (preserves rows!)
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

  -- Remove slot states only for deselected groups (keeps student_papers rows intact)
  delete from public.student_elective_slots ses
  using public.elective_slots s
  where ses.user_id = v_user_id
    and ses.slot_id = s.id
    and (s.course_id <> p_course_id or not (s.group_number = any(v_groups)));

  -- Enforce & save each elective slot belonging to selected groups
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

  -- Final invariant check: at most ONE active elective per group for this student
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
