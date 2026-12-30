-- Run AFTER apply_all.sql on project sfmmyuzmxzwszkglwlkp.
-- Prevents a student calling the API directly from saving an unpublished attempt,
-- an attempt without a course, or an attempt belonging to another course.

create or replace function private.check_profile_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.attempt_id is not null and (
    new.course_id is null
    or not exists (
      select 1 from public.attempts a
      where a.id = new.attempt_id
        and a.course_id = new.course_id
        and a.published = true
    )
  ) then
    raise exception 'Invalid exam attempt for this course.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists check_profile_attempt on public.profiles;
create trigger check_profile_attempt
  before update on public.profiles
  for each row
  when (new.attempt_id is distinct from old.attempt_id
     or new.course_id is distinct from old.course_id)
  execute function private.check_profile_attempt();
