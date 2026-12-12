-- Phase 10: Seinlo no longer depends on KVK.
--
-- Companies are found through OpenStreetMap, placed with PDOK and researched on their own websites.
-- Any source can deliver a company; none is required. This migration:
--
-- 1. Updates the sources list: KVK retired; OpenStreetMap, PDOK and Seinlo's own marks active;
--    GLEIF and TenderNed planned (optional).
-- 2. Adds source-independent company fields: Seinlo sectors (and a broad sector group), raw source
--    categories, a size band, coordinates, Seinlo's own "do not contact" mark, and which source
--    supplied each field (field_sources).
-- 3. Handles the KVK data already stored (decided 12 December 2026, see docs/data-architecture.md):
--    * fictional KVK test data is deleted;
--    * companies only KVK knew and that no agency uses are deleted (they are found again through
--      OpenStreetMap when relevant);
--    * companies an agency uses (lead, followed, website check) keep their name and the agency's own
--      work, lose every fact that came from KVK, and are marked to be found again;
--    * a KVK "no unsolicited advertising" mark becomes Seinlo's own do-not-contact mark;
--    * raw KVK records, KVK field history, KVK identifiers and signals based on KVK data are deleted;
--    * outcome statistics frozen from KVK facts (sector, size, province) are cleared.
-- 4. Removes the KVK-only columns companies.kvk_number and companies.non_mailing. A KVK number a
--    company shows on its own website is kept as a plain identifier (company_identifiers, kind kvk).
-- 5. Rewrites record_company_facts so it no longer knows any particular source.

-- ---------- 1. Sources ----------
alter table public.data_sources drop constraint data_sources_kind_check;
alter table public.data_sources add constraint data_sources_kind_check
  check (kind in ('registry', 'map', 'geo', 'identifiers', 'tenders', 'jobs', 'news', 'website', 'internal'));
alter table public.data_sources drop constraint data_sources_status_check;
alter table public.data_sources add constraint data_sources_status_check
  check (status in ('active', 'planned', 'paused', 'retired'));

update public.data_sources set status = 'retired',
  notes = 'Niet meer gebruikt sinds december 2026. Seinlo haalt geen gegevens meer bij de KVK; wat daar vandaan kwam is verwijderd.'
  where id = 'kvk';
update public.data_sources set status = 'active',
  notes = 'De eigen website van het bedrijf: naam, diensten, vacatures, snelheid, vindbaarheid en het KVK-nummer dat het bedrijf zelf toont.'
  where id = 'website';
update public.data_sources set status = 'planned',
  notes = 'Optioneel: openbare aanbestedingen (open data, CC0). Namen en gegevens van contactpersonen worden niet bewaard.'
  where id = 'tenderned';
insert into public.data_sources (id, name, kind, status, homepage, notes) values
  ('osm', 'OpenStreetMap', 'map', 'active', 'https://www.openstreetmap.org/copyright',
   'Bedrijven met naam, categorie, locatie en website, via de Overpass API. Licentie ODbL: toon "© OpenStreetMap-bijdragers" waar deze gegevens staan.'),
  ('pdok', 'PDOK Locatieserver', 'geo', 'active', 'https://www.pdok.nl',
   'Postcode, gemeente en provincie bij een adres of locatie. Gratis overheidsdienst, BAG is publiek domein.'),
  ('gleif', 'GLEIF (LEI)', 'identifiers', 'planned', 'https://www.gleif.org',
   'Optioneel: officiële naam en registratienummer voor bedrijven met een LEI. Licentie CC0.'),
  ('seinlo', 'Seinlo', 'internal', 'active', null,
   'Wat Seinlo zelf vastlegt, zoals een bedrijf dat niet benaderd wil worden.')
on conflict (id) do nothing;

