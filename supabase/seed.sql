-- Seed data for CS Path (idempotent).
-- No invented paper or elective names.
-- CS Professional compulsory entries are seeded UNPUBLISHED until verified on ICSI site.
-- Elective 1 (Paper 4, Group 1) and Elective 2 (Paper 7, Group 2) are stored as SLOTS,
-- never as placeholder paper rows.

insert into public.courses (slug, name, short_name, stage_label, summary, sort_order, published)
values
  (
    'cseet',
    'CS Executive Entrance Test',
    'CSEET',
    'Entry level',
    'The entrance stage before CS Executive. Planned support covers paper checklists, weighted study hours, and revision spacing.',
    1,
    true
  ),
  (
    'executive',
    'CS Executive Programme',
    'Executive',
    'Intermediate level',
    'Two groups bridging legal fundamentals and corporate practice. Planned to help balance law-heavy reading with practical revision.',
    2,
    true
  ),
  (
    'professional',
    'CS Professional Programme',
    'Professional',
    'Final level',
    'Final stage with governance, drafting, compliance, finance, restructuring, and two electives. Planned as the first fully filled syllabus.',
    3,
    true
  )
on conflict (slug) do update set
  name = excluded.name,
  short_name = excluded.short_name,
  stage_label = excluded.stage_label,
  summary = excluded.summary,
  sort_order = excluded.sort_order;

-- Elective slots (Paper 4 in Group 1, Paper 7 in Group 2) — NO invented option names.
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

-- CS Professional compulsory papers only (kept UNPUBLISHED until verified on ICSI site).
insert into public.papers (
  course_id,
  group_name,
  group_number,
  paper_number,
  paper_type,
  slug,
  code,
  title,
  is_elective,
  sort_order,
  published
)
select
  c.id,
  'Group ' || v.group_number::text,
  v.group_number,
  v.paper_number,
  'compulsory',
  v.slug,
  v.paper_number::text,
  v.title,
  false,
  v.paper_number,
  false
from public.courses c
join (
  values
    (1::smallint, 1::smallint, 'esg-principles-and-practice', 'Environmental, Social and Governance (ESG): Principles and Practice'),
    (1::smallint, 2::smallint, 'drafting-pleadings-and-appearances', 'Drafting, Pleadings and Appearances'),
    (1::smallint, 3::smallint, 'compliance-management-audit-and-due-diligence', 'Compliance Management, Audit and Due Diligence'),
    (2::smallint, 5::smallint, 'strategic-management-and-corporate-finance', 'Strategic Management and Corporate Finance'),
    (2::smallint, 6::smallint, 'corporate-restructuring-valuation-and-insolvency', 'Corporate Restructuring, Valuation and Insolvency')
) as v (group_number, paper_number, slug, title) on true
where c.slug = 'professional'
on conflict (course_id, slug) do nothing;
