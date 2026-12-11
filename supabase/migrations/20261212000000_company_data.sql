-- Phase 3: the Dutch company database and the data ingestion foundation.
--
-- * data_sources: every place Seinlo gets company data from (KVK first; TenderNed, job listings,
--   news and company websites later), with its status.
-- * companies: one row per real company, filled from all sources. Deduplicated through
--   company_identifiers (KVK number, branch number, website domain, ...).
-- * company_snapshots: the raw record each source returned, kept only when it changed. Together
--   with company_field_changes this is the company's history: what changed, when, and according
--   to which source.
-- * company_duplicate_candidates: records that look like the same company but could not be joined
--   safely. They are kept for review instead of being merged automatically.
-- * postcode_areas: postcode to city, municipality and province (from PDOK, the government's
--   free location service), cached so each postcode is looked up once.
--
-- Data from the KVK test environment (fictional companies) is marked is_test and never shown to
-- logged-in users. Only the server (service role) writes any of this.

-- ---------- Sources ----------
create table public.data_sources (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null,
  kind text not null check (kind in ('registry', 'tenders', 'jobs', 'news', 'website')),
  status text not null default 'planned' check (status in ('active', 'planned', 'paused')),
  homepage text,
  notes text check (char_length(notes) <= 2000),
  last_run_at timestamptz
);

insert into public.data_sources (id, name, kind, status, homepage, notes) values
  ('kvk', 'KVK Handelsregister', 'registry', 'active', 'https://developers.kvk.nl',
   'Zoeken (gratis) en Basisprofiel (2 cent per opvraging) via de KVK API. Zonder eigen sleutel draait Seinlo op de KVK-testomgeving met fictieve bedrijven.'),
  ('tenderned', 'TenderNed', 'tenders', 'planned', 'https://www.tenderned.nl', null),
  ('jobs', 'Vacatures', 'jobs', 'planned', null, null),
  ('news', 'Bedrijfsnieuws', 'news', 'planned', null, null),
  ('website', 'Bedrijfswebsites', 'website', 'planned', null, null);

-- ---------- Companies ----------
-- The Phase 1 table is extended; existing columns keep their meaning.
alter table public.companies drop constraint if exists companies_website_domain_key;

alter table public.companies
  add column name_normalized text,
  add column legal_form text check (char_length(legal_form) <= 100),
  add column street text check (char_length(street) <= 200),
  add column house_number text check (char_length(house_number) <= 20),
  add column postcode text check (postcode ~ '^[1-9][0-9]{3}[A-Z]{2}$'),
  add column municipality text check (char_length(municipality) <= 100),
  add column main_sbi text check (main_sbi ~ '^[0-9]{2,6}$'),
  add column employees integer check (employees between 0 and 1000000),
  add column websites text[] not null default '{}',
  add column is_active boolean not null default true,
  -- KVK: the company does not want unsolicited advertising (indNonMailing). Seinlo never drafts
  -- outreach to these companies.
  add column non_mailing boolean not null default false,
  add column sources text[] not null default '{}',
  add column is_test boolean not null default false,
  add column first_seen_at timestamptz not null default now(),
  add column last_seen_at timestamptz not null default now();

alter table public.companies
  add constraint companies_province_valid check (province is null or province in (
    'Groningen', 'Friesland', 'Drenthe', 'Overijssel', 'Flevoland', 'Gelderland',
    'Utrecht', 'Noord-Holland', 'Zuid-Holland', 'Zeeland', 'Noord-Brabant', 'Limburg')),
  add constraint companies_sbi_valid check (sbi_codes <@ array[]::text[] or array_to_string(sbi_codes, ',') ~ '^[0-9]{2,6}(,[0-9]{2,6})*$'),
  add constraint companies_websites_len check (cardinality(websites) <= 20);

create index companies_name_postcode_idx on public.companies (name_normalized, postcode);
create index companies_registered_idx on public.companies (registered_on desc) where not is_test;
create index companies_main_sbi_idx on public.companies (main_sbi);

-- Every way a company can be recognised. One identifier belongs to one company.
create table public.company_identifiers (
  kind text not null check (kind in ('kvk', 'vestiging', 'domain', 'tenderned')),
  value text not null check (char_length(value) between 1 and 200),
  company_id uuid not null references public.companies (id) on delete cascade,
  source_id text not null references public.data_sources (id),
  created_at timestamptz not null default now(),
  primary key (kind, value)
);
create index company_identifiers_company_idx on public.company_identifiers (company_id);