-- ---------- 2. Source-independent company fields ----------
alter table public.companies
  -- Seinlo's own sectors (ids from src/lib/scoring/dictionaries.ts), from any source.
  add column sectors text[] not null default '{}',
  -- Broad group (A..X, the same letters as the SBI sections) for statistics.
  add column sector_group text check (sector_group ~ '^[A-X]$'),
  -- Categories exactly as the source gave them, e.g. "osm:shop=bakery".
  add column category_tags text[] not null default '{}',
  add column size_band text check (size_band in ('zzp', 'klein', 'mkb', 'middel', 'groot')),
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  -- Seinlo never drafts outreach or checks for these companies, whatever the source says.
  add column do_not_contact boolean not null default false,
  add column do_not_contact_reason text check (char_length(do_not_contact_reason) <= 300),
  add column do_not_contact_at timestamptz,
  -- Which source last supplied each field: { "name": { "source": "osm", "at": "..." }, ... }
  add column field_sources jsonb not null default '{}',
  -- Kept from an earlier source we no longer use; to be confirmed by a current source.
  add column needs_reverification boolean not null default false;

alter table public.companies
  add constraint companies_sectors_valid check (array_to_string(sectors, ',') ~ '^([a-z0-9_]+(,[a-z0-9_]+)*)?$'),
  add constraint companies_sectors_len check (cardinality(sectors) <= 20),
  add constraint companies_category_tags_len check (cardinality(category_tags) <= 30);

create index companies_sectors_idx on public.companies using gin (sectors);
create index companies_location_idx on public.companies (latitude, longitude) where latitude is not null;

-- ---------- 3. KVK data already stored ----------
-- Fictional companies from the KVK test environment (with their snapshots, signals and scores).
delete from public.companies where is_test;

create temporary table phase10_kvk_companies as
  select c.id,
    exists (select 1 from public.leads l where l.company_id = c.id)
      or exists (select 1 from public.tracked_companies t where t.company_id = c.id)
      or exists (select 1 from public.audits a where a.company_id = c.id) as used,
    exists (select 1 from public.signals s where s.company_id = c.id and s.source_name not ilike '%kvk%')
      or exists (select 1 from public.company_snapshots s where s.company_id = c.id and s.kind = 'website') as website_seen
  from public.companies c
  where 'kvk' = any (c.sources);

-- Statistics frozen from KVK facts.
update public.lead_outcomes o set sector = null, size_band = null, province = null
  from public.leads l join phase10_kvk_companies k on k.id = l.company_id
  where o.lead_id = l.id;

-- Companies only KVK knew and no agency uses.
delete from public.companies c using phase10_kvk_companies k where k.id = c.id and not k.used;

-- What came from KVK, for the companies that stay.
delete from public.company_snapshots where source_id = 'kvk' or kind = 'kvk';
delete from public.company_field_changes where source_id = 'kvk';
delete from public.company_identifiers where source_id = 'kvk' or kind = 'vestiging';
delete from public.signals where source_name ilike '%kvk%';
delete from public.lead_scores s using phase10_kvk_companies k where k.id = s.company_id;

update public.companies c set
  do_not_contact = c.do_not_contact or c.non_mailing,
  do_not_contact_reason = case when c.non_mailing
    then 'Gaf eerder bij de KVK aan geen ongevraagde reclame te willen; bij de overstap in december 2026 overgenomen als eigen Seinlo-markering.'
    else c.do_not_contact_reason end,
  do_not_contact_at = case when c.non_mailing then now() else c.do_not_contact_at end,
  kvk_number = null, legal_form = null, street = null, house_number = null, postcode = null, city = null,
  municipality = null, province = null, sbi_codes = '{}', main_sbi = null, employees = null, registered_on = null,
  website_domain = case when k.website_seen then c.website_domain end,
  websites = case when k.website_seen and c.website_domain is not null then array[c.website_domain] else '{}' end,
  sources = array_remove(c.sources, 'kvk'),
  needs_reverification = true,
  field_sources = jsonb_build_object('name', jsonb_build_object('source', 'kvk', 'at', c.last_seen_at, 'reverify', true))
    || case when k.website_seen and c.website_domain is not null
       then jsonb_build_object('website_domain', jsonb_build_object('source', 'website', 'at', c.last_seen_at)) else '{}' end
