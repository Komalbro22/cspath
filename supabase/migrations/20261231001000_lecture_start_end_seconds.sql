-- Allow YouTube lectures to specify optional start and end timestamps (in seconds),
-- e.g. clipping a single chapter out of a multi-hour marathon video.
-- When only start_seconds is set, playback continues until the end of the video.
-- Idempotent: safe to re-run.

alter table public.lectures
  add column if not exists start_seconds integer check (start_seconds is null or start_seconds >= 0),
  add column if not exists end_seconds integer check (end_seconds is null or end_seconds > 0);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'lectures_time_range_check'
      and conrelid = 'public.lectures'::regclass
  ) then
    alter table public.lectures
      add constraint lectures_time_range_check
      check (end_seconds is null or start_seconds is null or end_seconds > start_seconds);
  end if;
end;
$$;
