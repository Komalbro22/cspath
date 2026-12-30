-- Phase 3 Migration: Structured Subjects, Elective Slots, Atomic Student Selection,
-- Safe Restrict Deletes, and Admin Reorder RPC.
--
-- IMPORTANT: Run AFTER:
--   1. 20261230000100_phase2_schema.sql (already applied via apply_all.sql)
--   2. 20261230000200_phase2_rls.sql    (already applied via apply_all.sql)
--   3. 20261230000300_check_profile_attempt.sql
--
-- This migration is NEW — previously applied migrations are untouched.

-- ============================================================
-- 1. ELECTIVE SLOTS (e.g. Paper 4 in Group 1, Paper 7 in Group 2)
-- ============================================================
create table if not exists public.elective_slots (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  group_number smallint not null check (group_number in (1, 2)),
  paper_number smallint not null check (paper_number >= 1 and paper_number <= 20),
  label text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, paper_number)
);
create index if not exists elective_slots_course_id_idx on public.elective_slots (course_id, group_number, sort_order);

drop trigger if exists set_elective_slots_updated_at on public.elective_slots;
create trigger set_elective_slots_updated_at
  before update on public.elective_slots
  for each row execute function private.set_updated_at();

-- Seed CS Professional elective slots (NOT placeholder paper rows)
insert into public.elective_slots (course_id, group_number, paper_number, label, sort_order)
select c.id, v.group_number, v.paper_number, v.label, v.sort_order
from public.courses c
join (
  values
    (1::smallint, 4::smallint, 'Elective 1', 4),
    (2::smallint, 7::smallint, 'Elective 2', 7)
) as v (group_number, paper_number, label, sort_order) on true
where c.slug = 'professional'
on conflict (course_id, paper_number) do nothing;

-- Remove old placeholder "Elective 1" / "Elective 2" paper rows ONLY if they have 0 chapters
delete from public.papers p
using public.courses c
where p.course_id = c.id
  and c.slug = 'professional'
  and p.slug in ('elective-1', 'elective-2')
  and not exists (select 1 from public.chapters ch where ch.paper_id = p.id);

-- ============================================================
-- 2. EXTEND public.papers WITH STRUCTURED SUBJECT COLUMNS
-- ============================================================
alter table public.papers
  add column if not exists group_number smallint,
  add column if not exists paper_number smallint,
  add column if not exists paper_type text,
  add column if not exists option_number smallint,
  add column if not exists slot_id uuid references public.elective_slots(id) on delete restrict;

-- Backfill existing rows safely
update public.papers p
set
  group_number = coalesce(
    p.group_number,
    case when p.group_name ~ '2' then 2 else 1 end
  )::smallint,
  paper_number = coalesce(
    p.paper_number,
    nullif(regexp_replace(p.code, '[^0-9]', '', 'g'), '')::smallint,
    greatest(1, least(20, p.sort_order))::smallint
  )::smallint,
  paper_type = coalesce(
    p.paper_type,
    case when p.is_elective then 'elective' else 'compulsory' end
  );

-- Link any surviving legacy elective rows to a matching slot before adding NOT NULL checks
update public.papers p
set
  slot_id = s.id,
  option_number = coalesce(p.option_number, 1)
from public.elective_slots s
where p.paper_type = 'elective'
  and p.slot_id is null
  and s.course_id = p.course_id
  and s.group_number = p.group_number;

-- If a legacy row was marked elective with no slot in that course, ensure no constraint violation
update public.papers p
set paper_type = 'compulsory', is_elective = false, option_number = null
where p.paper_type = 'elective' and p.slot_id is null;

-- Normalize generated codes (no "P" prefix: 1, 2, 3, 5, 6 and 4.1, 4.2, 7.1, 7.2)
update public.papers p
set
  group_name = 'Group ' || p.group_number,
  is_elective = (p.paper_type = 'elective'),
  code = case
    when p.paper_type = 'elective' then p.paper_number::text || '.' || p.option_number::text
    else p.paper_number::text
  end;

alter table public.papers
  alter column group_number set not null,
  alter column paper_number set not null,
  alter column paper_type set not null;

alter table public.papers drop constraint if exists papers_group_number_check;
alter table public.papers add constraint papers_group_number_check check (group_number in (1, 2));

alter table public.papers drop constraint if exists papers_paper_number_check;
alter table public.papers add constraint papers_paper_number_check check (paper_number >= 1 and paper_number <= 20);

