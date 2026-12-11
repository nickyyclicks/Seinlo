-- Phase 4 and 5: signal detection and lead scoring.
-- Run once in the Supabase SQL editor, after 20261212000000_company_data.sql.

-- ---------- Signals ----------

-- New signal type: missing SEO fundamentals. Website health keeps the existing 'speed' type.
alter type public.signal_type add value if not exists 'seo';

alter table public.signals
  -- Which detector found it (website_health, seo_basics, ...) and which version of its rules.
  add column detector text not null default 'legacy' check (detector ~ '^[a-z_]{2,40}$'),
  add column detector_version smallint not null default 1,
  -- How sure the detector is, 0 to 1. Measured facts score high, guesses from text lower.
  add column confidence numeric(3, 2) not null default 0.5 check (confidence between 0 and 1),
  -- Extra facts for filtering and display (for example the issue codes or the matched job titles).
  add column metadata jsonb not null default '{}',
  -- Identifies "the same finding" so a re-check updates it instead of adding a duplicate.
  add column fingerprint text not null default '' check (char_length(fingerprint) <= 200),
  add column last_seen_at timestamptz not null default now(),
  -- Set when a later check no longer finds it (fixed website, vacancy closed).
  add column resolved_at timestamptz,
  add column run_id bigint references public.job_runs (id) on delete set null,
  add column is_test boolean not null default false;

create unique index signals_open_unique on public.signals (company_id, detector, fingerprint) where resolved_at is null;
create index signals_open_company_idx on public.signals (company_id) where resolved_at is null;

-- Signals of test companies are never shown to users.
drop policy if exists "logged-in read signals" on public.signals;
create policy "logged-in read signals" on public.signals for select to authenticated using (not is_test);

-- Company websites are now a working source (website checks are kept as snapshots, kind 'website').
update public.data_sources set status = 'active',
  notes = 'Seinlo controleert de homepage, robots.txt, sitemap en vacaturepagina. Respecteert robots.txt.'
 where id = 'website';

-- Stores one finding. Same detector + fingerprint while still open: refresh it. Otherwise close the
-- detector's older open findings for this company (they are replaced) and add the new one.
create or replace function public.record_signal(
  p_company uuid, p_type public.signal_type, p_detector text, p_version smallint, p_fingerprint text,
  p_summary text, p_source_name text, p_source_url text, p_evidence jsonb, p_confidence numeric,
  p_metadata jsonb, p_expires timestamptz, p_run bigint, p_is_test boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  select id into v_id from public.signals
   where company_id = p_company and detector = p_detector and fingerprint = p_fingerprint and resolved_at is null;
  if v_id is not null then
    update public.signals set
      last_seen_at = now(), summary = p_summary, source_url = p_source_url, evidence = p_evidence,
      confidence = p_confidence, metadata = p_metadata, detector_version = p_version, expires_at = p_expires, run_id = p_run
     where id = v_id;
    return jsonb_build_object('signal_id', v_id, 'created', false);
  end if;

  update public.signals set resolved_at = now()
   where company_id = p_company and detector = p_detector and resolved_at is null;

  insert into public.signals (company_id, type, detector, detector_version, fingerprint, summary, source_name, source_url,
                              evidence, confidence, metadata, expires_at, run_id, is_test)
  values (p_company, p_type, p_detector, p_version, p_fingerprint, p_summary, p_source_name, p_source_url,
          p_evidence, p_confidence, p_metadata, p_expires, p_run, p_is_test)
  returning id into v_id;
  return jsonb_build_object('signal_id', v_id, 'created', true);
end;
$$;

-- A detector checked this company and found nothing: close its open findings.
create or replace function public.close_signals(p_company uuid, p_detector text)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.signals set resolved_at = now()
   where company_id = p_company and detector = p_detector and resolved_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- Lead scores ----------

-- Every score Seinlo calculates, also for companies that did not make the shortlist, so the method
-- can be checked and improved later. components holds each part of the score with its reason.
create table public.lead_scores (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  score smallint not null check (score between 0 and 100),
  method_version text not null check (char_length(method_version) <= 20),
  components jsonb not null,
  signal_ids uuid[] not null default '{}',
  explanation text not null check (char_length(explanation) <= 2000),
  -- Why the company cannot be a lead (no-advertising mark, outside the region, ...). Score is then 0.
  excluded_reason text check (char_length(excluded_reason) <= 200),
  run_id bigint references public.job_runs (id) on delete set null,
  is_test boolean not null default false,
  computed_at timestamptz not null default now()
);
create index lead_scores_agency_company_idx on public.lead_scores (agency_id, company_id, computed_at desc);

alter table public.leads add column score_id uuid references public.lead_scores (id) on delete set null;

-- ---------- Feedback ----------

-- Each thumbs up or down, with the score it was given on. leads.feedback keeps the latest value.
create table public.lead_feedback (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  value smallint check (value in (-1, 1)),
  score_id uuid references public.lead_scores (id) on delete set null,
  created_at timestamptz not null default now()
);
create index lead_feedback_agency_idx on public.lead_feedback (agency_id, created_at desc);

-- ---------- Access ----------

alter table public.lead_scores enable row level security;
alter table public.lead_feedback enable row level security;

create policy "members read scores" on public.lead_scores for select to authenticated
  using (public.is_agency_member(agency_id) and not is_test);
create policy "members read feedback" on public.lead_feedback for select to authenticated
  using (public.is_agency_member(agency_id));
create policy "members add feedback" on public.lead_feedback for insert to authenticated
  with check (public.is_agency_member(agency_id)
              and exists (select 1 from public.leads l where l.id = lead_id and l.agency_id = lead_feedback.agency_id));

grant select on public.lead_scores to authenticated;
grant select, insert on public.lead_feedback to authenticated;
grant all on public.lead_scores, public.lead_feedback to service_role;

revoke all on function public.record_signal(uuid, public.signal_type, text, smallint, text, text, text, text, jsonb, numeric, jsonb, timestamptz, bigint, boolean) from public, anon, authenticated;
revoke all on function public.close_signals(uuid, text) from public, anon, authenticated;
grant execute on function public.record_signal(uuid, public.signal_type, text, smallint, text, text, text, text, jsonb, numeric, jsonb, timestamptz, bigint, boolean) to service_role;
grant execute on function public.close_signals(uuid, text) to service_role;

-- Test data clean-up now also removes test signals and scores (companies cascade).
create or replace function public.delete_test_signal_data()
returns void language sql security definer set search_path = public as $$
  delete from public.lead_scores where is_test;
  delete from public.signals where is_test;
$$;
revoke all on function public.delete_test_signal_data() from public, anon, authenticated;
grant execute on function public.delete_test_signal_data() to service_role;
