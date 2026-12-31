-- Run manually in Supabase SQL Editor on project sfmmyuzmxzwszkglwlkp
-- AFTER both admins have signed in once at /login.
-- Replace the placeholder emails below with your two admin emails.

update public.profiles
set role = 'admin'
where id in (
  select id from auth.users
  where email in ('admin1@example.com', 'admin2@example.com')
);

-- Verify both roles (run after the update above):
select u.email, p.role
from auth.users u
join public.profiles p on p.id = u.id
where u.email in ('admin1@example.com', 'admin2@example.com');
