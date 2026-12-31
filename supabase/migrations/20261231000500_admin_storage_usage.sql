-- Phase 6 Migration: Project-wide Storage usage RPC for Admin (counts ALL buckets).
-- Run AFTER 20261231000400_course_has_groups.sql.
-- Previously applied migrations are NOT edited.

create or replace function public.admin_storage_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total_bytes bigint := 0;
  v_total_files bigint := 0;
  v_linked_bytes bigint := 0;
  v_linked_files bigint := 0;
  v_orphan_bytes bigint := 0;
  v_orphan_files bigint := 0;
  v_buckets jsonb := '[]'::jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  -- Sum across ALL buckets in the project (the 1 GB free-tier limit applies project-wide).
  select
    coalesce(sum(coalesce(nullif(o.metadata ->> 'size', '')::bigint, 0)), 0),
    count(*)
    into v_total_bytes, v_total_files
  from storage.objects o;

  -- Per-bucket breakdown for transparency.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bucket_id', t.bucket_id,
        'bytes', t.bytes,
        'files', t.files
      )
      order by t.bytes desc, t.bucket_id
    ),
    '[]'::jsonb
  )
    into v_buckets
  from (
    select
      o.bucket_id,
      coalesce(sum(coalesce(nullif(o.metadata ->> 'size', '')::bigint, 0)), 0) as bytes,
      count(*) as files
    from storage.objects o
    group by o.bucket_id
  ) t;

  -- Linked vs orphan breakdown inside submission-files specifically.
  select
    coalesce(sum(case when s.id is not null then coalesce(nullif(o.metadata ->> 'size', '')::bigint, 0) else 0 end), 0),
    count(*) filter (where s.id is not null),
    coalesce(sum(case when s.id is null then coalesce(nullif(o.metadata ->> 'size', '')::bigint, 0) else 0 end), 0),
    count(*) filter (where s.id is null)
    into v_linked_bytes, v_linked_files, v_orphan_bytes, v_orphan_files
  from storage.objects o
  left join public.submissions s on s.file_path = o.name
  where o.bucket_id = 'submission-files';

  return jsonb_build_object(
    'total_bytes', v_total_bytes,
    'total_files', v_total_files,
    'linked_bytes', v_linked_bytes,
    'linked_files', v_linked_files,
    'orphan_bytes', v_orphan_bytes,
    'orphan_files', v_orphan_files,
    'buckets', v_buckets
  );
end;
$$;

revoke execute on function public.admin_storage_usage() from public, anon;
grant execute on function public.admin_storage_usage() to authenticated;
