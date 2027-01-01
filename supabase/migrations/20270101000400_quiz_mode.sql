-- PR 4: Quiz Mode & Mistake Notebook
--
-- Security design:
--   1. public.quiz_questions stores correct_index and explanation_html,
--      but students/anon have ZERO direct SELECT access to this table.
--   2. Students fetch safe quiz items (no correct_index, no explanation_html)
--      via public.get_chapter_quiz_questions(chapter_id, limit).
--   3. Students submit answers via public.submit_quiz_answer(question_id, selected_index),
--      which checks correct_index server-side, logs public.quiz_attempts, and ONLY THEN
--      returns is_correct, correct_index, and explanation_html.
--   4. Students have SELECT-only on their own public.quiz_attempts rows (no direct
--      insert/update/delete, so is_correct can never be forged).
--   5. Mistake notebook reads active mistakes (latest attempt wrong) via
--      public.get_my_mistake_notebook() without leaking correct_index before retry.
--
-- Idempotent: safe to re-run.

create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  question_html text not null check (char_length(trim(question_html)) > 0),
  options jsonb not null check (
    jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4
  ),
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation_html text not null default '',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  marks smallint not null default 1 check (marks between 1 and 5),
  source text not null default '',
  published boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quiz_questions_chapter_pub_idx
  on public.quiz_questions (chapter_id, published, sort_order);

drop trigger if exists set_quiz_questions_updated_at on public.quiz_questions;
create trigger set_quiz_questions_updated_at
  before update on public.quiz_questions
  for each row execute function private.set_updated_at();

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quiz_question_id uuid not null references public.quiz_questions(id) on delete cascade,
  selected_index smallint not null check (selected_index between 0 and 3),
  is_correct boolean not null,
  attempted_at timestamptz not null default now()
);

create index if not exists quiz_attempts_user_q_time_idx
  on public.quiz_attempts (user_id, quiz_question_id, attempted_at desc);

create index if not exists quiz_attempts_user_time_idx
  on public.quiz_attempts (user_id, attempted_at desc);

-- Strict RLS & grants
alter table public.quiz_questions enable row level security;
revoke all on public.quiz_questions from public, anon, authenticated;
grant select, insert, update, delete on public.quiz_questions to authenticated;
grant select, insert, update, delete on public.quiz_questions to service_role;

drop policy if exists quiz_questions_admin_all on public.quiz_questions;
create policy quiz_questions_admin_all on public.quiz_questions
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

alter table public.quiz_attempts enable row level security;
revoke all on public.quiz_attempts from public, anon, authenticated;
grant select on public.quiz_attempts to authenticated;
grant select, insert, update, delete on public.quiz_attempts to service_role;

drop policy if exists quiz_attempts_select_own on public.quiz_attempts;
create policy quiz_attempts_select_own on public.quiz_attempts
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists quiz_attempts_admin_select on public.quiz_attempts;
create policy quiz_attempts_admin_select on public.quiz_attempts
  for select to authenticated
  using ((select private.is_admin()));

-- Public-safe count of published quiz questions per chapter (no answers leaked).
create or replace function public.get_chapter_quiz_count(p_chapter_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.quiz_questions qq
  join public.chapters ch on ch.id = qq.chapter_id
  join public.papers p on p.id = ch.paper_id
  join public.courses c on c.id = p.course_id
  where qq.chapter_id = p_chapter_id
    and qq.published = true
    and ch.published = true
    and p.published = true
    and c.published = true;
$$;

revoke all on function public.get_chapter_quiz_count(uuid) from public;
grant execute on function public.get_chapter_quiz_count(uuid) to anon, authenticated, service_role;

-- Returns up to p_limit published quiz questions for a chapter WITHOUT correct_index or explanation_html.
create or replace function public.get_chapter_quiz_questions(
  p_chapter_id uuid,
  p_limit integer default 10
)
returns table (
  id uuid,
  chapter_id uuid,
  question_html text,
  options jsonb,
  difficulty text,
  marks smallint,
  source text,
  sort_order integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 50));
begin
  if auth.uid() is null then
    raise exception 'Authentication required to start a quiz.';
  end if;

  return query
  select
    qq.id,
    qq.chapter_id,
    qq.question_html,
    qq.options,
    qq.difficulty,
    qq.marks,
    qq.source,
    qq.sort_order
  from public.quiz_questions qq
  join public.chapters ch on ch.id = qq.chapter_id
  join public.papers p on p.id = ch.paper_id
  join public.courses c on c.id = p.course_id
  where qq.chapter_id = p_chapter_id
    and qq.published = true
    and ch.published = true
    and p.published = true
    and c.published = true
  order by qq.sort_order asc, qq.created_at asc
  limit v_limit;
