-- Phase 7: personal outreach drafts.
-- Seinlo writes a first message, a follow-up, a short call script and a short explanation for one
-- lead at a time. Every draft is generated twice (je and u) and stored as two rows that share a
-- batch_id, so the je/u toggle is instant. Nothing is ever sent from Seinlo: people copy the text
-- and send it themselves.

-- ---------- Writing style in the agency profile ----------
alter table public.agency_profiles
  add column writing_sample text check (char_length(writing_sample) <= 3000);
grant update (writing_sample) on public.agency_profiles to authenticated;

-- ---------- Extra fields on messages ----------
alter table public.messages
  add column batch_id uuid,
  add column subject text check (char_length(subject) <= 200),
  add column follow_up text check (char_length(follow_up) <= 4000),
  add column explanation text check (char_length(explanation) <= 2000),
  -- Facts the draft was built on, and anything the server's checks still flagged: [{...}]
  add column facts jsonb not null default '[]',
  add column warnings jsonb not null default '[]',
  add column edited_at timestamptz;

alter table public.messages alter column created_by set default auth.uid();
create index messages_batch_idx on public.messages (batch_id);
create index messages_agency_created_idx on public.messages (agency_id, created_at desc);

-- Members may add drafts for leads of their own agency, as themselves, but never for a company that
-- told the KVK it does not want unsolicited advertising.
create or replace function public.messages_check_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid;
  v_non_mailing boolean;
begin
  select l.agency_id, c.non_mailing into v_agency, v_non_mailing
  from public.leads l join public.companies c on c.id = l.company_id
  where l.id = new.lead_id;
  if v_agency is null or v_agency <> new.agency_id then
    raise exception 'Deze lead hoort niet bij dit bureau.';
  end if;
  if v_non_mailing then
    raise exception 'Dit bedrijf wil geen ongevraagde reclame.';
  end if;
  return new;
end $$;

create trigger messages_check_insert before insert on public.messages
  for each row execute function public.messages_check_insert();

create policy "members add messages" on public.messages for insert to authenticated
  with check (public.is_agency_member(agency_id) and created_by = auth.uid());
create policy "members edit messages" on public.messages for update to authenticated
  using (public.is_agency_member(agency_id)) with check (public.is_agency_member(agency_id));

grant insert on public.messages to authenticated;
grant update (body, subject, follow_up, call_script, explanation, edited_at) on public.messages to authenticated;
grant all on public.messages to service_role;
