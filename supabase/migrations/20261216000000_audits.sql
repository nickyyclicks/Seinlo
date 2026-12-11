-- Phase 8: branded website checks with a public link and view tracking.
-- A check holds real measurements only (Google Lighthouse and Seinlo's own look at the homepage).
-- The public page is served by the server using public_token; the browser never reads these tables
-- directly without logging in.

-- ---------- Branding in the agency profile ----------
alter table public.agency_profiles
  add column contact_email text check (char_length(contact_email) <= 200 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column contact_phone text check (char_length(contact_phone) <= 40),
  -- A small logo, stored as a data address (PNG, JPEG or WebP, at most about 300 kB).
  add column logo_data text check (char_length(logo_data) <= 420000 and logo_data ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$');

grant update (contact_email, contact_phone, logo_data) on public.agency_profiles to authenticated;

-- ---------- Extra fields on audits ----------
alter table public.audits
  add column company_name text check (char_length(company_name) <= 200),
  -- Screenshots made by Google Lighthouse: { mobile, desktop } as data addresses. Kept out of lists.
  add column screenshots jsonb not null default '{}';

alter table public.audits alter column created_by set default auth.uid();

-- Members may save checks for their own agency, as themselves. A check linked to a lead must be a
-- lead of the same agency, and never for a company that wants no unsolicited advertising.
create or replace function public.audits_check_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid;
  v_company uuid;
  v_non_mailing boolean;
begin
  if new.lead_id is not null then
    select l.agency_id, l.company_id, c.non_mailing into v_agency, v_company, v_non_mailing
    from public.leads l join public.companies c on c.id = l.company_id
    where l.id = new.lead_id;
    if v_agency is null or v_agency <> new.agency_id then
      raise exception 'Deze lead hoort niet bij dit bureau.';
    end if;
    if v_non_mailing then
      raise exception 'Dit bedrijf wil geen ongevraagde reclame.';
    end if;
    new.company_id := v_company;
  end if;
  return new;
end $$;

create trigger audits_check_insert before insert on public.audits
  for each row execute function public.audits_check_insert();

create policy "members add audits" on public.audits for insert to authenticated
  with check (public.is_agency_member(agency_id) and created_by = auth.uid());

grant insert, delete on public.audits to authenticated;
grant all on public.audits, public.audit_views to service_role;
