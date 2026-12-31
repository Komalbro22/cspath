-- Fix two live RLS regressions caught by tests/verify-rls.mjs (71/73 -> 73/73):
--   1. Recreate notes_public_read and lectures_public_read (dropping any stale
--      SELECT policy) so hidden_by_report = true rows are hidden from anon/students.
--   2. Re-apply save_student_subjects() with BOTH private.is_not_blocked() AND
--      has_groups + course readiness + future IST attempt checks.
--
-- Idempotent: safe to re-run. Does not touch any user or content rows.

-- 1. Drop ALL existing SELECT policies on public.notes and public.lectures,
--    then recreate clean public-read policies that filter hidden_by_report = false.
do $$
declare
  pol record;
begin
  for pol in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('notes', 'lectures')
      and cmd = 'SELECT'
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end;
$$;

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

-- 2. Re-apply the latest save_student_subjects() with private.is_not_blocked() enforced.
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
