-- Phase 1: accounts, agencies (tenants) and membership.
-- Every agency only sees its own data. This is enforced by Row Level Security (RLS).


-- Plans: 'trial' during the free 14 days, then 'freelancer' or 'agency' once paid (billing comes in a later phase).
create type public.plan_id as enum ('trial', 'freelancer', 'agency');
create type public.member_role as enum ('owner', 'member');

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  plan public.plan_id not null default 'trial',
  chosen_plan public.plan_id not null default 'agency' check (chosen_plan <> 'trial'),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  created_at timestamptz not null default now()
);

create table public.agency_members (
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id)
);
create index agency_members_user_idx on public.agency_members (user_id);

-- Helper functions used by the security rules. SECURITY DEFINER avoids RLS recursion on agency_members.
create or replace function public.is_agency_member(p_agency uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.agency_members where agency_id = p_agency and user_id = auth.uid());
$$;

create or replace function public.is_agency_owner(p_agency uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.agency_members where agency_id = p_agency and user_id = auth.uid() and role = 'owner');
$$;

revoke all on function public.is_agency_member(uuid) from public;
revoke all on function public.is_agency_owner(uuid) from public;
grant execute on function public.is_agency_member(uuid) to authenticated;
grant execute on function public.is_agency_owner(uuid) to authenticated;

alter table public.agencies enable row level security;
alter table public.profiles enable row level security;
alter table public.agency_members enable row level security;

-- Agencies: members can read; only owners can rename. Plan and trial fields are changed by the server (billing), never by users.
create policy "members read their agency" on public.agencies
  for select to authenticated using (public.is_agency_member(id));
create policy "owners update their agency" on public.agencies
  for update to authenticated using (public.is_agency_owner(id)) with check (public.is_agency_owner(id));
revoke update on public.agencies from authenticated;
grant update (name) on public.agencies to authenticated;

-- Profiles: you read and edit your own, and read colleagues in the same agency.
create policy "read own and colleague profiles" on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or exists (
      select 1 from public.agency_members me
      join public.agency_members them on them.agency_id = me.agency_id
      where me.user_id = auth.uid() and them.user_id = profiles.id
    )
  );
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Membership: readable within the agency. Inviting colleagues comes later; no direct inserts by users.
create policy "members read membership" on public.agency_members
  for select to authenticated using (public.is_agency_member(agency_id));

-- On sign-up: create the profile, a new agency and make the user its owner.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid;
  v_plan public.plan_id;
begin
  v_plan := case new.raw_user_meta_data ->> 'plan' when 'freelancer' then 'freelancer'::public.plan_id else 'agency'::public.plan_id end;

  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), ''));

  insert into public.agencies (name, chosen_plan)
  values (coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'agency_name'), 120), ''), 'Mijn bureau'), v_plan)
  returning id into v_agency;

  insert into public.agency_members (agency_id, user_id, role) values (v_agency, new.id, 'owner');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