end;
$$;

revoke all on function public.get_chapter_quiz_questions(uuid, integer) from public, anon;
grant execute on function public.get_chapter_quiz_questions(uuid, integer) to authenticated, service_role;

-- Server-side answer check + attempt insert + explanation reveal.
create or replace function public.submit_quiz_answer(
  p_quiz_question_id uuid,
  p_selected_index smallint
)
returns table (
  is_correct boolean,
  correct_index smallint,
  explanation_html text,
  marks smallint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_q record;
  v_correct boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not (select private.is_not_blocked()) then
    raise exception 'Your account is currently suspended.';
  end if;

  if p_selected_index is null or p_selected_index < 0 or p_selected_index > 3 then
    raise exception 'Selected option must be between 0 and 3.';
  end if;

  select qq.id, qq.correct_index, qq.explanation_html, qq.marks
  into v_q
  from public.quiz_questions qq
  join public.chapters ch on ch.id = qq.chapter_id
  join public.papers p on p.id = ch.paper_id
  join public.courses c on c.id = p.course_id
  where qq.id = p_quiz_question_id
    and qq.published = true
    and ch.published = true
    and p.published = true
    and c.published = true;

  if not found then
    raise exception 'Quiz question not found or not published.';
  end if;

  v_correct := (p_selected_index = v_q.correct_index);

  insert into public.quiz_attempts (
    user_id,
    quiz_question_id,
    selected_index,
    is_correct
  ) values (
    v_uid,
    v_q.id,
    p_selected_index,
    v_correct
  );

  return query select v_correct, v_q.correct_index, v_q.explanation_html, v_q.marks;
end;
$$;

revoke all on function public.submit_quiz_answer(uuid, smallint) from public, anon;
grant execute on function public.submit_quiz_answer(uuid, smallint) to authenticated, service_role;

-- Returns caller's active mistakes (questions whose MOST RECENT attempt was wrong).
-- Answering a mistake correctly later automatically removes it from this list (mastered).
-- Never leaks correct_index or explanation_html prior to retry.
create or replace function public.get_my_mistake_notebook()
returns table (
  quiz_question_id uuid,
  chapter_id uuid,
  chapter_title text,
  chapter_slug text,
  paper_code text,
  paper_slug text,
  paper_title text,
  course_slug text,
  course_short_name text,
  question_html text,
  options jsonb,
  difficulty text,
  marks smallint,
  source text,
  last_selected_index smallint,
  last_wrong_at timestamptz,
  wrong_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  return query
  with ranked as (
    select
      qa.quiz_question_id,
      qa.selected_index,
      qa.is_correct,
      qa.attempted_at,
      row_number() over (partition by qa.quiz_question_id order by qa.attempted_at desc, qa.id desc) as rn,
      count(*) filter (where not qa.is_correct) over (partition by qa.quiz_question_id) as wrong_cnt
    from public.quiz_attempts qa
    where qa.user_id = v_uid
  )
  select
    qq.id as quiz_question_id,
    ch.id as chapter_id,
    ch.title as chapter_title,
    ch.slug as chapter_slug,
    p.code as paper_code,
    p.slug as paper_slug,
    p.title as paper_title,
    c.slug as course_slug,
    c.short_name as course_short_name,
    qq.question_html,
    qq.options,
    qq.difficulty,
    qq.marks,
    qq.source,
    r.selected_index as last_selected_index,
    r.attempted_at as last_wrong_at,
    r.wrong_cnt as wrong_count
  from ranked r
  join public.quiz_questions qq on qq.id = r.quiz_question_id
  join public.chapters ch on ch.id = qq.chapter_id
  join public.papers p on p.id = ch.paper_id
  join public.courses c on c.id = p.course_id
  where r.rn = 1
    and r.is_correct = false
    and qq.published = true
    and ch.published = true
    and p.published = true
    and c.published = true
  order by r.attempted_at desc;
end;
$$;

revoke all on function public.get_my_mistake_notebook() from public, anon;
grant execute on function public.get_my_mistake_notebook() to authenticated, service_role;
