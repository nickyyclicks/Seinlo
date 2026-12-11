-- Phase 1: the core schema for the whole business plan.
--
-- Two kinds of data:
--  * Shared market data (companies, snapshots, events, signals): public business information that
--    Seinlo collects once for everyone. Logged-in users may read it; only the server (background jobs,
--    using the service role) writes it. Every signal and event stores where it came from.
--  * Agency data (profile, leads, tracking, messages, audits, usage): private to one agency,
--    enforced with Row Level Security through public.is_agency_member().
--
-- Server-only tables (free website checks, job runs) are not reachable from the browser at all.

-- ---------- Shared helpers ----------

create type public.signal_type as enum ('new', 'job', 'speed', 'grow', 'tender');
create type public.lead_status as enum ('new', 'contacted', 'meeting', 'won', 'lost');
create type public.formality as enum ('je', 'u');

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Seats and tracking limits per plan. During the trial the plan the user picked applies.
create or replace function public.effective_plan(p_agency uuid)
returns public.plan_id language sql stable security definer set search_path = public as $$
  select case when plan = 'trial' then chosen_plan else plan end from public.agencies where id = p_agency;
$$;

create or replace function public.seat_limit(p_agency uuid)
returns int language sql stable security definer set search_path = public as $$
  select case public.effective_plan(p_agency) when 'agency' then 5 else 1 end;
$$;

create or replace function public.tracking_limit(p_agency uuid)
returns int language sql stable security definer set search_path = public as $$
  select case public.effective_plan(p_agency) when 'agency' then 500 else 50 end;
$$;

-- ---------- Agency profile (what the agency offers; filled by onboarding) ----------

create table public.agency_profiles (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  website text check (char_length(website) <= 300),
  services text[] not null default '{}',
  ideal_clients text check (char_length(ideal_clients) <= 2000),
  provinces text[] not null default '{}',
  tone text check (char_length(tone) <= 500),
  default_formality public.formality not null default 'je',
  brand_color text check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  logo_path text check (char_length(logo_path) <= 300),
  onboarded_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger agency_profiles_touch before update on public.agency_profiles
  for each row execute function public.touch_updated_at();

-- Every agency gets an (empty) profile row.
create or replace function public.create_agency_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.agency_profiles (agency_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger agencies_create_profile after insert on public.agencies
  for each row execute function public.create_agency_profile();
insert into public.agency_profiles (agency_id) select id from public.agencies on conflict do nothing;

-- ---------- Shared market data ----------

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  kvk_number text unique check (kvk_number ~ '^[0-9]{8}$'),
  name text not null check (char_length(name) between 1 and 300),
  website_domain text unique check (website_domain = lower(website_domain)),
  city text,
  province text,
  sbi_codes text[] not null default '{}',
  registered_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_province_idx on public.companies (province);
create trigger companies_touch before update on public.companies
  for each row execute function public.touch_updated_at();

-- Weekly snapshots of a company's website and public records. Raw facts only.
create table public.company_snapshots (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null check (kind in ('website', 'kvk', 'jobs')),
  taken_at timestamptz not null default now(),
  source_url text not null,
  content_hash text,
  data jsonb not null default '{}'
);
create index company_snapshots_company_idx on public.company_snapshots (company_id, kind, taken_at desc);

-- Meaningful changes detected between snapshots; this is the company timeline.
create table public.company_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  kind text not null check (char_length(kind) <= 60),
  description text not null check (char_length(description) <= 500),
  source_url text not null,
  before_snapshot_id uuid references public.company_snapshots (id) on delete set null,
  after_snapshot_id uuid references public.company_snapshots (id) on delete set null
);
create index company_events_company_idx on public.company_events (company_id, occurred_at desc);

-- Signals that a company may need marketing help. Always with a source.
create table public.signals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  type public.signal_type not null,
  detected_at timestamptz not null default now(),
  summary text not null check (char_length(summary) <= 500),
  source_name text not null check (char_length(source_name) <= 60),
  source_url text not null,
  evidence jsonb not null default '{}',
  expires_at timestamptz
);
create index signals_company_idx on public.signals (company_id, detected_at desc);
create index signals_type_idx on public.signals (type, detected_at desc);

-- ---------- Agency data ----------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  score smallint not null check (score between 0 and 100),
  reason text not null check (char_length(reason) <= 1000),
  signal_ids uuid[] not null default '{}',
  status public.lead_status not null default 'new',
  feedback smallint check (feedback in (-1, 1)),
  deal_value_cents bigint check (deal_value_cents >= 0),
  notes text check (char_length(notes) <= 5000),
  shortlisted_on date not null default (now() at time zone 'Europe/Amsterdam')::date,
  status_changed_at timestamptz not null default now(),
  won_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, company_id)
);
create index leads_agency_day_idx on public.leads (agency_id, shortlisted_on desc, score desc);
create index leads_agency_status_idx on public.leads (agency_id, status);

create or replace function public.leads_before_update()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    new.won_at := case when new.status = 'won' then now() else null end;
  end if;
  return new;
end;
$$;
create trigger leads_before_update before update on public.leads
  for each row execute function public.leads_before_update();