from phase10_kvk_companies k
where k.id = c.id;

-- The website of a kept company was confirmed by crawling it: it stays recognisable by its domain.
insert into public.company_identifiers (kind, value, company_id, source_id)
  select 'domain', c.website_domain, c.id, 'website'
  from public.companies c join phase10_kvk_companies k on k.id = c.id
  where c.website_domain is not null
  on conflict (kind, value) do nothing;

drop table phase10_kvk_companies;

-- ---------- 4. Remove the KVK-only columns ----------
-- The checks that used non_mailing now use Seinlo's own mark.
create or replace function public.messages_check_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid;
  v_blocked boolean;
begin
  select l.agency_id, c.do_not_contact into v_agency, v_blocked
  from public.leads l join public.companies c on c.id = l.company_id
  where l.id = new.lead_id;
  if v_agency is null or v_agency <> new.agency_id then
    raise exception 'Deze lead hoort niet bij dit bureau.';
  end if;
  if v_blocked then
    raise exception 'Dit bedrijf wil niet benaderd worden.';
  end if;
  return new;
end $$;

create or replace function public.audits_check_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid;
  v_company uuid;
  v_blocked boolean;
begin
  if new.lead_id is not null then
    select l.agency_id, l.company_id, c.do_not_contact into v_agency, v_company, v_blocked
    from public.leads l join public.companies c on c.id = l.company_id
    where l.id = new.lead_id;
    if v_agency is null or v_agency <> new.agency_id then
      raise exception 'Deze lead hoort niet bij dit bureau.';
    end if;
    if v_blocked then
      raise exception 'Dit bedrijf wil niet benaderd worden.';
    end if;
    new.company_id := v_company;
  end if;
  return new;
end $$;

alter table public.companies drop column non_mailing, drop column kvk_number;

alter table public.company_identifiers drop constraint company_identifiers_kind_check;
alter table public.company_identifiers add constraint company_identifiers_kind_check
  check (kind in ('domain', 'osm', 'kvk', 'lei', 'tenderned'));
