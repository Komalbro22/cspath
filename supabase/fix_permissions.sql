-- Run this quick patch in Supabase SQL Editor on project sfmmyuzmxzwszkglwlkp.
-- Fixes `permission denied for function is_admin` for anon/public course reads
-- and restores service_role grants removed by `revoke all ... from public`.

grant usage on schema private to anon, authenticated, service_role;
grant execute on function private.is_admin() to anon, authenticated, service_role;

grant select, insert, update, delete on public.courses, public.attempts,
  public.papers, public.chapters, public.lectures, public.notes,
  public.profiles, public.student_papers to service_role;