create table public.company_duplicate_candidates (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  other_company_id uuid not null references public.companies (id) on delete cascade,
  reason text not null check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (company_id, other_company_id),
  check (company_id <> other_company_id)
);

-- ---------- History ----------
alter table public.company_snapshots drop constraint if exists company_snapshots_kind_check;
alter table public.company_snapshots
  add constraint company_snapshots_kind_check check (kind in ('website', 'kvk', 'jobs', 'tender', 'news')),
  add column source_id text references public.data_sources (id),
  add column run_id bigint references public.job_runs (id) on delete set null,
  add column is_test boolean not null default false,
  add column last_seen_at timestamptz not null default now();

create table public.company_field_changes (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  field text not null check (char_length(field) <= 40),
  old_value jsonb,
  new_value jsonb,
  changed_at timestamptz not null default now(),
  source_id text not null references public.data_sources (id),
  snapshot_id uuid references public.company_snapshots (id) on delete set null
);
create index company_field_changes_company_idx on public.company_field_changes (company_id, changed_at desc);

-- ---------- Runs ----------
alter table public.job_runs
  add column source_id text references public.data_sources (id),
  add column is_test boolean not null default false;

-- ---------- Postcodes ----------
create table public.postcode_areas (
  postcode text primary key check (postcode ~ '^[1-9][0-9]{3}[A-Z]{2}$'),
  city text,
  municipality text,
  province text,
  fetched_at timestamptz not null default now()
);

-- ---------- Recording facts from a source ----------
-- Called by the server for every company a source returns. In one transaction it finds the
-- company (KVK number, then branch number, then website domain, then name + postcode), creates
-- or updates it, logs every changed field, keeps the raw record when it differs from the last one,
-- and notes identifiers that point at another company as a possible duplicate.
--
-- p_facts: { kvk_number, vestiging, name, name_normalized, legal_form, street, house_number,
--   postcode, city, municipality, province, sbi_codes, main_sbi, employees, registered_on,
--   is_active, non_mailing, websites, website_domain }  (validated by the server first)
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
  v_fields text[] := array['name', 'legal_form', 'street', 'house_number', 'postcode', 'city', 'municipality',
    'province', 'sbi_codes', 'main_sbi', 'employees', 'registered_on', 'is_active', 'non_mailing', 'websites', 'website_domain'];
