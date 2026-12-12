import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
import path from "path";
const dir = process.argv[2];
const db = new PGlite();
await db.exec(`
create role authenticated; create role anon; create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
grant usage on schema public, auth to authenticated, anon, service_role;
grant execute on function auth.uid() to authenticated, anon;
`);
for (const f of fs.readdirSync(dir).sort()) { await db.exec(fs.readFileSync(path.join(dir, f), "utf8")); }
let fails = 0;
const ok = (m) => console.log("PASS", m), bad = (m) => { fails++; console.log("FAIL", m); };
const as = async (role, uid, sql, params) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.sub','${uid ?? ""}',false);`);
  try { return await db.query(sql, params); } finally { await db.exec("reset role;"); }
};
const expectDenied = async (m, role, uid, sql) => { try { const r = await as(role, uid, sql); r.affectedRows || r.rows.length ? bad(m) : ok(m + " (no rows)"); } catch { ok(m); } };
const user = async (email, meta) => (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, meta])).rows[0].id;

const a = await user("a@x.nl", { agency_name: "Bureau A", full_name: "Anouk", plan: "agency" });
const b = await user("b@x.nl", { agency_name: "Freelance B", plan: "freelancer" });
const agA = (await db.query(`select agency_id from agency_members where user_id=$1`, [a])).rows[0].agency_id;
const agB = (await db.query(`select agency_id from agency_members where user_id=$1`, [b])).rows[0].agency_id;

// profile auto-created
(await db.query(`select count(*)::int n from agency_profiles`)).rows[0].n === 2 ? ok("agency profiles created") : bad("profiles");

// shared data written by server
const c = (await as("service_role", null, `insert into companies (name, website_domain, province) values ('Bakkerij Korenschoof','korenschoof.nl','Groningen') returning id`)).rows[0].id;
const s = (await as("service_role", null, `insert into signals (company_id, type, summary, source_name, source_url) values ('${c}','speed','Trage website','Website van het bedrijf','https://korenschoof.nl/') returning id`)).rows[0].id;
await as("service_role", null, `insert into leads (agency_id, company_id, score, reason, signal_ids) values ('${agA}','${c}',92,'Nieuw bedrijf, trage site', array['${s}']::uuid[])`);
await as("service_role", null, `insert into audits (agency_id, company_id, url) values ('${agA}','${c}','https://korenschoof.nl')`);
await as("service_role", null, `insert into messages (agency_id, lead_id, formality, body, model) select '${agA}', id, 'je', 'Hoi', 'test' from leads`);
await as("service_role", null, `insert into free_checks (url, visitor_hash) values ('https://x.nl','h')`);
ok("server can write shared and agency data");

let r = await as("authenticated", b, `select * from signals`); r.rows.length === 1 ? ok("logged-in user reads shared signals") : bad("signals");
await expectDenied("anon cannot read companies", "anon", null, `select * from companies`);
await expectDenied("user cannot write companies", "authenticated", b, `insert into companies (name) values ('x')`);
await expectDenied("user cannot write signals", "authenticated", a, `insert into signals (company_id,type,summary,source_name,source_url) values ('${c}','job','x','x','x')`);
r = await as("authenticated", a, `select * from leads`); r.rows.length === 1 ? ok("A reads own lead") : bad("A leads");
r = await as("authenticated", b, `select * from leads`); r.rows.length === 0 ? ok("B cannot see A's leads") : bad("B sees leads");
r = await as("authenticated", b, `select * from audits`); r.rows.length === 0 ? ok("B cannot see A's audits") : bad("B audits");
r = await as("authenticated", b, `select * from messages`); r.rows.length === 0 ? ok("B cannot see A's messages") : bad("B messages");
r = await as("authenticated", b, `select * from agency_profiles`); r.rows.length === 1 ? ok("B sees only own agency profile") : bad("B profiles");
r = await as("authenticated", a, `update leads set status='won', deal_value_cents=250000 returning won_at`); r.rows[0]?.won_at ? ok("A marks lead won (won_at set)") : bad("won");
r = await as("authenticated", b, `update leads set status='lost' returning id`); r.rows.length === 0 ? ok("B cannot change A's lead") : bad("B updated lead");
await expectDenied("A cannot change lead score", "authenticated", a, `update leads set score = 1`);
await expectDenied("A cannot insert leads directly", "authenticated", a, `insert into leads (agency_id, company_id, score, reason) values ('${agA}','${c}',1,'x')`);
await expectDenied("users cannot read free checks", "authenticated", a, `select * from free_checks`);
await expectDenied("users cannot read job runs", "authenticated", a, `select * from job_runs`);
await expectDenied("B cannot track for A", "authenticated", b, `insert into tracked_companies (agency_id, company_id) values ('${agA}','${c}')`);
await as("authenticated", b, `insert into tracked_companies (agency_id, company_id) values ('${agB}','${c}')`); ok("B tracks a company for own agency");
r = await as("authenticated", a, `update agency_profiles set services = array['webdesign'], brand_color = '#7DA9FF' returning agency_id`); r.rows.length === 1 ? ok("A updates own profile") : bad("profile update");

