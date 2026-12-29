-- Privileges for the API roles.
--
-- 0001 creates the tables and turns on RLS, which is what decides which ROWS a
-- person may see. This file grants the right to touch the tables at all, which is a
-- different thing and is not implied by RLS: without it every request fails with
-- 42501 "permission denied for table calls", including the service role's own
-- inserts. That is exactly what happened on the first real call attempt.
--
-- The app only ever reads rows as the signed-in user (RLS limits them to their
-- own) and only ever writes as the service role, from the server.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on public.calls to service_role;
grant select, insert, update, delete on public.reports to service_role;
grant select, insert, update, delete on public.profiles to service_role;

grant select on public.calls to authenticated;
grant select on public.reports to authenticated;
grant select on public.profiles to authenticated;