begin
  if coalesce(trim(p_facts->>'name'), '') = '' then
    raise exception 'record_company_facts: name is required';
  end if;

  -- Identifiers this record carries, strongest first.
  if p_facts ? 'kvk_number' and p_facts->>'kvk_number' is not null then
    v_ids := v_ids || jsonb_build_object('kind', 'kvk', 'value', p_facts->>'kvk_number');
  end if;
  if p_facts ? 'vestiging' and p_facts->>'vestiging' is not null then
    v_ids := v_ids || jsonb_build_object('kind', 'vestiging', 'value', p_facts->>'vestiging');
  end if;
  if p_facts ? 'website_domain' and p_facts->>'website_domain' is not null then
    v_ids := v_ids || jsonb_build_object('kind', 'domain', 'value', p_facts->>'website_domain');
  end if;

  -- 1. Find the company.
  for v_id in select x->>'kind' as kind, x->>'value' as value from jsonb_array_elements(v_ids) x loop
    select company_id into v_company from public.company_identifiers where kind = v_id.kind and value = v_id.value;
    exit when v_company is not null;
  end loop;
  if v_company is null and p_facts->>'postcode' is not null and p_facts->>'name_normalized' is not null then
    select id into v_company from public.companies
      where name_normalized = p_facts->>'name_normalized' and postcode = p_facts->>'postcode' and is_test = p_is_test
      limit 1;
  end if;
  -- Two different KVK numbers are never the same company, whatever else they share.
  if v_company is not null and p_facts->>'kvk_number' is not null and exists (
    select 1 from public.companies where id = v_company and kvk_number is not null and kvk_number <> p_facts->>'kvk_number'
  ) then
    v_company := null;
  end if;

  -- 2. Create or update it.
  if v_company is null then
    insert into public.companies (kvk_number, name, name_normalized, is_test, sources)
      values (p_facts->>'kvk_number', p_facts->>'name', p_facts->>'name_normalized', p_is_test, array[p_source])
      returning id into v_company;
    v_created := true;
  end if;

  select * into v_old from public.companies where id = v_company for update;

  -- 3. Keep the raw record when it differs from the last one from this source.
  select id, content_hash into v_last from public.company_snapshots
    where company_id = v_company and source_id = p_source order by taken_at desc limit 1;
  if v_last.id is not null and v_last.content_hash = v_hash then
    update public.company_snapshots set last_seen_at = now() where id = v_last.id;
    v_snapshot := v_last.id;
  else
    insert into public.company_snapshots (company_id, kind, source_url, content_hash, data, source_id, run_id, is_test)
      values (v_company, p_kind, p_source_url, v_hash, p_raw, p_source, p_run, p_is_test)
      returning id into v_snapshot;
  end if;

  -- 4. Apply the facts and log each change. A missing fact never erases a known value.
  foreach v_field in array v_fields loop
    if not (p_facts ? v_field) or p_facts->v_field = 'null'::jsonb then
      continue;
    end if;
    v_new := p_facts->v_field;
    if to_jsonb(v_old) -> v_field is distinct from v_new then
      if not v_created then
        insert into public.company_field_changes (company_id, field, old_value, new_value, source_id, snapshot_id)
          values (v_company, v_field, to_jsonb(v_old) -> v_field, v_new, p_source, v_snapshot);
        v_changed := v_changed + 1;
      end if;
    end if;
  end loop;

  update public.companies c set
    name = coalesce(p_facts->>'name', c.name),
    name_normalized = coalesce(p_facts->>'name_normalized', c.name_normalized),
    kvk_number = coalesce(c.kvk_number, p_facts->>'kvk_number'),
    legal_form = coalesce(p_facts->>'legal_form', c.legal_form),
    street = coalesce(p_facts->>'street', c.street),
    house_number = coalesce(p_facts->>'house_number', c.house_number),
    postcode = coalesce(p_facts->>'postcode', c.postcode),
    city = coalesce(p_facts->>'city', c.city),
    municipality = coalesce(p_facts->>'municipality', c.municipality),
    province = coalesce(p_facts->>'province', c.province),
    sbi_codes = case when p_facts ? 'sbi_codes' and jsonb_typeof(p_facts->'sbi_codes') = 'array'
      then array(select jsonb_array_elements_text(p_facts->'sbi_codes')) else c.sbi_codes end,
    main_sbi = coalesce(p_facts->>'main_sbi', c.main_sbi),
    employees = coalesce((p_facts->>'employees')::int, c.employees),
    registered_on = coalesce((p_facts->>'registered_on')::date, c.registered_on),
    is_active = coalesce((p_facts->>'is_active')::boolean, c.is_active),
    non_mailing = coalesce((p_facts->>'non_mailing')::boolean, c.non_mailing),
    websites = case when p_facts ? 'websites' and jsonb_typeof(p_facts->'websites') = 'array'
      then array(select jsonb_array_elements_text(p_facts->'websites')) else c.websites end,
    website_domain = coalesce(p_facts->>'website_domain', c.website_domain),
    sources = case when p_source = any(c.sources) then c.sources else c.sources || p_source end,
    last_seen_at = now()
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

-- Removes everything that came from the KVK test environment.
create or replace function public.delete_test_company_data() returns integer
language sql
set search_path = public
as $$
  with gone as (delete from public.companies where is_test returning 1) select count(*)::int from gone;
$$;

-- ---------- Security ----------
alter table public.data_sources enable row level security;
alter table public.company_identifiers enable row level security;
alter table public.company_duplicate_candidates enable row level security;
alter table public.company_field_changes enable row level security;
alter table public.postcode_areas enable row level security;

-- Logged-in users see real companies only, never the fictional test data.
drop policy "logged-in read companies" on public.companies;
create policy "logged-in read companies" on public.companies for select to authenticated using (not is_test);
drop policy "logged-in read snapshots" on public.company_snapshots;
create policy "logged-in read snapshots" on public.company_snapshots for select to authenticated using (not is_test);
create policy "logged-in read sources" on public.data_sources for select to authenticated using (true);
create policy "logged-in read changes" on public.company_field_changes for select to authenticated
  using (exists (select 1 from public.companies c where c.id = company_id and not c.is_test));
-- company_identifiers, company_duplicate_candidates and postcode_areas: server only, no policies.

grant select on public.data_sources, public.company_field_changes to authenticated;
grant all on public.data_sources, public.company_identifiers, public.company_duplicate_candidates,
  public.company_field_changes, public.postcode_areas to service_role;
grant usage, select on all sequences in schema public to service_role;

revoke all on function public.record_company_facts(text, bigint, text, text, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.delete_test_company_data() from public, anon, authenticated;
grant execute on function public.record_company_facts(text, bigint, text, text, jsonb, jsonb, boolean) to service_role;
grant execute on function public.delete_test_company_data() to service_role;