alter table public.company_identifiers add constraint company_identifiers_value_valid check (
  (kind <> 'kvk' or value ~ '^[0-9]{8}$')
  and (kind <> 'osm' or value ~ '^(node|way|relation)/[0-9]{1,15}$')
  and (kind <> 'lei' or value ~ '^[A-Z0-9]{20}$')
  and (kind <> 'domain' or value ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'));

alter table public.company_snapshots drop constraint company_snapshots_kind_check;
alter table public.company_snapshots add constraint company_snapshots_kind_check
  check (kind in ('website', 'osm', 'pdok', 'gleif', 'tender', 'jobs', 'news'));

-- ---------- Outcomes use the source-independent fields ----------
create or replace function public.size_band_range(p_band text, p_employees integer) returns text language sql immutable as $$
  select case
    when p_band = 'zzp' then '1' when p_band = 'klein' then '2-9' when p_band = 'mkb' then '10-49'
    when p_band = 'middel' then '50-249' when p_band = 'groot' then '250+'
    when p_employees is null then null when p_employees <= 1 then '1' when p_employees <= 9 then '2-9'
    when p_employees <= 49 then '10-49' when p_employees <= 249 then '50-249' else '250+'
  end
$$;

create or replace function public.leads_sync_outcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status not in ('won', 'lost') then
    delete from public.lead_outcomes where lead_id = new.id;
    return null;
  end if;

  if exists (select 1 from public.lead_outcomes o where o.lead_id = new.id and o.outcome = new.status::text) then
    update public.lead_outcomes set deal_value_cents = case when new.status = 'won' then new.deal_value_cents end,
      lost_reason = new.lost_reason where lead_id = new.id;
    return null;
  end if;

  insert into public.lead_outcomes (lead_id, agency_id, outcome, deal_value_cents, lost_reason, signal_types, sector, size_band,
    province, score_band, had_audit, audit_viewed, had_outreach, days_to_decision, is_test)
  select new.id, new.agency_id, new.status::text,
    case when new.status = 'won' then new.deal_value_cents end, new.lost_reason,
    coalesce((select array_agg(distinct s.type::text order by s.type::text) from public.signals s where s.id = any (new.signal_ids)), '{}'),
    c.sector_group,
    public.size_band_range(c.size_band, c.employees),
    c.province,
    case when new.score >= 85 then '85-100' when new.score >= 70 then '70-84' when new.score >= 50 then '50-69' else '0-49' end,
    exists (select 1 from public.audits a where a.lead_id = new.id),
    exists (select 1 from public.audits a join public.audit_views v on v.audit_id = a.id where a.lead_id = new.id),
    exists (select 1 from public.messages m where m.lead_id = new.id),
    greatest(0, extract(day from now() - new.created_at)::int),
    coalesce(c.is_test, false)
  from public.companies c where c.id = new.company_id
  on conflict (lead_id) do update set outcome = excluded.outcome, decided_at = now(), deal_value_cents = excluded.deal_value_cents,
    lost_reason = excluded.lost_reason, signal_types = excluded.signal_types, sector = excluded.sector, size_band = excluded.size_band,
    province = excluded.province, score_band = excluded.score_band, had_audit = excluded.had_audit, audit_viewed = excluded.audit_viewed,
    had_outreach = excluded.had_outreach, days_to_decision = excluded.days_to_decision, is_test = excluded.is_test;
  return null;
end $$;

-- ---------- 5. Recording facts from any source ----------
-- Called by the server for every company a source delivers. In one transaction it finds the company
-- (by identifier, then name + postcode, then name + location), creates or updates it, logs every
-- changed field, records which source supplied each field, keeps the raw record when it differs from
-- the last one from this source, and notes identifiers that point at another company as a possible
-- duplicate. It knows no particular source.
--
-- p_facts (validated by the server first): {
--   name, name_normalized,                          required for a new company
--   identifiers: [{ kind, value }],                  domain / osm / kvk / lei / tenderned
--   legal_form, street, house_number, postcode, city, municipality, province, latitude, longitude,
--   sectors, sector_group, category_tags, sbi_codes, main_sbi, size_band, employees, registered_on,
--   is_active, websites, website_domain }            all optional; a missing fact never erases one
--
-- Two different values of a kind that belongs to one company only (kvk, lei) are never merged.
create or replace function public.record_company_facts(
  p_source text, p_run bigint, p_kind text, p_source_url text, p_facts jsonb, p_raw jsonb, p_is_test boolean
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_company uuid;
  v_created boolean := false;
  v_old public.companies%rowtype;
  v_hash text := md5(p_raw::text);
  v_last record;
  v_snapshot uuid;
  v_changed int := 0;
  v_field text;
  v_new jsonb;
  v_owner uuid;
  v_ids jsonb := '[]';
  v_id record;
  v_prov jsonb := '{}';
  v_now timestamptz := now();
  v_lat double precision := (p_facts->>'latitude')::double precision;
  v_lon double precision := (p_facts->>'longitude')::double precision;
  v_fields text[] := array['name', 'legal_form', 'street', 'house_number', 'postcode', 'city', 'municipality', 'province',
    'latitude', 'longitude', 'sectors', 'sector_group', 'category_tags', 'sbi_codes', 'main_sbi', 'size_band', 'employees',
    'registered_on', 'is_active', 'websites', 'website_domain'];
  v_exclusive text[] := array['kvk', 'lei'];
  v_order text[] := array['kvk', 'lei', 'osm', 'tenderned', 'domain'];
begin
  -- Identifiers this record carries, strongest first.
  if jsonb_typeof(p_facts->'identifiers') = 'array' then
    v_ids := p_facts->'identifiers';
  end if;
  if p_facts->>'website_domain' is not null then
    v_ids := v_ids || jsonb_build_array(jsonb_build_object('kind', 'domain', 'value', p_facts->>'website_domain'));
  end if;
  select coalesce(jsonb_agg(distinct x), '[]') into v_ids from jsonb_array_elements(v_ids) x
    where x->>'kind' is not null and coalesce(x->>'value', '') <> '';

  -- 1. Find the company.
  for v_id in select x->>'kind' as kind, x->>'value' as value from jsonb_array_elements(v_ids) x
      order by array_position(v_order, x->>'kind') loop
    select ci.company_id into v_company from public.company_identifiers ci
      join public.companies c on c.id = ci.company_id
      where ci.kind = v_id.kind and ci.value = v_id.value and c.is_test = p_is_test;
    exit when v_company is not null;
  end loop;
  if v_company is null and p_facts->>'postcode' is not null and p_facts->>'name_normalized' is not null then
    select id into v_company from public.companies
      where name_normalized = p_facts->>'name_normalized' and postcode = p_facts->>'postcode' and is_test = p_is_test
      limit 1;
  end if;
  if v_company is null and v_lat is not null and v_lon is not null and p_facts->>'name_normalized' is not null then
    -- Same name within about 150 metres.
    select id into v_company from public.companies
      where name_normalized = p_facts->>'name_normalized' and is_test = p_is_test
        and abs(latitude - v_lat) < 0.0014 and abs(longitude - v_lon) < 0.0022
      limit 1;
  end if;
  -- An identifier that belongs to one company only and differs: not the same company.
  if v_company is not null and exists (
    select 1 from jsonb_array_elements(v_ids) x
      join public.company_identifiers ci on ci.company_id = v_company and ci.kind = x->>'kind'
    where x->>'kind' = any (v_exclusive) and ci.value <> x->>'value'
  ) then
    v_company := null;
  end if;

  -- 2. Create it when it is new. A new company needs a name; an update may come without one
  --    (for example a website that only adds the KVK number it shows).
  if v_company is null then
    if coalesce(trim(p_facts->>'name'), '') = '' then
      raise exception 'record_company_facts: name is required for a new company';
    end if;
    insert into public.companies (name, name_normalized, is_test, sources)
      values (p_facts->>'name', p_facts->>'name_normalized', p_is_test, array[p_source])
      returning id into v_company;
    v_created := true;
  end if;

  select * into v_old from public.companies where id = v_company for update;

  -- 3. Keep the raw record when it differs from the last one from this source.
  select id, content_hash into v_last from public.company_snapshots
    where company_id = v_company and source_id = p_source order by taken_at desc limit 1;
  if v_last.id is not null and v_last.content_hash = v_hash then
    update public.company_snapshots set last_seen_at = v_now where id = v_last.id;
    v_snapshot := v_last.id;
  else
    insert into public.company_snapshots (company_id, kind, source_url, content_hash, data, source_id, run_id, is_test)
      values (v_company, p_kind, p_source_url, v_hash, p_raw, p_source, p_run, p_is_test)
      returning id into v_snapshot;
  end if;

  -- 4. Log each changed field and note which source supplied it. A missing fact never erases a value.
  foreach v_field in array v_fields loop
    if not (p_facts ? v_field) or p_facts->v_field = 'null'::jsonb then
      continue;
    end if;
    v_new := p_facts->v_field;
    v_prov := v_prov || jsonb_build_object(v_field, jsonb_build_object('source', p_source, 'at', v_now));
    if not v_created and to_jsonb(v_old) -> v_field is distinct from v_new
       and v_field not in ('sectors', 'category_tags', 'websites') then
      insert into public.company_field_changes (company_id, field, old_value, new_value, source_id, snapshot_id)
        values (v_company, v_field, to_jsonb(v_old) -> v_field, v_new, p_source, v_snapshot);
      v_changed := v_changed + 1;
    end if;
  end loop;

  update public.companies c set
    name = coalesce(p_facts->>'name', c.name),
    name_normalized = coalesce(p_facts->>'name_normalized', c.name_normalized),
    legal_form = coalesce(p_facts->>'legal_form', c.legal_form),
    street = coalesce(p_facts->>'street', c.street),
    house_number = coalesce(p_facts->>'house_number', c.house_number),
    postcode = coalesce(p_facts->>'postcode', c.postcode),
    city = coalesce(p_facts->>'city', c.city),
    municipality = coalesce(p_facts->>'municipality', c.municipality),
    province = coalesce(p_facts->>'province', c.province),
    latitude = coalesce(v_lat, c.latitude),
    longitude = coalesce(v_lon, c.longitude),
    -- Sectors, categories and websites from several sources add up.
    sectors = case when jsonb_typeof(p_facts->'sectors') = 'array'
      then array(select distinct unnest(c.sectors || array(select jsonb_array_elements_text(p_facts->'sectors'))) order by 1)
      else c.sectors end,
    category_tags = case when jsonb_typeof(p_facts->'category_tags') = 'array'
      then (array(select distinct unnest(c.category_tags || array(select jsonb_array_elements_text(p_facts->'category_tags'))) order by 1))[1:30]
      else c.category_tags end,
    sector_group = coalesce(c.sector_group, p_facts->>'sector_group'),
    sbi_codes = case when jsonb_typeof(p_facts->'sbi_codes') = 'array'
      then array(select jsonb_array_elements_text(p_facts->'sbi_codes')) else c.sbi_codes end,
    main_sbi = coalesce(p_facts->>'main_sbi', c.main_sbi),
    size_band = coalesce(p_facts->>'size_band', c.size_band),
    employees = coalesce((p_facts->>'employees')::int, c.employees),
    registered_on = coalesce((p_facts->>'registered_on')::date, c.registered_on),
    is_active = coalesce((p_facts->>'is_active')::boolean, c.is_active),
    websites = case when jsonb_typeof(p_facts->'websites') = 'array'
      then (array(select distinct unnest(c.websites || array(select jsonb_array_elements_text(p_facts->'websites'))) order by 1))[1:20]
      else c.websites end,
    website_domain = coalesce(c.website_domain, p_facts->>'website_domain'),
    sources = case when p_source = any (c.sources) then c.sources else c.sources || p_source end,
    field_sources = c.field_sources || v_prov,
    needs_reverification = c.needs_reverification and not (p_facts ? 'name'),
    last_seen_at = v_now
  where c.id = v_company;

  -- 5. Claim the identifiers. One that already belongs to another company is a possible duplicate.
  for v_id in select x->>'kind' as kind, x->>'value' as value from jsonb_array_elements(v_ids) x loop
    insert into public.company_identifiers (kind, value, company_id, source_id)
      values (v_id.kind, v_id.value, v_company, p_source)
      on conflict (kind, value) do nothing;
    select company_id into v_owner from public.company_identifiers where kind = v_id.kind and value = v_id.value;
    if v_owner <> v_company then
      insert into public.company_duplicate_candidates (company_id, other_company_id, reason)
        values (v_company, v_owner, format('Zelfde %s (%s) bij twee bedrijven', v_id.kind, v_id.value))
        on conflict do nothing;
    end if;
  end loop;

  return jsonb_build_object('company_id', v_company, 'created', v_created, 'changed_fields', v_changed,
    'snapshot_id', v_snapshot, 'snapshot_new', v_last.id is null or v_last.content_hash <> v_hash);
end;
$$;

-- Seinlo's own do-not-contact mark (for example from an opt-out request). Server only.
create or replace function public.mark_do_not_contact(p_company uuid, p_reason text) returns void
language sql
set search_path = public
as $$
  update public.companies set do_not_contact = true, do_not_contact_reason = left(p_reason, 300), do_not_contact_at = now()
  where id = p_company;
$$;

-- Identifiers of real companies are readable for logged-in users (to show "KVK-nummer volgens de
-- website" and links to OpenStreetMap). Test data stays hidden.
create policy "logged-in read identifiers" on public.company_identifiers for select to authenticated
  using (exists (select 1 from public.companies c where c.id = company_id and not c.is_test));
grant select on public.company_identifiers to authenticated;

revoke all on function public.mark_do_not_contact(uuid, text) from public, anon, authenticated;
grant execute on function public.mark_do_not_contact(uuid, text) to service_role;
revoke all on function public.size_band_range(text, integer) from public, anon;
