-- Seinlo: tenant isolation check on the REAL database.
-- Paste into Supabase > SQL Editor and click Run.
-- It creates two test agencies, tries to read and change each other's data, and then
-- deliberately stops with an error that lists the results. Stopping with an error undoes
-- everything it created, so nothing stays behind in your database.
-- Expected result: an error message that starts with "SEINLO CHECK: ALL PASSED".

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  m uuid := gen_random_uuid();
  ag_a uuid; ag_b uuid; c uuid; tok text; n int;
  report text := '';
  fails int := 0;
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seinlo-test-a@example.invalid',
          '{"agency_name":"Test A","plan":"agency"}', now(), now()),
         (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seinlo-test-b@example.invalid',
          '{"agency_name":"Test B","plan":"freelancer"}', now(), now());
  select agency_id into ag_a from public.agency_members where user_id = a;
  select agency_id into ag_b from public.agency_members where user_id = b;
  if ag_a is null or ag_b is null then raise exception 'SEINLO CHECK: FAILED - sign-up trigger did not create agencies'; end if;

  insert into public.companies (name) values ('Seinlo testbedrijf') returning id into c;
  insert into public.leads (agency_id, company_id, score, reason) values (ag_a, c, 90, 'test');

  -- As user B
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.leads;
  if n = 0 then report := report || ' ok:B-cannot-read-A-leads'; else fails := fails + 1; report := report || ' FAIL:B-reads-A-leads'; end if;
  select count(*) into n from public.agencies;
  if n = 1 then report := report || ' ok:B-sees-one-agency'; else fails := fails + 1; report := report || ' FAIL:B-sees-' || n || '-agencies'; end if;
  update public.leads set status = 'lost';
  get diagnostics n = row_count;
  if n = 0 then report := report || ' ok:B-cannot-change-A-leads'; else fails := fails + 1; report := report || ' FAIL:B-changed-A-leads'; end if;
  begin
    update public.agencies set plan = 'agency';
    fails := fails + 1; report := report || ' FAIL:B-changed-own-plan';
  exception when others then report := report || ' ok:B-cannot-change-plan';
  end;
  begin
    perform public.create_agency_invite(ag_a);
    fails := fails + 1; report := report || ' FAIL:B-invited-into-A';
  exception when insufficient_privilege then report := report || ' ok:B-cannot-invite-into-A';
  end;
  begin
    insert into public.signals (company_id, type, summary, source_name, source_url) values (c, 'job', 'x', 'x', 'x');
    fails := fails + 1; report := report || ' FAIL:B-wrote-signal';
  exception when others then report := report || ' ok:B-cannot-write-signals';
  end;
  reset role;

  -- As user A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.leads;
  if n = 1 then report := report || ' ok:A-reads-own-lead'; else fails := fails + 1; report := report || ' FAIL:A-reads-' || n || '-leads'; end if;
  tok := public.create_agency_invite(ag_a);
  reset role;

  -- Colleague signs up through A's invite
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (m, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seinlo-test-m@example.invalid',
          json_build_object('invite_token', tok)::jsonb, now(), now());
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.leads;
  if n = 1 then report := report || ' ok:colleague-sees-A-leads'; else fails := fails + 1; report := report || ' FAIL:colleague-sees-' || n || '-leads'; end if;
  reset role;

  -- Logged-out visitor
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  begin
    select count(*) into n from public.leads;
    if n = 0 then report := report || ' ok:visitor-sees-no-leads'; else fails := fails + 1; report := report || ' FAIL:visitor-reads-leads'; end if;
  exception when others then report := report || ' ok:visitor-blocked';
  end;
  reset role;

  if fails = 0 then
    raise exception 'SEINLO CHECK: ALL PASSED (nothing was saved).%', report;
  else
    raise exception 'SEINLO CHECK: % FAILED (nothing was saved).%', fails, report;
  end if;
end $$;
