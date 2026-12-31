-- Shorten public.courses summaries so each course card fits cleanly in two lines
-- without "planned" wording.
-- Idempotent: safe to re-run at any time. Does not touch any other columns.

update public.courses
set summary = case slug
  when 'cseet' then 'Entry stage covering communication, accounting, economics, and business laws.'
  when 'executive' then 'Two groups covering company, securities, tax, labour, and commercial laws.'
  when 'professional' then 'Final stage covering governance, drafting, compliance, finance, and electives.'
  else summary
end
where slug in ('cseet', 'executive', 'professional');
