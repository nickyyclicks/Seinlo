// Phase 3 database tests: company dedup, history, test data isolation, permissions.
import { PGlite } from "@electric-sql/pglite";
import fs from "fs"; import path from "path";
const dir = process.argv[2];
const db = new PGlite();
await db.exec(`create role authenticated; create role anon; create role service_role bypassrls; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
grant usage on schema public, auth to authenticated, anon, service_role; grant execute on function auth.uid() to authenticated, anon;`);
for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
let fails = 0; const ok = m => console.log("PASS", m), bad = m => { fails++; console.log("FAIL", m); };
const as = async (role, uid, sql, p) => { await db.exec(`set role ${role}; select set_config('request.jwt.sub','${uid ?? ""}',false);`); try { return await db.query(sql, p); } finally { await db.exec("reset role;"); } };
const svc = (sql, p) => as("service_role", null, sql, p);
const rec = async (facts, raw, test = false, src = "website") =>
  (await svc(`select public.record_company_facts($1, null, 'website', 'https://example.nl/', $2, $3, $4) as r`, [src, facts, raw, test])).rows[0].r;
const u = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('a@x.nl','{"agency_name":"A"}') returning id`)).rows[0].id;
let q;
// ---- Phase 6 checks ----
const ag = (await db.query(`select agency_id from agency_members where user_id=$1`, [u])).rows[0].agency_id;
const u2 = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('b@x.nl','{"agency_name":"B"}') returning id`)).rows[0].id;
const ag2 = (await db.query(`select agency_id from agency_members where user_id=$1`, [u2])).rows[0].agency_id;
const u3 = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('c@x.nl','{"agency_name":"C"}') returning id`)).rows[0].id;
await db.query(`insert into agency_members (agency_id, user_id, role) values ($1, $2, 'member')`, [ag, u3]); // colleague in A
const c = (await svc(`select public.record_company_facts('website', null, 'website', 'x', '{"identifiers":[{"kind":"domain","value":"b11112222.nl"}],"name":"Kapper Joop","name_normalized":"kapper joop","province":"Groningen"}', '{}', false) as r`)).rows[0].r.company_id;
const lead = (await svc(`insert into leads (agency_id, company_id, score, reason) values ($1, $2, 70, 'x') returning id`, [ag, c])).rows[0].id;
const lead2 = (await svc(`insert into leads (agency_id, company_id, score, reason) values ($1, $2, 70, 'x') returning id`, [ag2, c])).rows[0].id;
q = await as("authenticated", u, `update leads set status='contacted' where id=$1 returning status`, [lead]);
q.rows[0]?.status === "contacted" ? ok("member moves own lead to Benaderd") : bad("status update");
q = await as("authenticated", u, `select kind, from_value, to_value, user_id from lead_events where lead_id=$1`, [lead]);
q.rows.length === 1 && q.rows[0].from_value === "new" && q.rows[0].to_value === "contacted" && q.rows[0].user_id === u ? ok("status change logged with who did it") : bad(JSON.stringify(q.rows));
q = await as("authenticated", u, `update leads set status='won', deal_value_cents=250000 where id=$1 returning won_at`, [lead]);
q.rows[0]?.won_at ? ok("won sets won_at") : bad("won_at");
q = await as("authenticated", u, `select count(*)::int n from lead_events where lead_id=$1`, [lead]);
q.rows[0].n === 3 ? ok("status + deal value both logged") : bad("events " + q.rows[0].n);
q = await as("authenticated", u, `update leads set assigned_to=$2 where id=$1 returning assigned_to`, [lead, u3]);
q.rows[0]?.assigned_to === u3 ? ok("lead given to a colleague") : bad("assign colleague");
try { await as("authenticated", u, `update leads set assigned_to=$2 where id=$1`, [lead, u2]); bad("assigned to outsider"); } catch (e) { /Deze persoon/.test(e.message) ? ok("cannot give a lead to someone outside the agency") : bad(e.message); }
q = await as("authenticated", u2, `update leads set status='lost' where id=$1 returning id`, [lead]);
q.rows.length === 0 ? ok("other agency cannot change this lead") : bad("cross-agency update");
q = await as("authenticated", u2, `select count(*)::int n from lead_events where lead_id=$1`, [lead]);
q.rows[0].n === 0 ? ok("other agency cannot read its history") : bad("cross-agency events");
try { await as("authenticated", u, `insert into lead_events (lead_id, agency_id, kind) values ($1, $2, 'status')`, [lead, ag]); bad("user wrote history"); } catch { ok("users cannot write history by hand"); }
try { await as("authenticated", u, `update leads set score=99 where id=$1`, [lead]); bad("user changed score"); } catch { ok("users cannot change the score"); }
q = await as("authenticated", u2, `select status from leads where id=$1`, [lead2]);
q.rows[0]?.status === "new" ? ok("same company, other agency: own independent lead") : bad("independent");
console.log(fails ? fails + " FAILED" : "ALL PASS");
