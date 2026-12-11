-- Phase 2: agency onboarding.
-- The agency profile is what lead discovery and AI scoring read later. Every AI suggestion is kept
-- in agency_analyses together with the pages it was based on, so a conclusion can always be traced
-- back to the source text.

-- ---------- Extra profile fields ----------
alter table public.agency_profiles
  add column target_audience text check (char_length(target_audience) <= 2000),
  add column positioning text check (char_length(positioning) <= 2000),
  add column ideal_sectors text[] not null default '{}',
  add column ideal_sizes text[] not null default '{}',
  add column whole_country boolean not null default false,
  add column analysis_id uuid;

alter table public.agency_profiles
  add constraint agency_profiles_services_len check (cardinality(services) <= 20),
  add constraint agency_profiles_sectors_len check (cardinality(ideal_sectors) <= 20),
  add constraint agency_profiles_sizes_valid check (ideal_sizes <@ array['zzp', 'klein', 'mkb', 'middel', 'groot']),
  add constraint agency_profiles_provinces_valid check (provinces <@ array[
    'Groningen', 'Friesland', 'Drenthe', 'Overijssel', 'Flevoland', 'Gelderland',
    'Utrecht', 'Noord-Holland', 'Zuid-Holland', 'Zeeland', 'Noord-Brabant', 'Limburg']);

-- ---------- AI analyses of the agency's own website ----------
create table public.agency_analyses (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  website text not null check (char_length(website) <= 300),
  -- The pages that were read: [{ url, title, chars }]. The analysis is based on these only.
  pages jsonb not null default '[]',
  -- What Claude found, after the server checked every quote against the page text.
  result jsonb,
  model text,
  status text not null check (status in ('ok', 'failed')),
  error text check (char_length(error) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index agency_analyses_agency_idx on public.agency_analyses (agency_id, created_at desc);

alter table public.agency_profiles
  add constraint agency_profiles_analysis_fk foreign key (analysis_id)
  references public.agency_analyses (id) on delete set null;

alter table public.agency_analyses enable row level security;
create policy "members read analyses" on public.agency_analyses for select to authenticated
  using (public.is_agency_member(agency_id));
create policy "members add analyses" on public.agency_analyses for insert to authenticated
  with check (public.is_agency_member(agency_id) and created_by = auth.uid());

-- ---------- Privileges ----------
grant select, insert on public.agency_analyses to authenticated;
grant all on public.agency_analyses to service_role;
grant update (target_audience, positioning, ideal_sectors, ideal_sizes, whole_country, analysis_id, onboarded_at)
  on public.agency_profiles to authenticated;
