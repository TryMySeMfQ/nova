-- Grants table privileges on the identity tables to service_role.
--
-- Why: this Supabase project does not grant privileges on new public tables to
-- service_role by default. service_role bypasses RLS but still needs table
-- privileges, so server-side admin code and the RLS integration tests failed
-- with "permission denied for table".
--
-- Scope: service_role ONLY. Privileges of anon and authenticated are unchanged
-- (see 20261126180000_identity_profiles.sql). service_role is a trusted
-- server-side role and its key must never reach the browser.

grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.profile_private to service_role;
