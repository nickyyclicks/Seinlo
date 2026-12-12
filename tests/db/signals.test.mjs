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
// ---- Phase 4/5 checks ----
const ag = (await db.query(`select agency_id from agency_members where user_id=$1`, [u])).rows[0].agency_id;
const u2 = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('b@x.nl','{"agency_name":"B"}') returning id`)).rows[0].id;
const c = (await svc(`select public.record_company_facts('website', null, 'website', 'x', '{"identifiers":[{"kind":"domain","value":"b11112222.nl"}],"name":"Kapper Joop","name_normalized":"kapper joop","province":"Groningen","website_domain":"joop.nl"}', '{}', false) as r`)).rows[0].r.company_id;
const ct = (await svc(`select public.record_company_facts('website', null, 'website', 'x', '{"identifiers":[{"kind":"domain","value":"b33334444.nl"}],"name":"Test BV","name_normalized":"test bv"}', '{}', true) as r`)).rows[0].r.company_id;
const sig = async (company, fp, test = false, det = "website_health", type = "speed") => (await svc(
  `select public.record_signal($1, $5::signal_type, $4, 1::smallint, $2, 'Site is traag', 'Website', 'https://joop.nl', '{"issues":["slow"]}', 0.8, '{}', null, null, $3) as r`, [company, fp, test, det, type])).rows[0].r;
let s = await sig(c, "slow");
s.created ? ok("signal stored") : bad(JSON.stringify(s));
let s2 = await sig(c, "slow");
!s2.created && s2.signal_id === s.signal_id ? ok("same finding again refreshes, no duplicate") : bad(JSON.stringify(s2));
let s3 = await sig(c, "slow+nohttps");
q = await svc(`select count(*) filter (where resolved_at is null)::int open, count(*)::int total from signals where company_id=$1`, [c]);
s3.created && q.rows[0].open === 1 && q.rows[0].total === 2 ? ok("changed finding replaces the old one, old kept as history") : bad(JSON.stringify(q.rows));
await sig(c, "nometa", false, "seo_basics", "seo");
q = await svc(`select count(*)::int n from signals where company_id=$1 and resolved_at is null`, [c]);
q.rows[0].n === 2 ? ok("seo signal type works alongside website signal") : bad("open " + q.rows[0].n);
let n = (await svc(`select public.close_signals($1, 'website_health') as n`, [c])).rows[0].n;
n === 1 ? ok("fixed website: open finding closed") : bad("closed " + n);
await sig(ct, "slow", true);
q = await as("authenticated", u, `select company_id from signals`);
q.rows.length >= 1 && q.rows.every(x => x.company_id === c) ? ok("users never see test signals") : bad(JSON.stringify(q.rows));
try { await as("authenticated", u, `select public.record_signal($1,'speed','x',1::smallint,'f','s','n','u','{}',0.5,'{}',null,null,false)`, [c]); bad("user can write signals"); } catch { ok("users cannot write signals"); }
// scores and leads
const sc = (await svc(`insert into lead_scores (agency_id, company_id, score, method_version, components, explanation) values ($1,$2,72,'v1','[]','uitleg') returning id`, [ag, c])).rows[0].id;
await svc(`insert into lead_scores (agency_id, company_id, score, method_version, components, explanation, is_test) values ($1,$2,50,'v1','[]','x',true)`, [ag, ct]);
const lead = (await svc(`insert into leads (agency_id, company_id, score, reason, score_id) values ($1,$2,72,'r',$3) returning id`, [ag, c, sc])).rows[0].id;
q = await as("authenticated", u, `select score from lead_scores`);
q.rows.length === 1 && q.rows[0].score === 72 ? ok("agency reads its own real scores, not test scores") : bad(JSON.stringify(q.rows));
q = await as("authenticated", u2, `select count(*)::int n from lead_scores`);
q.rows[0].n === 0 ? ok("other agency cannot see the scores") : bad("leak");
await as("authenticated", u, `insert into lead_feedback (lead_id, agency_id, value, score_id) values ($1,$2,1,$3)`, [lead, ag, sc]);
await as("authenticated", u, `update leads set feedback = 1 where id=$1`, [lead]);
q = await svc(`select f.user_id, l.feedback from lead_feedback f join leads l on l.id=f.lead_id`);
q.rows[0].user_id === u && q.rows[0].feedback === 1 ? ok("feedback stored with user and on the lead") : bad(JSON.stringify(q.rows));
const ag2 = (await db.query(`select agency_id from agency_members where user_id=$1`, [u2])).rows[0].agency_id;
try { await as("authenticated", u2, `insert into lead_feedback (lead_id, agency_id, value) values ($1,$2,-1)`, [lead, ag2]); bad("other agency gave feedback on lead"); } catch { ok("other agency cannot give feedback on someone else's lead"); }
try { await as("authenticated", u, `insert into lead_scores (agency_id, company_id, score, method_version, components, explanation) values ($1,$2,99,'x','[]','x')`, [ag, c]); bad("user can write scores"); } catch { ok("users cannot write scores"); }
await svc(`select public.delete_test_signal_data()`);
q = await svc(`select (select count(*) from signals where is_test)::int s, (select count(*) from lead_scores where is_test)::int l`);
q.rows[0].s === 0 && q.rows[0].l === 0 ? ok("test signals and scores can be removed") : bad(JSON.stringify(q.rows));
console.log(fails ? `${fails} FAILED` : "ALL PASS");
