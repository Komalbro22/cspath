-- Run manually in Supabase SQL Editor on project sfmmyuzmxzwszkglwlkp
-- AFTER both admins have signed in once at /login.

update public.profiles
set role = 'admin'
where id in (
  select id from auth.users
  where email in ('komalbro22@gmail.com', 'shrishtimaurya793@gmail.com')
);

-- Verify both roles (run after the update above):
select u.email, p.role
from auth.users u
join public.profiles p on p.id = u.id
where u.email in ('komalbro22@gmail.com', 'shrishtimaurya793@gmail.com');
