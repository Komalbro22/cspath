-- PR 3: Remove all 7 test.icsi.edu note links from public.notes.
--
-- Verification summary (checked live against HTTP endpoints):
--   - 5 redundant mirror rows already have verified HTTP 200 application/pdf
--     siblings on the exact same chapter (icsi-static.b-cdn.net / icsis3-console.icsi.edu).
--   - 2 primary Executive links (Code 522 Company Law & Practice, Code 523 SBILL)
--     had no verifiable non-test direct module PDF URL (www.icsi.edu/media/webmodules/...
--     returned 404, and www.icsi.edu/academic-portal/... returns an SPA shell).
--     Both papers retain their verified HTTP 200 Dec 2026 Supplement PDF links.
--
-- Idempotent: safe to re-run at any time.

delete from public.notes
where source_url ilike 'https://test.icsi.edu/%'
   or source_url ilike 'http://test.icsi.edu/%';
