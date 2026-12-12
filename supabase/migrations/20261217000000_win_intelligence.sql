-- Phase 9: win intelligence.
-- Every won or lost lead is recorded with the characteristics it had (signals, sector, size, score,
-- whether a website check or message was made). Each agency sees its own outcomes and revenue.
-- Across agencies only anonymous totals are shared, and only for groups with enough real data:
-- at least 5 different agencies and 40 decided leads. No deal values or company names ever leave
-- an agency.

-- ---------- Why a lead was lost, and why a lead was not a good fit ----------
alter table public.leads
  add column lost_reason text check (lost_reason in ('no_reply', 'no_budget', 'chose_other', 'not_now', 'not_a_fit', 'other')),
  add column feedback_reason text check (feedback_reason in ('wrong_sector', 'too_small', 'too_big', 'too_far', 'has_agency', 'signal_wrong', 'other'));
alter table public.lead_feedback
  add column reason text check (reason in ('wrong_sector', 'too_small', 'too_big', 'too_far', 'has_agency', 'signal_wrong', 'other'));
grant update (lost_reason, feedback_reason) on public.leads to authenticated;

-- A reason only belongs with its status or vote.
create or replace function public.leads_clear_reasons() returns trigger language plpgsql as $$
begin
  if new.status <> 'lost' then new.lost_reason := null; end if;
  if new.feedback is distinct from -1 then new.feedback_reason := null; end if;
  return new;
end $$;
create trigger leads_clear_reasons before insert or update on public.leads
  for each row execute function public.leads_clear_reasons();

-- ---------- Taking part in the anonymous insights ----------
alter table public.agency_profiles add column share_insights boolean not null default true;
grant update (share_insights) on public.agency_profiles to authenticated;