alter table public.papers drop constraint if exists papers_paper_type_check;
alter table public.papers add constraint papers_paper_type_check check (paper_type in ('compulsory', 'elective'));

alter table public.papers drop constraint if exists papers_option_consistency_check;
alter table public.papers add constraint papers_option_consistency_check check (
  (paper_type = 'compulsory' and option_number is null and slot_id is null)
  or
  (paper_type = 'elective' and option_number is not null and option_number >= 1 and slot_id is not null)
);

-- Unique generated code per course
create unique index if not exists papers_course_code_uidx on public.papers (course_id, code);
create index if not exists papers_slot_id_idx on public.papers (slot_id);

-- Trigger: derive group_number & paper_number from slot for electives, and auto-generate code
create or replace function private.sync_paper_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_slot_group smallint;
  v_slot_paper smallint;
  v_slot_course uuid;
begin
  if new.paper_type = 'elective' then
    if new.slot_id is null then
      raise exception 'Elective paper must belong to an elective slot.'
        using errcode = '22023';
    end if;
    if new.option_number is null or new.option_number < 1 then
      raise exception 'Elective paper requires an option number >= 1.'
        using errcode = '22023';
    end if;

    select s.course_id, s.group_number, s.paper_number
      into v_slot_course, v_slot_group, v_slot_paper
    from public.elective_slots s
    where s.id = new.slot_id;

    if v_slot_course is null then
      raise exception 'Referenced elective slot does not exist.'
        using errcode = '22023';
    end if;
    if v_slot_course <> new.course_id then
      raise exception 'Elective slot belongs to a different course.'
        using errcode = '22023';
    end if;

    -- Always inherit group & paper number directly from the slot
    new.group_number := v_slot_group;
    new.paper_number := v_slot_paper;
    new.code := v_slot_paper::text || '.' || new.option_number::text;
    new.is_elective := true;
  else
    new.slot_id := null;
    new.option_number := null;
    new.code := new.paper_number::text;
    new.is_elective := false;
  end if;

  new.group_name := 'Group ' || new.group_number::text;
  return new;
end;
$$;

drop trigger if exists sync_paper_fields on public.papers;
create trigger sync_paper_fields
  before insert or update on public.papers
  for each row execute function private.sync_paper_fields();

-- ============================================================
-- 3. STUDENT SUBJECT SELECTION TABLES (SELECT-ONLY FOR STUDENTS)
-- ============================================================
create table if not exists public.student_groups (
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_number smallint not null check (group_number in (1, 2)),
  created_at timestamptz not null default now(),
  primary key (user_id, group_number)
);

alter table public.student_papers
  add column if not exists status text not null default 'active',
  add column if not exists removed_reason text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.student_papers drop constraint if exists student_papers_status_check;
alter table public.student_papers add constraint student_papers_status_check
  check (status in ('active', 'removed'));

alter table public.student_papers drop constraint if exists student_papers_removed_reason_check;
alter table public.student_papers add constraint student_papers_removed_reason_check
  check (removed_reason is null or removed_reason in ('exempted', 'already_cleared', 'studying_later'));

alter table public.student_papers drop constraint if exists student_papers_status_reason_check;
alter table public.student_papers add constraint student_papers_status_reason_check check (
  (status = 'active' and removed_reason is null)
  or
  (status = 'removed' and removed_reason is not null)
);

-- Prevent deleting a paper that is referenced by any student_papers row
alter table public.student_papers
  drop constraint if exists student_papers_paper_id_fkey,
  add constraint student_papers_paper_id_fkey
    foreign key (paper_id) references public.papers(id) on delete restrict;

drop trigger if exists set_student_papers_updated_at on public.student_papers;
create trigger set_student_papers_updated_at
  before update on public.student_papers
  for each row execute function private.set_updated_at();

create table if not exists public.student_elective_slots (
  user_id uuid not null references public.profiles(id) on delete cascade,
  slot_id uuid not null references public.elective_slots(id) on delete restrict,
  status text not null check (status in ('selected', 'removed')),
  selected_paper_id uuid references public.papers(id) on delete restrict,
  removed_reason text check (removed_reason is null or removed_reason in ('exempted', 'already_cleared', 'studying_later')),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot_id),
  check (
    (status = 'selected' and selected_paper_id is not null and removed_reason is null)
    or
    (status = 'removed' and selected_paper_id is null and removed_reason is not null)
  )
);
create index if not exists student_elective_slots_paper_idx on public.student_elective_slots (selected_paper_id);

