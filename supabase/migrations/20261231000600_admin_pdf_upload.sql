-- Phase 7 Migration: Direct Admin PDF Upload inside /admin/chapters/[chapterId].
-- Reuses the private `submission-files` bucket and `public.submissions` table so
-- PDFs stay private and are served via short-lived signed URLs with readable names.
-- Run AFTER 20261231000500_admin_storage_usage.sql.

-- 1. Allow unblocked admins to bypass student upload/pending rate caps while keeping
--    strict bucket privacy, UUID.pdf path, MIME type, and 10 MB size checks.
create or replace function private.can_upload_submission_file()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and (
      (select private.is_admin())
      or (
        (select private.is_not_blocked())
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
        ) < 10
      )
    );
$$;
revoke execute on function private.can_upload_submission_file() from public, anon;
grant execute on function private.can_upload_submission_file() to authenticated, service_role;

-- 2. Admin-only RPC to register an uploaded PDF on ANY chapter (draft or published).
--    Still verifies existence, caller ownership, size (<= 10 MB), and application/pdf
--    directly from storage.objects (never trusts client size or MIME type).
create or replace function public.admin_create_pdf_submission(
  p_chapter_id uuid,
  p_title text,
  p_file_path text,
  p_original_filename text default null,
  p_source_attribution text default '',
  p_publish_immediately boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
  v_title text := trim(coalesce(p_title, ''));
  v_source text := trim(coalesce(p_source_attribution, ''));
  v_path text := nullif(trim(coalesce(p_file_path, '')), '');
  v_orig_name text := left(coalesce(nullif(trim(p_original_filename), ''), 'document.pdf'), 180);
  v_obj record;
  v_size bigint;
  v_mime text;
  v_new_id uuid;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if length(v_title) < 3 or length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.chapters where id = p_chapter_id) then
    raise exception 'Chapter not found.' using errcode = '22023';
  end if;

  if v_path is null or v_path !~* ('^' || v_admin_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$') then
    raise exception 'Invalid uploaded file path.' using errcode = '22023';
  end if;

  if exists (select 1 from public.submissions s where s.file_path = v_path) then
    raise exception 'This file path is already linked to a submission.' using errcode = '23505';
  end if;

  select o.id, o.name, o.owner_id, o.owner, o.metadata
    into v_obj
  from storage.objects o
  where o.bucket_id = 'submission-files'
    and o.name = v_path;

  if v_obj.id is null then
    raise exception 'Uploaded file not found in private storage.' using errcode = '22023';
  end if;

  if coalesce(v_obj.owner_id, v_obj.owner::text, '') <> v_admin_id::text then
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

  insert into public.submissions (
    user_id,
    chapter_id,
    kind,
    title,
    file_path,
    original_filename,
    file_size_bytes,
    ownership_confirmed,
    source_attribution,
    status,
    reviewed_by,
    reviewed_at
  )
  values (
    v_admin_id,
    p_chapter_id,
    'pdf',
    v_title,
    v_path,
    v_orig_name,
    v_size,
    true,
    v_source,
    case when coalesce(p_publish_immediately, true) then 'approved' else 'pending' end,
    case when coalesce(p_publish_immediately, true) then v_admin_id else null end,
    case when coalesce(p_publish_immediately, true) then now() else null end
  )
  returning id into v_new_id;

  perform private.write_admin_log(
    'admin_upload_pdf',
    'submission',
    v_new_id::text,
    format('Uploaded PDF "%s" (%s)', v_title, case when coalesce(p_publish_immediately, true) then 'approved' else 'pending' end),
    jsonb_build_object('chapter_id', p_chapter_id, 'size_bytes', v_size)
  );

  return v_new_id;
end;
$$;
revoke execute on function public.admin_create_pdf_submission(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.admin_create_pdf_submission(uuid, text, text, text, text, boolean) to authenticated;