// tracking limit (freelancer 50)
await db.exec(`insert into companies (name) select 'c'||g from generate_series(1,60) g`);
await db.exec(`set role authenticated; select set_config('request.jwt.sub','${b}',false);`);
let added = 0; for (const row of (await db.query(`select id from companies where name like 'c%' limit 60`)).rows) { try { await db.query(`insert into tracked_companies (agency_id, company_id) values ($1,$2)`, [agB, row.id]); added++; } catch { break; } }
await db.exec("reset role;");
added === 49 ? ok("freelancer tracking stops at 50") : bad("tracking limit, added " + added);

// invites
try { await as("authenticated", b, `select create_agency_invite('${agB}')`); bad("freelancer made an invite"); } catch (e) { e.message.includes("seat_limit") ? ok("freelancer has no extra seats") : bad(e.message); }
try { await as("authenticated", b, `select create_agency_invite('${agA}')`); bad("B invited into A"); } catch { ok("B cannot invite into A"); }
const tok = (await as("authenticated", a, `select create_agency_invite('${agA}') t`)).rows[0].t;
r = await as("anon", null, `select * from invite_info($1)`, [tok]); r.rows[0]?.agency_name === "Bureau A" ? ok("invite page shows agency name") : bad("invite_info");
const m = await user("m@x.nl", { full_name: "Mila", invite_token: tok });
r = await as("authenticated", m, `select * from leads`); r.rows.length === 1 ? ok("invited colleague sees agency leads") : bad("colleague leads");
r = await as("authenticated", m, `select * from agencies`); r.rows.length === 1 && r.rows[0].id === agA ? ok("colleague joined A, no new agency") : bad("colleague agency");
r = await as("anon", null, `select * from invite_info($1)`, [tok]); r.rows.length === 0 ? ok("invite works only once") : bad("reuse");
const m2 = await user("m2@x.nl", { invite_token: tok, agency_name: "Eigen" });
r = await db.query(`select a.name from agency_members am join agencies a on a.id=am.agency_id where user_id=$1`, [m2]); r.rows[0]?.name === "Eigen" ? ok("used invite falls back to own agency") : bad("fallback");
try { await as("authenticated", m, `select create_agency_invite('${agA}')`); bad("member invited"); } catch { ok("only owners invite"); }
r = await as("authenticated", m, `delete from agency_members where user_id = '${a}' returning 1`); r.rows.length === 0 ? ok("member cannot remove owner") : bad("removed owner");
for (let i = 0; i < 3; i++) await as("authenticated", a, `select create_agency_invite('${agA}')`);
try { await as("authenticated", a, `select create_agency_invite('${agA}')`); bad("6th seat"); } catch (e) { e.message.includes("seat_limit") ? ok("Bureau stops at 5 seats") : bad(e.message); }
r = await as("authenticated", a, `delete from agency_members where user_id = '${m}' returning 1`); r.rows.length === 1 ? ok("owner removes colleague") : bad("remove");
r = await as("authenticated", m, `select * from leads`); r.rows.length === 0 ? ok("removed colleague loses access") : bad("still access");
console.log(fails ? `${fails} FAILED` : "ALL PASSED");