-- ---------- Outcomes ----------
create table public.lead_outcomes (
  lead_id uuid primary key references public.leads (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  outcome text not null check (outcome in ('won', 'lost')),
  decided_at timestamptz not null default now(),
  deal_value_cents bigint check (deal_value_cents >= 0),
  lost_reason text,
  -- Characteristics as they were when the outcome was first recorded.
  signal_types text[] not null default '{}',
  sector text,
  size_band text,
  province text,
  score_band text,
  had_audit boolean not null default false,
  audit_viewed boolean not null default false,
  had_outreach boolean not null default false,
  days_to_decision integer,
  is_test boolean not null default false
);
create index lead_outcomes_agency_idx on public.lead_outcomes (agency_id, decided_at desc);

-- The broad KVK sector (SBI section) from the main activity code.
create or replace function public.sbi_section(code text) returns text language sql immutable as $$
  select case
    when code is null or code !~ '^[0-9]{2}' then null
    when left(code, 2)::int between 1 and 3 then 'A'
    when left(code, 2)::int between 5 and 9 then 'B'
    when left(code, 2)::int between 10 and 33 then 'C'
    when left(code, 2)::int between 35 and 39 then 'D'
    when left(code, 2)::int between 41 and 43 then 'F'
    when left(code, 2)::int between 45 and 47 then 'G'
    when left(code, 2)::int between 49 and 53 then 'H'
    when left(code, 2)::int between 55 and 56 then 'I'
    when left(code, 2)::int between 58 and 63 then 'J'
    when left(code, 2)::int between 64 and 66 then 'K'
    when left(code, 2)::int = 68 then 'L'
    when left(code, 2)::int between 69 and 75 then 'M'
    when left(code, 2)::int between 77 and 82 then 'N'
    when left(code, 2)::int = 84 then 'O'
    when left(code, 2)::int = 85 then 'P'
    when left(code, 2)::int between 86 and 88 then 'Q'
    when left(code, 2)::int between 90 and 93 then 'R'
    when left(code, 2)::int between 94 and 96 then 'S'
    else 'X'
  end
$$;

-- Keeps lead_outcomes in step with the lead. Written by the database only.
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
    public.sbi_section(c.main_sbi),
    case when c.employees is null then null when c.employees <= 1 then '1' when c.employees <= 9 then '2-9'
         when c.employees <= 49 then '10-49' when c.employees <= 249 then '50-249' else '250+' end,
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

create trigger leads_sync_outcome after insert or update of status, deal_value_cents, lost_reason on public.leads
  for each row execute function public.leads_sync_outcome();

-- Outcomes that already exist.
update public.leads set status = status where status in ('won', 'lost');
insert into public.lead_outcomes (lead_id, agency_id, outcome)
  select l.id, l.agency_id, l.status::text from public.leads l
  where l.status in ('won', 'lost') and not exists (select 1 from public.lead_outcomes o where o.lead_id = l.id);

alter table public.lead_outcomes enable row level security;
create policy "members read own outcomes" on public.lead_outcomes for select to authenticated
  using (public.is_agency_member(agency_id) and not is_test);
grant select on public.lead_outcomes to authenticated;
grant all on public.lead_outcomes to service_role;

-- Feedback votes also keep their reason.
create or replace function public.lead_feedback_copy_reason() returns trigger language plpgsql as $$
begin
  if new.value is distinct from -1 then new.reason := null; end if;
  return new;
end $$;
create trigger lead_feedback_copy_reason before insert on public.lead_feedback
  for each row execute function public.lead_feedback_copy_reason();

-- ---------- Anonymous insights across agencies ----------
-- Returns counts per group, never single leads, companies, agencies or amounts. A group is only
-- returned when at least 5 agencies and 40 decided leads (or 40 votes) are behind it. The limits are
-- fixed here so no caller can lower them. Agencies that switched sharing off are left out.
create or replace function public.market_insights()
returns table (dimension text, value text, total integer, positive integer, agencies integer)
language sql stable security definer set search_path = public as $$
  with pool as (
    select o.* from public.lead_outcomes o
    join public.agency_profiles p on p.agency_id = o.agency_id
    where not o.is_test and p.share_insights
  ),
  votes as (
    select l.agency_id, l.feedback, coalesce((select array_agg(distinct s.type::text) from public.signals s where s.id = any (l.signal_ids)), '{}') as signal_types
    from public.leads l
    join public.agency_profiles p on p.agency_id = l.agency_id
    join public.companies c on c.id = l.company_id
    where l.feedback is not null and p.share_insights and not coalesce(c.is_test, false)
  ),
  grouped as (
    select 'all' as dimension, 'all' as value, count(*) as total, count(*) filter (where outcome = 'won') as positive, count(distinct agency_id) as agencies from pool
    union all
    select 'signal', t, count(*), count(*) filter (where outcome = 'won'), count(distinct agency_id) from pool, unnest(signal_types) t group by t
    union all
    select 'sector', sector, count(*), count(*) filter (where outcome = 'won'), count(distinct agency_id) from pool where sector is not null group by sector
    union all
    select 'size', size_band, count(*), count(*) filter (where outcome = 'won'), count(distinct agency_id) from pool where size_band is not null group by size_band
    union all
    select 'score', score_band, count(*), count(*) filter (where outcome = 'won'), count(distinct agency_id) from pool where score_band is not null group by score_band
    union all
    select 'audit', case when audit_viewed then 'viewed' when had_audit then 'made' else 'none' end, count(*), count(*) filter (where outcome = 'won'), count(distinct agency_id)
      from pool group by 2
    union all
    select 'feedback_all', 'all', count(*), count(*) filter (where feedback = 1), count(distinct agency_id) from votes
    union all
    select 'feedback_signal', t, count(*), count(*) filter (where feedback = 1), count(distinct agency_id) from votes, unnest(signal_types) t group by t
  )
  select dimension, value, total::int, positive::int, agencies::int from grouped
  where agencies >= 5 and total >= 40
$$;

revoke all on function public.market_insights() from public, anon;
grant execute on function public.market_insights() to authenticated, service_role;
revoke all on function public.leads_sync_outcome(), public.leads_clear_reasons(), public.lead_feedback_copy_reason() from public;
