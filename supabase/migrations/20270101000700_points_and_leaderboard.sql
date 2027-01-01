-- Community Contributions PR B: Points Ledger, Badges & Public Leaderboard
--
-- Design rules:
--   1. public.contributor_points is an append-only LEDGER (never just a counter).
--   2. Point values:
--        - Approved lecture suggestion:       +10
--        - Approved notes/questions (pdf/link): +20
--        - First approved contribution bonus: +5 (once per user)
--        - Helpful report (admin confirms):   +5
--        - Removed for abuse: negative entry (-10 lecture, -20 note/link)
--   3. NO points for self-approval or self-reports.
--   4. Public leaderboard reads ONLY display_name (never email/PII), points,
--      approved_count, and badge tier via security-definer RPC + safe views.
--   5. Badge tiers: Bronze 50, Silver 150, Gold 400, Platinum 1000.
--
-- Idempotent: safe to re-run.

-- 1. Append-only contributor_points ledger
create table if not exists public.contributor_points (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  points integer not null check (points <> 0),
  reason text not null check (char_length(trim(reason)) between 3 and 80),
  ref_id text,
  created_at timestamptz not null default now()
);

create index if not exists contributor_points_user_idx
  on public.contributor_points (user_id, created_at desc);

create index if not exists contributor_points_created_idx
  on public.contributor_points (created_at desc);

-- Prevent duplicate positive awards for the same (user_id, reason, ref_id)
create unique index if not exists contributor_points_unique_positive_award_idx
  on public.contributor_points (user_id, reason, ref_id)
  where points > 0 and ref_id is not null;

-- Prevent duplicate first-contribution bonus
create unique index if not exists contributor_points_unique_first_bonus_idx
  on public.contributor_points (user_id)
  where reason = 'first_approved_bonus';

alter table public.contributor_points enable row level security;
revoke all on public.contributor_points from public, anon, authenticated;
grant select on public.contributor_points to authenticated;
grant select, insert on public.contributor_points to service_role;

drop policy if exists contributor_points_select_own_or_admin on public.contributor_points;
create policy contributor_points_select_own_or_admin on public.contributor_points
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- Helper: badge label from points
create or replace function private.badge_for_points(p_points bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_points, 0) >= 1000 then 'platinum'
    when coalesce(p_points, 0) >= 400 then 'gold'
    when coalesce(p_points, 0) >= 150 then 'silver'
    when coalesce(p_points, 0) >= 50 then 'bronze'
    else 'none'
  end;
$$;
revoke all on function private.badge_for_points(bigint) from public;

