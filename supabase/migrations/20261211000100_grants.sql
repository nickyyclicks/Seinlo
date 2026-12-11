-- Newer Supabase projects do not expose tables to logged-in users automatically.
-- Give logged-in users explicit access; Row Level Security still limits them to their own agency.
-- Logged-out visitors (anon) get no access to these tables.
grant usage on schema public to authenticated;
grant select on public.agencies, public.profiles, public.agency_members to authenticated;
grant update (name) on public.agencies to authenticated;
grant update (full_name) on public.profiles to authenticated;
