// Phase 7 database tests: outreach drafts.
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
const msg = q.rows[0].id;
try { await ins(u, ag, leadNo); bad("draft for non-mailing company"); } catch (e) { /niet benaderd/.test(e.message) ? ok("no drafts for a company marked do-not-contact") : bad(e.message); }
try { await ins(u, ag, lead2); bad("draft for other agency's lead"); } catch (e) { /hoort niet bij dit bureau/.test(e.message) ? ok("cannot attach a draft to another agency's lead") : bad(e.message); }
try { await ins(u, ag2, lead2); bad("insert into other agency"); } catch { ok("cannot save drafts in another agency"); }
try { await ins(u, ag, lead, `'${u2}'`); bad("spoofed author"); } catch { ok("cannot save a draft in someone else's name"); }
q = await as("authenticated", u, `update messages set body='Aangepast', edited_at=now() where id=$1 returning body`, [msg]);
q.rows[0]?.body === "Aangepast" ? ok("member edits the text of a draft") : bad("edit");
try { await as("authenticated", u, `update messages set lead_id=$2 where id=$1`, [msg, leadNo]); bad("moved draft"); } catch { ok("cannot move a draft to another lead"); }
q = await as("authenticated", u2, `update messages set body='x' where id=$1 returning id`, [msg]);
q.rows.length === 0 ? ok("other agency cannot edit the draft") : bad("cross edit");
q = await as("authenticated", u2, `select count(*)::int n from messages where id=$1`, [msg]);
q.rows[0].n === 0 ? ok("other agency cannot read the draft") : bad("cross read");
q = await as("authenticated", u, `update agency_profiles set writing_sample='Hoi, ik ben Sanne.' where agency_id=$1 returning writing_sample`, [ag]);
q.rows[0]?.writing_sample ? ok("member saves a writing sample") : bad("sample");
try { await as("authenticated", u, `update agency_profiles set writing_sample=repeat('a', 3001) where agency_id=$1`, [ag]); bad("long sample"); } catch { ok("writing sample is capped at 3000 characters"); }
console.log(fails ? fails + " FAILED" : "ALL PASS");
