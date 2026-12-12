// Phase 8 database tests: website checks.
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
const ag = (await db.query(`select agency_id from agency_members where user_id=$1`, [u])).rows[0].agency_id;
const u2 = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('b@x.nl','{"agency_name":"B"}') returning id`)).rows[0].id;
const ag2 = (await db.query(`select agency_id from agency_members where user_id=$1`, [u2])).rows[0].agency_id;
const comp0 = async (kvk) => (await svc(`select public.record_company_facts('website', null, 'website', 'x', $1, '{}', false) as r`,
  [JSON.stringify({ identifiers: [{ kind: "domain", value: "b" + kvk + ".nl" }], name: "Bedrijf " + kvk, name_normalized: "bedrijf " + kvk, province: "Groningen" })])).rows[0].r.company_id;
const comp = async (kvk, noContact) => { const id = await comp0(kvk); if (noContact) await svc(`select public.mark_do_not_contact($1, $2)`, [id, "test"]); return id; };
const c = await comp("11112222", false), cNo = await comp("33334444", true);
const lead = (await svc(`insert into leads (agency_id, company_id, score, reason) values ($1, $2, 70, 'x') returning id`, [ag, c])).rows[0].id;
const leadNo = (await svc(`insert into leads (agency_id, company_id, score, reason) values ($1, $2, 70, 'x') returning id`, [ag, cNo])).rows[0].id;
const lead2 = (await svc(`insert into leads (agency_id, company_id, score, reason) values ($1, $2, 70, 'x') returning id`, [ag2, c])).rows[0].id;
const ins = (uid, agency, l, extra = "") => as("authenticated", uid,
  `insert into messages (agency_id, lead_id, formality, body, model, batch_id, subject, follow_up, call_script, explanation, facts, warnings${extra ? ", created_by" : ""})
   values ($1, $2, 'je', 'Hoi', 'claude-opus-5-5', gen_random_uuid(), 'Onderwerp', 'Opvolg', 'Script', 'Uitleg', '[{"id":"S1"}]', '[]'${extra ? ", " + extra : ""}) returning id, created_by`, [agency, l]);

q = await ins(u, ag, lead);
q.rows[0]?.created_by === u ? ok("member saves a draft for an own lead, recorded as them") : bad("insert own");
const add = (uid, agency, l, extra = "") => as("authenticated", uid,
  `insert into audits (agency_id, lead_id, url, results, screenshots${extra ? ", created_by" : ""}) values ($1, $2, 'https://x.nl/', '{"version":1}', '{}'${extra ? ", " + extra : ""}) returning id, created_by, company_id, public_token`, [agency, l]);
q = await add(u, ag, null);
q.rows[0]?.created_by === u && /^[a-f0-9]{64}$/.test(q.rows[0].public_token) ? ok("member saves a check, recorded as them, with a long random link code") : bad("insert own " + JSON.stringify(q.rows[0]));
const a1 = q.rows[0].id;
q = await add(u, ag, lead);
q.rows[0]?.company_id === c ? ok("check for a lead is linked to that lead's company") : bad("company link");
try { await add(u, ag, leadNo); bad("check for non-mailing"); } catch (e) { /niet benaderd/.test(e.message) ? ok("no checks for a company marked do-not-contact") : bad(e.message); }
try { await add(u, ag, lead2); bad("check for other agency lead"); } catch (e) { /hoort niet bij dit bureau/.test(e.message) ? ok("cannot link a check to another agency's lead") : bad(e.message); }
try { await add(u, ag2, null); bad("insert other agency"); } catch { ok("cannot save checks in another agency"); }
try { await add(u, ag, null, `'${u2}'`); bad("spoofed"); } catch { ok("cannot save a check in someone else's name"); }
q = await as("authenticated", u2, `select count(*)::int n from audits where id=$1`, [a1]);
q.rows[0].n === 0 ? ok("other agency cannot read the check") : bad("cross read");
q = await as("anon", null, `select count(*)::int n from audits`).catch(() => ({ rows: [{ n: 0 }] }));
q.rows[0].n === 0 ? ok("visitors without login cannot read checks directly") : bad("anon read");
try { await as("anon", null, `insert into audit_views (audit_id, visitor_hash) values ($1, 'x')`, [a1]); bad("anon view insert"); } catch { ok("visitors cannot write views directly (only the server counts them)"); }
try { await as("authenticated", u, `insert into audit_views (audit_id, visitor_hash) values ($1, 'x')`, [a1]); bad("member view insert"); } catch { ok("members cannot add fake views"); }
await svc(`insert into audit_views (audit_id, visitor_hash) values ($1, 'abc')`, [a1]);
q = await as("authenticated", u, `select count(*)::int n from audit_views where audit_id=$1`, [a1]);
q.rows[0].n === 1 ? ok("member sees the views of their own check") : bad("views read");
q = await as("authenticated", u2, `select count(*)::int n from audit_views`);
q.rows[0].n === 0 ? ok("other agency cannot see the views") : bad("cross views");
try { await as("authenticated", u, `update audits set results='{}' where id=$1`, [a1]); bad("edit results"); } catch { ok("measurements cannot be changed afterwards"); }
q = await as("authenticated", u, `update agency_profiles set brand_color='#1F6F5C', contact_email='hallo@x.nl', contact_phone='050 1234567', logo_data='data:image/png;base64,iVBORw0KGgo=' where agency_id=$1 returning brand_color`, [ag]);
q.rows[0]?.brand_color === "#1F6F5C" ? ok("member saves logo, colour and contact details") : bad("branding");
try { await as("authenticated", u, `update agency_profiles set logo_data='data:image/svg+xml;base64,PHN2Zz4=' where agency_id=$1`, [ag]); bad("svg logo"); } catch { ok("SVG logos are refused"); }
try { await as("authenticated", u, `update agency_profiles set contact_email='geen-email' where agency_id=$1`, [ag]); bad("bad email"); } catch { ok("invalid e-mail address is refused"); }
q = await as("authenticated", u, `delete from audits where id=$1 returning id`, [a1]);
q.rows.length === 1 ? ok("member deletes a check") : bad("delete");
q = await svc(`select count(*)::int n from audit_views where audit_id=$1`, [a1]);
q.rows[0].n === 0 ? ok("its views go with it") : bad("views cascade");
console.log(fails ? fails + " FAILED" : "ALL PASS");