-- Companies an agency follows for change alerts (limited per plan).
create table public.tracked_companies (
  agency_id uuid not null references public.agencies (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (agency_id, company_id)
);

create or replace function public.check_tracking_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.tracked_companies where agency_id = new.agency_id) >= public.tracking_limit(new.agency_id) then
    raise exception 'tracking_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger tracked_companies_limit before insert on public.tracked_companies
  for each row execute function public.check_tracking_limit();

-- AI-drafted first messages, linked to the lead they were written for.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  formality public.formality not null,
  body text not null check (char_length(body) <= 4000),
  call_script text check (char_length(call_script) <= 4000),
  signal_ids uuid[] not null default '{}',
  model text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index messages_lead_idx on public.messages (lead_id, created_at desc);

-- Branded website audits. The public page is served by the server using public_token.
create table public.audits (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  company_id uuid references public.companies (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  url text not null check (char_length(url) <= 500),
  public_token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  results jsonb not null default '{}',
  quick_wins jsonb not null default '[]',
  screenshot_path text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index audits_agency_idx on public.audits (agency_id, created_at desc);

create table public.audit_views (
  id bigint generated always as identity primary key,
  audit_id uuid not null references public.audits (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  visitor_hash text
);
create index audit_views_audit_idx on public.audit_views (audit_id, viewed_at desc);

-- Usage per agency, for plan limits (AI messages, audits, leads per month).
create table public.usage_events (
  id bigint generated always as identity primary key,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  kind text not null check (kind in ('lead', 'message', 'audit', 'profile')),
  created_at timestamptz not null default now()
);
create index usage_events_agency_idx on public.usage_events (agency_id, kind, created_at desc);

-- ---------- Server-only tables ----------

-- Free website checks from visitors without an account (lead magnet). Never exposed to the browser.
create table public.free_checks (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  visitor_hash text not null,
  public_token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  results jsonb not null default '{}',
  quick_wins jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index free_checks_visitor_idx on public.free_checks (visitor_hash, created_at desc);

-- One row per background job run (KVK import, snapshots, scoring, morning email).
create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  stats jsonb not null default '{}',
  error text
);
create index job_runs_job_idx on public.job_runs (job, started_at desc);

-- ---------- Row Level Security ----------

alter table public.agency_profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_snapshots enable row level security;
alter table public.company_events enable row level security;
alter table public.signals enable row level security;
alter table public.leads enable row level security;
alter table public.tracked_companies enable row level security;
alter table public.messages enable row level security;
alter table public.audits enable row level security;
alter table public.audit_views enable row level security;
alter table public.usage_events enable row level security;
alter table public.free_checks enable row level security;
alter table public.job_runs enable row level security;

-- Shared market data: readable when logged in.
create policy "logged-in read companies" on public.companies for select to authenticated using (true);
create policy "logged-in read snapshots" on public.company_snapshots for select to authenticated using (true);
create policy "logged-in read events" on public.company_events for select to authenticated using (true);
create policy "logged-in read signals" on public.signals for select to authenticated using (true);

-- Agency data: only members of that agency.
create policy "members read profile" on public.agency_profiles for select to authenticated using (public.is_agency_member(agency_id));
create policy "members update profile" on public.agency_profiles for update to authenticated
  using (public.is_agency_member(agency_id)) with check (public.is_agency_member(agency_id));

create policy "members read leads" on public.leads for select to authenticated using (public.is_agency_member(agency_id));
create policy "members update leads" on public.leads for update to authenticated
  using (public.is_agency_member(agency_id)) with check (public.is_agency_member(agency_id));

create policy "members read tracking" on public.tracked_companies for select to authenticated using (public.is_agency_member(agency_id));
create policy "members add tracking" on public.tracked_companies for insert to authenticated with check (public.is_agency_member(agency_id));
create policy "members remove tracking" on public.tracked_companies for delete to authenticated using (public.is_agency_member(agency_id));

create policy "members read messages" on public.messages for select to authenticated using (public.is_agency_member(agency_id));

create policy "members read audits" on public.audits for select to authenticated using (public.is_agency_member(agency_id));
create policy "members delete audits" on public.audits for delete to authenticated using (public.is_agency_member(agency_id));
create policy "members read audit views" on public.audit_views for select to authenticated
  using (exists (select 1 from public.audits a where a.id = audit_id and public.is_agency_member(a.agency_id)));

create policy "members read usage" on public.usage_events for select to authenticated using (public.is_agency_member(agency_id));

-- No policies on free_checks and job_runs: only the server (service role) uses them.

-- ---------- Privileges ----------
-- Newer Supabase projects do not grant table access automatically. RLS above still applies.

grant select on public.companies, public.company_snapshots, public.company_events, public.signals to authenticated;
grant select on public.agency_profiles, public.leads, public.tracked_companies, public.messages,
  public.audits, public.audit_views, public.usage_events to authenticated;
grant update (website, services, ideal_clients, provinces, tone, default_formality, brand_color, logo_path)
  on public.agency_profiles to authenticated;
grant update (status, feedback, deal_value_cents, notes) on public.leads to authenticated;
grant insert, delete on public.tracked_companies to authenticated;
grant delete on public.audits to authenticated;

-- The server (background jobs and AI calls) uses the service role, which bypasses RLS.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