-- Helper: safe append to ledger (ignores duplicate positive award cleanly)
create or replace function private.award_contributor_points(
  p_user_id uuid,
  p_points integer,
  p_reason text,
  p_ref_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_points = 0 then
    return;
  end if;

  insert into public.contributor_points (user_id, points, reason, ref_id)
  values (p_user_id, p_points, left(trim(p_reason), 80), p_ref_id)
  on conflict do nothing;
end;
$$;
revoke all on function private.award_contributor_points(uuid, integer, text, text) from public, anon, authenticated;

-- 2. Upgrade admin_review_submission to award points on first-time approval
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
  v_admin_id uuid := (select auth.uid());
  v_reason text := left(trim(coalesce(p_reason, '')), 400);
  v_sub record;
  v_submitter_name text;
  v_new_lecture_id uuid;
  v_next_sort integer;
  v_was_approved boolean;
  v_base_points integer;
  v_award_reason text;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject.' using errcode = '22023';
  end if;

  if p_decision = 'reject' and length(v_reason) < 3 then
    raise exception 'Please enter a rejection reason.' using errcode = '22023';
  end if;

  select * into v_sub
  from public.submissions
  where id = p_submission_id;

  if v_sub.id is null then
    raise exception 'Submission not found.' using errcode = '22023';
  end if;

  if p_decision = 'approve' and v_sub.user_id = v_admin_id then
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
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    updated_at = now()
  where id = p_submission_id;

  -- Award ledger points on FIRST approval only (never self-approval)
  if p_decision = 'approve' and not v_was_approved and v_sub.user_id <> v_admin_id then
    if v_sub.kind = 'lecture' then
      v_base_points := 10;
      v_award_reason := 'approved_lecture';
    else
      v_base_points := 20;
      v_award_reason := 'approved_notes';
    end if;

    perform private.award_contributor_points(
      v_sub.user_id,
      v_base_points,
      v_award_reason,
      p_submission_id::text
    );

    -- First approved contribution bonus (+5, enforced unique by index)
    perform private.award_contributor_points(
      v_sub.user_id,
      5,
      'first_approved_bonus',
      p_submission_id::text
    );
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

-- 3. Upgrade admin_resolve_report: optional helpful-report bonus (+5) + abuse revocation
-- Drop old 3-arg signature only if needed? Keep backward-compatible default 4th param!
drop function if exists public.admin_resolve_report(uuid, text, text);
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
  v_admin_id uuid := (select auth.uid());
  v_note text := left(trim(coalesce(p_note, '')), 400);
  v_rep record;
  v_sub record;
  v_lec record;
  v_other_open_copyright boolean := false;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_resolution not in ('keep', 'remove') then
    raise exception 'Resolution must be keep or remove.' using errcode = '22023';
  end if;

  select * into v_rep from public.reports where id = p_report_id;
  if v_rep.id is null then
    raise exception 'Report not found.' using errcode = '22023';
  end if;

  if v_rep.reporter_id = v_admin_id then
    -- Keep existing behavior safe; admins never earn self-report points
    p_helpful_report := false;
  end if;

  update public.reports
  set
    status = case when p_resolution = 'keep' then 'resolved_kept' else 'resolved_removed' end,
    resolution_note = nullif(v_note, ''),
    resolved_by = v_admin_id,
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
    -- Remove item from public view + revoke awarded points via negative ledger entry
    if v_rep.item_type = 'note' then
      update public.notes set published = false, hidden_by_report = false where id = v_rep.item_id;
    elsif v_rep.item_type = 'lecture' then
      select id, suggested_by_user_id into v_lec from public.lectures where id = v_rep.item_id;
      update public.lectures set published = false, hidden_by_report = false where id = v_rep.item_id;
      if v_lec.suggested_by_user_id is not null then
        perform private.award_contributor_points(
          v_lec.suggested_by_user_id,
          -10,
          'revoked_removed_content',
          v_rep.item_id::text
        );
      end if;
    else
      select id, user_id, kind, status into v_sub from public.submissions where id = v_rep.item_id;
      update public.submissions
      set
        status = 'rejected',
        rejection_reason = coalesce(nullif(v_note, ''), 'Removed after report review.'),
        reviewed_by = v_admin_id,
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

    -- Award +5 helpful report bonus if admin confirmed helpful
    if coalesce(p_helpful_report, false) and v_rep.reporter_id is not null and v_rep.reporter_id <> v_admin_id then
      perform private.award_contributor_points(
        v_rep.reporter_id,
        5,
        'helpful_report',
        p_report_id::text
      );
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

-- 4. Public-safe leaderboard RPC (NO emails, NO PII — display_name, points, approved_count, badge)
create or replace function public.get_contributors_leaderboard(
  p_period text default 'all_time'
)
returns table (
  rank bigint,
  user_id uuid,
  display_name text,
  points bigint,
  approved_count bigint,
  badge text,
  role text
)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select case
      when p_period = 'month' then date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
      else '1970-01-01'::timestamptz
    end as since_at,
    case when p_period = 'month' then 10 else 50 end as max_rows
  ),
  pts as (
    select
      cp.user_id,
      coalesce(sum(cp.points), 0)::bigint as total_points
    from public.contributor_points cp, bounds b
    where cp.created_at >= b.since_at
    group by cp.user_id
    having coalesce(sum(cp.points), 0) > 0
  ),
  appr as (
    select
      s.user_id,
      count(*)::bigint as approved_cnt
    from public.submissions s, bounds b
    where s.status = 'approved'
      and coalesce(s.reviewed_at, s.created_at) >= b.since_at
    group by s.user_id
  ),
  joined as (
    select
      pts.user_id,
      coalesce(nullif(trim(p.full_name), ''), 'CS Student') as display_name,
      pts.total_points as points,
      coalesce(appr.approved_cnt, 0)::bigint as approved_count,
      private.badge_for_points(pts.total_points) as badge,
      coalesce(p.role, 'student') as role
    from pts
    left join public.profiles p on p.id = pts.user_id
    left join appr on appr.user_id = pts.user_id
    where coalesce(p.is_blocked, false) = false
  )
  select
    row_number() over (order by j.points desc, j.approved_count desc, j.display_name asc) as rank,
    j.user_id,
    j.display_name,
    j.points,
    j.approved_count,
    j.badge,
    j.role
  from joined j, bounds b
  order by j.points desc, j.approved_count desc, j.display_name asc
  limit (select max_rows from bounds);
$$;
revoke all on function public.get_contributors_leaderboard(text) from public;
grant execute on function public.get_contributors_leaderboard(text) to anon, authenticated, service_role;

-- Safe convenience views backed by the aggregate RPC (zero PII / emails)
create or replace view public.contributors_all_time as
  select * from public.get_contributors_leaderboard('all_time');

create or replace view public.contributors_monthly as
  select * from public.get_contributors_leaderboard('month');

grant select on public.contributors_all_time to anon, authenticated, service_role;
grant select on public.contributors_monthly to anon, authenticated, service_role;

-- 5. Authenticated caller's own contributor stats (points, rank, badge, approved count)
create or replace function public.get_my_contributor_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_points bigint := 0;
  v_approved bigint := 0;
  v_rank bigint := null;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select coalesce(sum(points), 0)::bigint
    into v_points
  from public.contributor_points
  where user_id = v_uid;

  select count(*)::bigint
    into v_approved
  from public.submissions
  where user_id = v_uid and status = 'approved';

  if v_points > 0 then
    with totals as (
      select user_id, sum(points)::bigint as tp
      from public.contributor_points
      group by user_id
      having sum(points) > 0
    ),
    ranked as (
      select user_id, row_number() over (order by tp desc) as rk
      from totals
    )
    select rk into v_rank from ranked where user_id = v_uid;
  end if;

  return jsonb_build_object(
    'points', v_points,
    'approved_count', v_approved,
    'rank', v_rank,
    'badge', private.badge_for_points(v_points)
  );
end;
$$;
revoke all on function public.get_my_contributor_stats() from public, anon;
grant execute on function public.get_my_contributor_stats() to authenticated, service_role;
