-- Phase 1: agency workspaces with colleagues.
-- The owner makes an invite link (no e-mail is sent by Seinlo; the owner shares the link).
-- A new user who signs up through that link joins the agency instead of getting their own.
-- Seats per plan: Freelancer 1, Bureau 5 (open invites count as seats).

revoke all on function public.effective_plan(uuid) from public;
revoke all on function public.seat_limit(uuid) from public;
revoke all on function public.tracking_limit(uuid) from public;
grant execute on function public.effective_plan(uuid), public.seat_limit(uuid), public.tracking_limit(uuid) to authenticated;

create table public.agency_invites (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz
);
create index agency_invites_agency_idx on public.agency_invites (agency_id);

alter table public.agency_invites enable row level security;
create policy "owners read invites" on public.agency_invites for select to authenticated using (public.is_agency_owner(agency_id));
create policy "owners revoke invites" on public.agency_invites for delete to authenticated using (public.is_agency_owner(agency_id));
grant select, delete on public.agency_invites to authenticated;
grant all on public.agency_invites to service_role;

-- Seats in use: members plus open invites.
create or replace function public.seats_used(p_agency uuid)
returns int language sql stable security definer set search_path = public as $$
  select (select count(*) from public.agency_members where agency_id = p_agency)::int
       + (select count(*) from public.agency_invites
           where agency_id = p_agency and accepted_at is null and expires_at > now())::int;
$$;
revoke all on function public.seats_used(uuid) from public;
grant execute on function public.seats_used(uuid) to authenticated;

-- Owner creates an invite. Returns the token for the link.
create or replace function public.create_agency_invite(p_agency uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_token text;
begin
  if not public.is_agency_owner(p_agency) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if public.seats_used(p_agency) >= public.seat_limit(p_agency) then
    raise exception 'seat_limit_reached' using errcode = 'P0001';
  end if;
  insert into public.agency_invites (agency_id, created_by) values (p_agency, auth.uid()) returning token into v_token;
  return v_token;
end;
$$;
revoke all on function public.create_agency_invite(uuid) from public;
grant execute on function public.create_agency_invite(uuid) to authenticated;

-- The invite page shows which agency invited you. Works without logging in; reveals only the name.
create or replace function public.invite_info(p_token text)
returns table (agency_name text) language sql stable security definer set search_path = public as $$
  select a.name from public.agency_invites i join public.agencies a on a.id = i.agency_id
  where i.token = p_token and i.accepted_at is null and i.expires_at > now();
$$;
revoke all on function public.invite_info(text) from public;
grant execute on function public.invite_info(text) to anon, authenticated;

-- Owners can remove colleagues (never an owner).
create policy "owners remove members" on public.agency_members for delete to authenticated
  using (public.is_agency_owner(agency_id) and role = 'member');
grant delete on public.agency_members to authenticated;

-- Sign-up: join the agency from a valid invite, otherwise create a new agency as before.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid;
  v_plan public.plan_id;
  v_invite public.agency_invites;
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), ''));

  if new.raw_user_meta_data ? 'invite_token' then
    select * into v_invite from public.agency_invites
    where token = new.raw_user_meta_data ->> 'invite_token' and accepted_at is null and expires_at > now()
    for update;
    -- The open invite itself holds a seat, so joining never exceeds the limit.
    if found then
      insert into public.agency_members (agency_id, user_id, role) values (v_invite.agency_id, new.id, 'member');
      update public.agency_invites set accepted_by = new.id, accepted_at = now() where id = v_invite.id;
      return new;
    end if;
  end if;

  v_plan := case new.raw_user_meta_data ->> 'plan' when 'freelancer' then 'freelancer'::public.plan_id else 'agency'::public.plan_id end;
  insert into public.agencies (name, chosen_plan)
  values (coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'agency_name'), 120), ''), 'Mijn bureau'), v_plan)
  returning id into v_agency;
  insert into public.agency_members (agency_id, user_id, role) values (v_agency, new.id, 'owner');
  return new;
end;
$$;
