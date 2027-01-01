-- Community Contributions PR C: Role Ladder, Scoped Moderator Permissions & Admin Role Management
--
-- Role ladder:
--   student         -> default on signup
--   contributor     -> auto-granted after 1 approved submission
--   top_contributor -> auto-granted at Gold badge (400 pts) OR Top 10 monthly (early_access = true, 10/day limit)
--   moderator       -> manual admin grant ONLY (scoped to submissions/reports ONLY; NO emails, NO users, NO API keys, NO settings)
--   admin           -> manual SQL ONLY (never auto-granted, never changed via UI)
--
-- Idempotent: safe to re-run.

-- 1. Expand profiles.role constraint & add early_access flag
do $$
declare
  v_con text;
begin
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.profiles'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%role%';

  if v_con is not null then
    execute format('alter table public.profiles drop constraint %I', v_con);
  end if;
end $$;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('student', 'contributor', 'top_contributor', 'moderator', 'admin'));

alter table public.profiles
  add column if not exists early_access boolean not null default false;

-- 2. Scoped moderator/admin helper (never grants full admin rights to moderators!)
create or replace function private.is_moderator_or_admin()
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
      and role in ('moderator', 'admin')
      and is_blocked = false
  );
$$;
revoke execute on function private.is_moderator_or_admin() from public;
grant execute on function private.is_moderator_or_admin() to anon, authenticated, service_role;

-- 3. Automatic role promotion helper (student -> contributor -> top_contributor).
--    NEVER touches moderator or admin accounts.
create or replace function private.sync_contributor_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_approved bigint := 0;
  v_points bigint := 0;
  v_in_top10_month boolean := false;
begin
  if p_user_id is null then
    return;
  end if;

  select role into v_role
  from public.profiles
  where id = p_user_id;

  if v_role is null or v_role in ('moderator', 'admin') then
    return;
  end if;

  select count(*)::bigint into v_approved
  from public.submissions
  where user_id = p_user_id and status = 'approved';

  select coalesce(sum(points), 0)::bigint into v_points
  from public.contributor_points
  where user_id = p_user_id;

  select exists (
    select 1
    from public.get_contributors_leaderboard('month') lb
    where lb.user_id = p_user_id
  ) into v_in_top10_month;

  if v_points >= 400 or v_in_top10_month then
    update public.profiles
    set role = 'top_contributor', early_access = true, updated_at = now()
    where id = p_user_id and role in ('student', 'contributor');
  elsif v_approved >= 1 then
    update public.profiles
    set role = 'contributor', updated_at = now()
    where id = p_user_id and role = 'student';
  end if;
end;
$$;
revoke all on function private.sync_contributor_role(uuid) from public, anon, authenticated;

-- 4. Update RLS policies on submissions & reports so moderators can read review queues ONLY
drop policy if exists submissions_select_own_or_admin on public.submissions;
create policy submissions_select_own_or_admin on public.submissions
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    or (select private.is_moderator_or_admin())
  );

drop policy if exists reports_select_own_or_admin on public.reports;
create policy reports_select_own_or_admin on public.reports
  for select to authenticated
  using (
    (select auth.uid()) = reporter_id
    or (select private.is_moderator_or_admin())
  );

