-- Phase 11: live discovery. Seinlo no longer imports companies from OpenStreetMap.
--
-- An agency clicks "Zoek nieuwe bedrijven" (once a week per agency). Claude searches the web for
-- company websites that fit the agency's profile; Seinlo then checks each website itself (KVK number,
-- address, company form) and keeps only the 10 to 15 best companies as leads. Companies nobody
-- searched for are never stored. Decided 12 December 2026, see docs/data-architecture.md.
--
-- This migration:
-- 1. Retires OpenStreetMap as a source and lists web search.
-- 2. Removes the OpenStreetMap data already stored. Companies an agency uses keep their name and the
--    agency's own work, lose every fact that came from OpenStreetMap, and are marked to be checked again.
-- 3. Adds discovery runs (who searched when, what it found) with the once-a-week rule, a link from a
--    lead to the run that found it, and a short list of websites that did not pass the check, so they
--    are not suggested again for a while.
-- 4. Allows a "profile" snapshot: what a company's own website says about it (services, socials,
--    technologies, contact routes), kept separately from Seinlo's assessment.

-- ---------- 1. Sources ----------
update public.data_sources set status = 'retired',
  notes = 'Niet meer gebruikt sinds december 2026. Seinlo vindt bedrijven nu via de eigen website; wat uit OpenStreetMap kwam is verwijderd.'
  where id = 'osm';
insert into public.data_sources (id, name, kind, status, homepage, notes) values
  ('websearch', 'Zoeken op het web', 'internal', 'active', null,
   'Claude zoekt op het web naar bedrijfswebsites die passen bij het profiel van een bureau. Alleen het webadres wordt gebruikt; alle feiten komen van de eigen website van het bedrijf.')
on conflict (id) do nothing;

-- ---------- 2. OpenStreetMap data ----------
create temporary table phase11_osm_companies as
  select c.id,
    exists (select 1 from public.leads l where l.company_id = c.id)
      or exists (select 1 from public.tracked_companies t where t.company_id = c.id)
      or exists (select 1 from public.audits a where a.company_id = c.id) as used
  from public.companies c
  where 'osm' = any (c.sources);

-- Companies only known through OpenStreetMap that no agency uses.
delete from public.companies c using phase11_osm_companies o where o.id = c.id and not o.used;

delete from public.company_snapshots where source_id = 'osm' or kind = 'osm';
delete from public.company_field_changes where source_id = 'osm';
delete from public.company_identifiers where source_id = 'osm' or kind = 'osm';

update public.companies c set
  category_tags = '{}',
  latitude = case when c.field_sources->'latitude'->>'source' = 'osm' then null else c.latitude end,
  longitude = case when c.field_sources->'longitude'->>'source' = 'osm' then null else c.longitude end,
  sectors = case when c.field_sources->'sectors'->>'source' = 'osm' then '{}' else c.sectors end,
  sector_group = case when c.field_sources->'sector_group'->>'source' = 'osm' then null else c.sector_group end,
  street = case when c.field_sources->'street'->>'source' = 'osm' then null else c.street end,
  house_number = case when c.field_sources->'house_number'->>'source' = 'osm' then null else c.house_number end,
  postcode = case when c.field_sources->'postcode'->>'source' = 'osm' then null else c.postcode end,
  city = case when c.field_sources->'city'->>'source' = 'osm' then null else c.city end,
  field_sources = c.field_sources - coalesce(
    (select array_agg(e.key) from jsonb_each(c.field_sources) e where e.value->>'source' = 'osm'), '{}'::text[]),
  sources = array_remove(c.sources, 'osm'),
  needs_reverification = true
  from phase11_osm_companies o
  where o.id = c.id;

drop table phase11_osm_companies;

alter table public.company_identifiers drop constraint company_identifiers_kind_check;
alter table public.company_identifiers add constraint company_identifiers_kind_check
  check (kind in ('domain', 'kvk', 'lei', 'tenderned'));