drop trigger if exists set_student_elective_slots_updated_at on public.student_elective_slots;
create trigger set_student_elective_slots_updated_at
  before update on public.student_elective_slots
  for each row execute function private.set_updated_at();

-- ============================================================
-- 4. RLS & STRICT LEAST-PRIVILEGE GRANTS
-- ============================================================
alter table public.elective_slots enable row level security;
alter table public.student_groups enable row level security;
alter table public.student_elective_slots enable row level security;

revoke all on public.elective_slots, public.student_groups, public.student_elective_slots
  from public, anon, authenticated;

-- Explicit service_role grants (for backend/test scripts)
grant select, insert, update, delete on public.elective_slots,
  public.student_groups, public.student_elective_slots to service_role;

-- elective_slots: public read when parent course is published; admin writes
grant select on public.elective_slots to anon, authenticated;
grant insert, update, delete on public.elective_slots to authenticated;

drop policy if exists elective_slots_public_read on public.elective_slots;
create policy elective_slots_public_read on public.elective_slots
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1 from public.courses c
      where c.id = elective_slots.course_id and c.published = true
    )
  );

drop policy if exists elective_slots_admin_insert on public.elective_slots;
create policy elective_slots_admin_insert on public.elective_slots
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists elective_slots_admin_update on public.elective_slots;
create policy elective_slots_admin_update on public.elective_slots
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists elective_slots_admin_delete on public.elective_slots;
create policy elective_slots_admin_delete on public.elective_slots
  for delete to authenticated
  using ((select private.is_admin()));

-- STUDENTS GET SELECT ONLY on student_papers, student_groups, student_elective_slots.
-- All writes go through public.save_student_subjects() SECURITY DEFINER RPC.
revoke insert, update, delete on public.student_papers from public, anon, authenticated;
grant select on public.student_papers to authenticated;
grant select on public.student_groups to authenticated;
grant select on public.student_elective_slots to authenticated;

-- Drop old direct-write student_papers policies
drop policy if exists student_papers_insert_own on public.student_papers;
drop policy if exists student_papers_update_own on public.student_papers;
drop policy if exists student_papers_delete_own on public.student_papers;

drop policy if exists student_papers_select_own on public.student_papers;
create policy student_papers_select_own on public.student_papers
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

drop policy if exists student_groups_select_own on public.student_groups;
create policy student_groups_select_own on public.student_groups
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

drop policy if exists student_elective_slots_select_own on public.student_elective_slots;
create policy student_elective_slots_select_own on public.student_elective_slots
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- Block direct student updates of course_id, attempt_id, daily_hours, onboarding_completed, and role!
-- Only full_name can be updated directly (all plan fields go through save_student_subjects RPC).
revoke update on public.profiles from public, anon, authenticated;
grant update (full_name, updated_at) on public.profiles to authenticated;

-- ============================================================
-- 5. ATOMIC SECURITY DEFINER RPC: save_student_subjects
-- ============================================================
-- Uses auth.uid() exclusively (never accepts a user_id parameter from the client).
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

  -- Keep check: exam attempt must be published and belong to p_course_id
  if p_attempt_id is not null and not exists (
    select 1 from public.attempts a
    where a.id = p_attempt_id
      and a.course_id = p_course_id
      and a.published = true
  ) then
    raise exception 'Invalid exam attempt for this course.' using errcode = '22023';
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

  -- Enforce & save each elective slot belonging to selected groups (only if slot has published options OR student provided a choice/reason)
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
      -- Only require a choice if the slot currently has at least one published option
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

-- Safe helper so a student sees if any of THEIR OWN selected elective papers was later unpublished
-- (never exposes unpublished paper titles or other students' data).
create or replace function public.get_my_unpublished_elective_slots()
returns table (slot_id uuid, slot_label text, group_number smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.label, s.group_number
  from public.student_elective_slots ses
  join public.elective_slots s on s.id = ses.slot_id
  join public.papers p on p.id = ses.selected_paper_id
  where ses.user_id = (select auth.uid())
    and ses.status = 'selected'
    and p.published = false;
$$;

revoke execute on function public.get_my_unpublished_elective_slots() from public, anon;
grant execute on function public.get_my_unpublished_elective_slots() to authenticated;

-- ============================================================
-- 6. ATOMIC ADMIN REORDER RPC (prevents partial-swap race bugs)
-- ============================================================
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

  if p_table not in ('courses', 'papers', 'chapters', 'lectures', 'notes') then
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