-- 5. Update queue RPCs for moderators (masks emails when caller is NOT full admin!)
create or replace function public.admin_list_submissions(
  p_status text default 'pending',
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean := (select private.is_admin());
  v_status text := coalesce(nullif(trim(p_status), ''), 'pending');
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(50, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_size;
  v_total bigint;
  v_items jsonb;
begin
  if not (select private.is_moderator_or_admin()) then
    raise exception 'Moderator or admin access required.' using errcode = '42501';
  end if;

  if v_status not in ('all', 'pending', 'approved', 'rejected', 'hidden') then
    v_status := 'pending';
  end if;

  select count(*) into v_total
  from public.submissions s
  where v_status = 'all' or s.status = v_status;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
    into v_items
  from (
    select
      s.id,
      s.user_id,
      coalesce(nullif(trim(p.full_name), ''), 'CS Student') as contributor_name,
      case when v_is_admin then u.email::text else null end as contributor_email,
      s.chapter_id,
      ch.title as chapter_title,
      pa.code as paper_code,
      pa.title as paper_title,
      c.short_name as course_name,
      s.kind,
      s.title,
      s.source_url,
      s.file_path,
      s.original_filename,
      s.file_size_bytes,
      s.youtube_id,
      s.faculty_name,
      s.reason_note,
      s.attempt_tag,
      s.flagged_spam,
      s.created_lecture_id,
      s.ownership_confirmed,
      s.source_attribution,
      s.status,
      s.auto_hide_disabled,
      s.rejection_reason,
      s.reviewed_at,
      s.created_at
    from public.submissions s
    join public.chapters ch on ch.id = s.chapter_id
    join public.papers pa on pa.id = ch.paper_id
    join public.courses c on c.id = pa.course_id
    left join public.profiles p on p.id = s.user_id
    left join auth.users u on u.id = s.user_id
    where v_status = 'all' or s.status = v_status
    order by s.flagged_spam asc, s.created_at desc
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
revoke execute on function public.admin_list_submissions(text, integer, integer) from public, anon;
grant execute on function public.admin_list_submissions(text, integer, integer) to authenticated;

create or replace function public.admin_review_submission(
  p_submission_id uuid,
  p_decision text,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer_id uuid := (select auth.uid());
  v_reason text := left(trim(coalesce(p_reason, '')), 400);
  v_sub record;
  v_submitter_name text;
  v_new_lecture_id uuid;
  v_next_sort integer;
  v_was_approved boolean;
  v_base_points integer;
  v_award_reason text;
begin
  if not (select private.is_moderator_or_admin()) then
    raise exception 'Moderator or admin access required.' using errcode = '42501';
  end if;

  if p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject.' using errcode = '22023';
  end if;

  if p_decision = 'reject' and length(v_reason) < 3 then
    raise exception 'Please enter a rejection reason.' using errcode = '22023';
  end if;

  select * into v_sub from public.submissions where id = p_submission_id;
  if v_sub.id is null then
    raise exception 'Submission not found.' using errcode = '22023';
  end if;

  -- Block self-approval for BOTH moderators and admins
  if p_decision = 'approve' and v_sub.user_id = v_reviewer_id then
    raise exception 'You cannot approve your own submission.' using errcode = '42501';
  end if;

  v_was_approved := (v_sub.status = 'approved');
  v_new_lecture_id := v_sub.created_lecture_id;

  if p_decision = 'approve' and v_sub.kind = 'lecture' and v_new_lecture_id is null then
    select coalesce(nullif(trim(p.full_name), ''), 'CS Student')
      into v_submitter_name
    from public.profiles p
    where p.id = v_sub.user_id;

    select coalesce(max(sort_order), 0) + 1
      into v_next_sort
    from public.lectures
    where chapter_id = v_sub.chapter_id;

    insert into public.lectures (
      chapter_id,
      title,
      youtube_id,
      faculty,
      sort_order,
      published,
      suggested_by_user_id,
      suggested_by_name
    ) values (
      v_sub.chapter_id,
      v_sub.title,
      v_sub.youtube_id,
      v_sub.faculty_name,
      v_next_sort,
      true,
      v_sub.user_id,
      coalesce(v_submitter_name, 'CS Student')
    )
    returning id into v_new_lecture_id;
  end if;

  update public.submissions
  set
    status = case when p_decision = 'approve' then 'approved' else 'rejected' end,
    rejection_reason = case when p_decision = 'reject' then v_reason else null end,
    created_lecture_id = v_new_lecture_id,
    reviewed_by = v_reviewer_id,
    reviewed_at = now(),
    updated_at = now()
  where id = p_submission_id;

  if p_decision = 'approve' and not v_was_approved and v_sub.user_id <> v_reviewer_id then
    if v_sub.kind = 'lecture' then
      v_base_points := 10;
      v_award_reason := 'approved_lecture';
    else
      v_base_points := 20;
      v_award_reason := 'approved_notes';
    end if;

    perform private.award_contributor_points(v_sub.user_id, v_base_points, v_award_reason, p_submission_id::text);
    perform private.award_contributor_points(v_sub.user_id, 5, 'first_approved_bonus', p_submission_id::text);
    perform private.sync_contributor_role(v_sub.user_id);
  end if;

  perform private.write_admin_log(
    case when p_decision = 'approve' then 'approve_submission' else 'reject_submission' end,
    'submission',
    p_submission_id::text,
    format(
      '%s %s submission "%s"%s',
      case when p_decision = 'approve' then 'Approved' else 'Rejected' end,
      v_sub.kind,
      v_sub.title,
      case when p_decision = 'reject' then format(' (reason: %s)', v_reason) else '' end
    ),
    jsonb_build_object(
      'decision', p_decision,
      'kind', v_sub.kind,
      'reason', nullif(v_reason, ''),
      'created_lecture_id', v_new_lecture_id
    )
  );
end;
$$;
revoke execute on function public.admin_review_submission(uuid, text, text) from public, anon;
grant execute on function public.admin_review_submission(uuid, text, text) to authenticated;

create or replace function public.admin_list_reports(
  p_status text default 'open',
  p_kind text default 'all',
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean := (select private.is_admin());
  v_status text := coalesce(nullif(trim(p_status), ''), 'open');
  v_kind text := coalesce(nullif(trim(p_kind), ''), 'all');
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(50, coalesce(p_page_size, 25)));
  v_offset integer := (v_page - 1) * v_size;
  v_total bigint;
  v_items jsonb;
begin
  if not (select private.is_moderator_or_admin()) then
    raise exception 'Moderator or admin access required.' using errcode = '42501';
  end if;

  if v_status not in ('all', 'open', 'resolved_kept', 'resolved_removed') then
    v_status := 'open';
  end if;
  if v_kind not in ('all', 'copyright', 'error', 'spam', 'other') then
    v_kind := 'all';
  end if;

  select count(*) into v_total
  from public.reports r
  where (v_status = 'all' or r.status = v_status)
    and (v_kind = 'all' or r.kind = v_kind);

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
    into v_items
  from (
    select
      r.id,
      r.item_type,
      r.item_id,
      r.kind,
      r.details,
      r.status,
      r.resolution_note,
      r.resolved_at,
      r.created_at,
      coalesce(nullif(trim(p.full_name), ''), 'CS Student') as reporter_label,
      case when v_is_admin then u.email::text else null end as reporter_email,
      case
        when r.item_type = 'note' then (select n.title from public.notes n where n.id = r.item_id)
        when r.item_type = 'lecture' then (select l.title from public.lectures l where l.id = r.item_id)
        else (select s.title from public.submissions s where s.id = r.item_id)
      end as item_title,
      case
        when r.item_type = 'note' then (select n.chapter_id from public.notes n where n.id = r.item_id)
        when r.item_type = 'lecture' then (select l.chapter_id from public.lectures l where l.id = r.item_id)
        else (select s.chapter_id from public.submissions s where s.id = r.item_id)
      end as chapter_id,
      case
        when r.item_type = 'note' then coalesce((select n.hidden_by_report from public.notes n where n.id = r.item_id), false)
        when r.item_type = 'lecture' then coalesce((select l.hidden_by_report from public.lectures l where l.id = r.item_id), false)
        else coalesce((select s.status = 'hidden' from public.submissions s where s.id = r.item_id), false)
      end as is_hidden,
      case
        when r.item_type = 'note' then coalesce((select n.auto_hide_disabled from public.notes n where n.id = r.item_id), false)
        when r.item_type = 'lecture' then coalesce((select l.auto_hide_disabled from public.lectures l where l.id = r.item_id), false)
        else coalesce((select s.auto_hide_disabled from public.submissions s where s.id = r.item_id), false)
      end as auto_hide_disabled
    from public.reports r
    left join public.profiles p on p.id = r.reporter_id
    left join auth.users u on u.id = r.reporter_id
    where (v_status = 'all' or r.status = v_status)
      and (v_kind = 'all' or r.kind = v_kind)
    order by r.created_at desc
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
revoke execute on function public.admin_list_reports(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_reports(text, text, integer, integer) to authenticated;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_resolution text,
  p_note text default '',
  p_helpful_report boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer_id uuid := (select auth.uid());
  v_is_admin boolean := (select private.is_admin());
  v_note text := left(trim(coalesce(p_note, '')), 400);
  v_rep record;
  v_sub record;
  v_lec record;
  v_other_open_copyright boolean := false;
begin
  if not (select private.is_moderator_or_admin()) then
    raise exception 'Moderator or admin access required.' using errcode = '42501';
  end if;

  if p_resolution not in ('keep', 'remove') then
    raise exception 'Resolution must be keep or remove.' using errcode = '22023';
  end if;

  select * into v_rep from public.reports where id = p_report_id;
  if v_rep.id is null then
    raise exception 'Report not found.' using errcode = '22023';
  end if;

  -- Moderators cannot resolve their own report
  if not v_is_admin and v_rep.reporter_id = v_reviewer_id then
    raise exception 'You cannot resolve a report you submitted.' using errcode = '42501';
  end if;

  if v_rep.reporter_id = v_reviewer_id then
    p_helpful_report := false;
  end if;

  update public.reports
  set
    status = case when p_resolution = 'keep' then 'resolved_kept' else 'resolved_removed' end,
    resolution_note = nullif(v_note, ''),
    resolved_by = v_reviewer_id,
    resolved_at = now()
  where id = p_report_id;

  select exists (
    select 1 from public.reports r
    where r.item_type = v_rep.item_type
      and r.item_id = v_rep.item_id
      and r.kind = 'copyright'
      and r.status = 'open'
      and r.id <> p_report_id
  ) into v_other_open_copyright;

  if p_resolution = 'keep' then
    if v_rep.item_type = 'note' then
      update public.notes
      set
        auto_hide_disabled = true,
        hidden_by_report = case when v_other_open_copyright then true else false end
      where id = v_rep.item_id;
    elsif v_rep.item_type = 'lecture' then
      update public.lectures
      set
        auto_hide_disabled = true,
        hidden_by_report = case when v_other_open_copyright then true else false end
      where id = v_rep.item_id;
    else
      update public.submissions
      set
        auto_hide_disabled = true,
        status = case
          when status = 'hidden' and not v_other_open_copyright then 'approved'
          else status
        end
      where id = v_rep.item_id;
    end if;
  else
    if v_rep.item_type = 'note' then
      update public.notes set published = false, hidden_by_report = false where id = v_rep.item_id;
    elsif v_rep.item_type = 'lecture' then
      select id, suggested_by_user_id into v_lec from public.lectures where id = v_rep.item_id;
      update public.lectures set published = false, hidden_by_report = false where id = v_rep.item_id;
      if v_lec.suggested_by_user_id is not null then
        perform private.award_contributor_points(v_lec.suggested_by_user_id, -10, 'revoked_removed_content', v_rep.item_id::text);
      end if;
    else
      select id, user_id, kind, status into v_sub from public.submissions where id = v_rep.item_id;
      update public.submissions
      set
        status = 'rejected',
        rejection_reason = coalesce(nullif(v_note, ''), 'Removed after report review.'),
        reviewed_by = v_reviewer_id,
        reviewed_at = now()
      where id = v_rep.item_id;
      if v_sub.id is not null and v_sub.status in ('approved', 'hidden') then
        perform private.award_contributor_points(
          v_sub.user_id,
          case when v_sub.kind = 'lecture' then -10 else -20 end,
          'revoked_removed_content',
          v_sub.id::text
        );
      end if;
    end if;

    if coalesce(p_helpful_report, false) and v_rep.reporter_id is not null and v_rep.reporter_id <> v_reviewer_id then
      perform private.award_contributor_points(v_rep.reporter_id, 5, 'helpful_report', p_report_id::text);
      perform private.sync_contributor_role(v_rep.reporter_id);
    end if;
  end if;

  perform private.write_admin_log(
    case when p_resolution = 'keep' then 'resolve_report_keep' else 'resolve_report_remove' end,
    v_rep.item_type,
    v_rep.item_id::text,
    format(
      'Resolved %s report on %s: %s%s',
      v_rep.kind,
      v_rep.item_type,
      case when p_resolution = 'keep' then 'kept & auto-hide locked' else 'removed' end,
      case when v_note <> '' then format(' (%s)', v_note) else '' end
    ),
    jsonb_build_object(
      'report_id', p_report_id,
      'resolution', p_resolution,
      'helpful_report', coalesce(p_helpful_report, false),
      'note', nullif(v_note, '')
    )
  );
end;
$$;
revoke execute on function public.admin_resolve_report(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text, text, boolean) to authenticated;

-- 6. Admin-ONLY role management RPC (NEVER assigns or revokes 'admin')
create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_new_role text,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
  v_old_role text;
  v_name text;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_new_role not in ('student', 'contributor', 'top_contributor', 'moderator') then
    raise exception 'Allowed roles: student, contributor, top_contributor, moderator. Admin role can only be changed via SQL.'
      using errcode = '22023';
  end if;

  select role, coalesce(nullif(trim(full_name), ''), p_user_id::text)
    into v_old_role, v_name
  from public.profiles
  where id = p_user_id;

  if v_old_role is null then
    raise exception 'User profile not found.' using errcode = '22023';
  end if;

  if v_old_role = 'admin' then
    raise exception 'Admin accounts cannot be modified from the UI.' using errcode = '42501';
  end if;

  update public.profiles
  set
    role = p_new_role,
    early_access = case
      when p_new_role in ('top_contributor', 'moderator') then true
      else false
    end,
    updated_at = now()
  where id = p_user_id;

  perform private.write_admin_log(
    'set_user_role',
    'user',
    p_user_id::text,
    format(
      'Changed role for %s from %s to %s%s',
      v_name,
      v_old_role,
      p_new_role,
      case when v_reason <> '' then format(' (%s)', v_reason) else '' end
    ),
    jsonb_build_object(
      'old_role', v_old_role,
      'new_role', p_new_role,
      'reason', nullif(v_reason, '')
    )
  );
end;
$$;
revoke execute on function public.admin_set_user_role(uuid, text, text) from public, anon;
grant execute on function public.admin_set_user_role(uuid, text, text) to authenticated;

-- 7. Update admin_list_users & admin_get_user_detail to include contributor/moderator roles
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

  if v_filter not in ('all', 'new_7d', 'active_7d', 'active_30d', 'blocked', 'onboarded', 'not_onboarded', 'contributors', 'top_contributors', 'moderators', 'admins') then
    v_filter := 'all';
  end if;

  with enriched as (
    select
      p.id,
      p.full_name,
      u.email::text as email,
      p.role,
      p.early_access,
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
        (v_filter = 'all' and p.role <> 'admin')
        or (v_filter = 'new_7d' and p.role <> 'admin' and p.created_at >= now() - interval '7 days')
        or (v_filter = 'active_7d' and p.role <> 'admin' and coalesce(p.last_active_at, u.last_sign_in_at) >= now() - interval '7 days')
        or (v_filter = 'active_30d' and p.role <> 'admin' and coalesce(p.last_active_at, u.last_sign_in_at) >= now() - interval '30 days')
        or (v_filter = 'blocked' and p.is_blocked = true)
        or (v_filter = 'onboarded' and p.role <> 'admin' and p.onboarding_completed = true)
        or (v_filter = 'not_onboarded' and p.role <> 'admin' and p.onboarding_completed = false)
        or (v_filter = 'contributors' and p.role = 'contributor')
        or (v_filter = 'top_contributors' and p.role = 'top_contributor')
        or (v_filter = 'moderators' and p.role = 'moderator')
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