alter table public.company_identifiers drop constraint company_identifiers_value_valid;
alter table public.company_identifiers add constraint company_identifiers_value_valid check (
  (kind <> 'kvk' or value ~ '^[0-9]{8}$')
  and (kind <> 'lei' or value ~ '^[A-Z0-9]{20}$')
  and (kind <> 'domain' or value ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'));

-- ---------- 4. Profile snapshots ----------
alter table public.company_snapshots drop constraint company_snapshots_kind_check;
alter table public.company_snapshots add constraint company_snapshots_kind_check
  check (kind in ('website', 'profile', 'pdok', 'gleif', 'tender', 'jobs', 'news'));

-- ---------- 3. Discovery runs ----------
create table public.discovery_runs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  requested_by uuid references auth.users (id) on delete set null,
  -- running: busy; succeeded: found at least one lead (counts as this week's search);
  -- empty: nothing passed the checks; failed: something went wrong. Empty and failed do not count.
  status text not null default 'running' check (status in ('running', 'succeeded', 'empty', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  leads_added integer not null default 0 check (leads_added >= 0),
  -- Counts per step (candidates, checked, rejected per reason, web searches used). No company data.
  stats jsonb not null default '{}',
  error text check (char_length(error) <= 1000)
);
create index discovery_runs_agency_idx on public.discovery_runs (agency_id, started_at desc);
create unique index discovery_runs_one_running on public.discovery_runs (agency_id) where status = 'running';

alter table public.discovery_runs enable row level security;
create policy "members read discovery runs" on public.discovery_runs for select to authenticated
  using (public.is_agency_member(agency_id));
grant select on public.discovery_runs to authenticated;
grant all on public.discovery_runs to service_role;

alter table public.leads add column discovery_run_id uuid references public.discovery_runs (id) on delete set null;
create index leads_discovery_run_idx on public.leads (discovery_run_id) where discovery_run_id is not null;

-- Websites that did not pass the check, with the reason (for example "geen KVK-nummer op de site").
-- Only the web address is kept, never company details, and only for 90 days.
create table public.discovery_skipped_domains (
  domain text primary key check (domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  reason text not null check (char_length(reason) <= 200),
  checked_at timestamptz not null default now()
);
alter table public.discovery_skipped_domains enable row level security;
grant all on public.discovery_skipped_domains to service_role;

-- Starts a search for an agency, or says why it cannot start. Called by the server (service role)
-- after it has checked that the person belongs to the agency. Rules:
-- * one search at a time per agency (a search that runs longer than 15 minutes counts as failed);
-- * once a week: 7 days after the last search that found leads;
-- * at most 3 searches in 7 days, so searches that keep finding nothing cannot run up costs.
create or replace function public.claim_discovery_run(p_agency uuid, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_last timestamptz;
  v_tries int;
begin
  perform 1 from public.agencies where id = p_agency for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_agency');
  end if;

  update public.discovery_runs set status = 'failed', finished_at = now(), error = 'Gestopt: de zoekopdracht duurde te lang.'
    where agency_id = p_agency and status = 'running' and started_at < now() - interval '15 minutes';
  if exists (select 1 from public.discovery_runs where agency_id = p_agency and status = 'running') then
    return jsonb_build_object('ok', false, 'reason', 'running');
  end if;

  select max(started_at) into v_last from public.discovery_runs where agency_id = p_agency and status = 'succeeded';
  if v_last is not null and v_last > now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'reason', 'weekly', 'next_at', v_last + interval '7 days');
  end if;

  select count(*) into v_tries from public.discovery_runs where agency_id = p_agency and started_at > now() - interval '7 days';
  if v_tries >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'tries');
  end if;

  insert into public.discovery_runs (agency_id, requested_by) values (p_agency, p_user) returning id into v_id;
  return jsonb_build_object('ok', true, 'run_id', v_id);
end $$;

revoke all on function public.claim_discovery_run(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_discovery_run(uuid, uuid) to service_role;
