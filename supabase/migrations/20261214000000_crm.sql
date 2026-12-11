-- Phase 6: the simple CRM.
-- Who in the team picks up a lead, and a history of every status change, assignment and deal value,
-- so each lead's timeline shows what happened and who did it.

-- ---------- Who picks up a lead ----------
alter table public.leads add column assigned_to uuid references auth.users (id) on delete set null;
create index leads_agency_assigned_idx on public.leads (agency_id, assigned_to);
grant update (assigned_to) on public.leads to authenticated;

-- A lead can only be given to someone in the same agency.
create or replace function public.leads_check_assignee()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to
     and not exists (select 1 from public.agency_members m where m.agency_id = new.agency_id and m.user_id = new.assigned_to) then
    raise exception 'Deze persoon hoort niet bij dit bureau.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger leads_check_assignee before update of assigned_to on public.leads
  for each row execute function public.leads_check_assignee();

-- ---------- Lead history ----------
create table public.lead_events (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('status', 'assigned', 'deal')),
  from_value text check (char_length(from_value) <= 100),
  to_value text check (char_length(to_value) <= 100),
  created_at timestamptz not null default now()
);
create index lead_events_lead_idx on public.lead_events (lead_id, created_at desc);

alter table public.lead_events enable row level security;
create policy "members read lead events" on public.lead_events for select to authenticated
  using (public.is_agency_member(agency_id));
grant select on public.lead_events to authenticated;
grant all on public.lead_events to service_role;

-- Written by the database itself after every change, so the history cannot be skipped or edited.
create or replace function public.leads_log_changes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.lead_events (lead_id, agency_id, user_id, kind, from_value, to_value)
    values (new.id, new.agency_id, auth.uid(), 'status', old.status::text, new.status::text);
  end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.lead_events (lead_id, agency_id, user_id, kind, from_value, to_value)
    values (new.id, new.agency_id, auth.uid(), 'assigned', old.assigned_to::text, new.assigned_to::text);
  end if;
  if new.deal_value_cents is distinct from old.deal_value_cents then
    insert into public.lead_events (lead_id, agency_id, user_id, kind, from_value, to_value)
    values (new.id, new.agency_id, auth.uid(), 'deal', old.deal_value_cents::text, new.deal_value_cents::text);
  end if;
  return null;
end;
$$;
create trigger leads_log_changes after update on public.leads
  for each row execute function public.leads_log_changes();

revoke all on function public.leads_check_assignee(), public.leads_log_changes() from public;
