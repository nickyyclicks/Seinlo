// Phase 11 migration test: live discovery replaces the OpenStreetMap import.
// Builds the database as it was before Phase 11, fills it with OpenStreetMap-style data, runs the
// Phase 11 migration and checks: OpenStreetMap data removed (companies agencies use keep their name),
// the once-a-week search rule, and who may read search runs.
import { PGlite } from "@electric-sql/pglite";
import fs from "fs"; import path from "path";
const dir = process.argv[2];
const PHASE11 = "20261219000000_live_discovery.sql";
const db = new PGlite();
await db.exec(`create role authenticated; create role anon; create role service_role bypassrls; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
grant usage on schema public, auth to authenticated, anon, service_role; grant execute on function auth.uid() to authenticated, anon;`);
const files = fs.readdirSync(dir).sort();
for (const f of files.filter((f) => f < PHASE11)) await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
let fails = 0; const ok = m => console.log("PASS", m), bad = m => { fails++; console.log("FAIL", m); };
const q1 = async (sql, p) => (await db.query(sql, p)).rows;
const as = async (role, uid, sql, p) => { await db.exec(`set role ${role}; select set_config('request.jwt.sub','${uid ?? ""}',false);`); try { return (await db.query(sql, p)).rows; } finally { await db.exec("reset role;"); } };

// ---- Before Phase 11: companies imported from OpenStreetMap ----
const osm = async (n, o = {}) => (await q1(`select public.record_company_facts('osm', null, 'osm', 'https://www.openstreetmap.org/node/' || $2, $1, '{"tags":1}', false) r`,
  [JSON.stringify({ identifiers: [{ kind: "osm", value: "node/" + n }], name: "Zaak " + n, name_normalized: "zaak " + n, latitude: 53.2, longitude: 6.5,
    sectors: ["bakkerijen"], sector_group: "G", category_tags: ["osm:shop=bakery"], street: "Straat", house_number: "1", city: "Groningen", ...o }), n]))[0].r.company_id;

const user = (await q1(`insert into auth.users (email, raw_user_meta_data) values ('a@x.nl', '{"agency_name":"Bureau"}') returning id`))[0].id;
const agency = (await q1(`select agency_id from agency_members where user_id=$1`, [user]))[0].agency_id;
const other = (await q1(`insert into auth.users (email, raw_user_meta_data) values ('b@x.nl', '{"agency_name":"Ander"}') returning id`))[0].id;

const unused = await osm(1);
const used = await osm(2, { website_domain: "zaak2.nl", websites: ["zaak2.nl"] });
await q1(`select public.record_company_facts('website', null, 'website', 'https://zaak2.nl/', $1, '{}', false)`,
  [JSON.stringify({ website_domain: "zaak2.nl", identifiers: [{ kind: "kvk", value: "12345678" }] })]);
await q1(`insert into leads (agency_id, company_id, score, reason, notes) values ($1, $2, 70, 'x', 'Gebeld')`, [agency, used]);

// ---- Phase 11 ----
await db.exec(fs.readFileSync(path.join(dir, PHASE11), "utf8"));

const n = async (sql, p) => (await q1(sql, p))[0].n;
(await n(`select count(*)::int n from companies where id=$1`, [unused])) === 0 ? ok("companies only OpenStreetMap knew and no agency uses are deleted") : bad("unused OSM company left");
const c = (await q1(`select * from companies where id=$1`, [used]))[0];
c && c.name === "Zaak 2" && c.needs_reverification && !c.sources.includes("osm") ? ok("a company an agency uses keeps its name and is marked to be checked again") : bad(JSON.stringify(c));
c.latitude === null && c.street === null && c.city === null && c.sectors.length === 0 && c.category_tags.length === 0 && !c.field_sources.street
  ? ok("every fact that came from OpenStreetMap is removed") : bad(JSON.stringify({ lat: c.latitude, st: c.street, fs: c.field_sources }));
c.website_domain === "zaak2.nl" ? ok("the website (also found by Seinlo itself) stays") : bad("website lost");
(await n(`select count(*)::int n from leads where company_id=$1 and notes='Gebeld'`, [used])) === 1 ? ok("the agency's own work on the company is kept") : bad("lead lost");
(await n(`select count(*)::int n from company_identifiers where kind='osm' or source_id='osm'`)) === 0 && (await n(`select count(*)::int n from company_identifiers where kind='kvk'`)) === 1
  ? ok("OpenStreetMap ids are removed; the KVK number from the company's website stays") : bad("identifiers");
(await n(`select count(*)::int n from company_snapshots where kind='osm' or source_id='osm'`)) === 0 && (await n(`select count(*)::int n from company_field_changes where source_id='osm'`)) === 0
  ? ok("raw OpenStreetMap records and their history are removed") : bad("osm records left");
const src = Object.fromEntries((await q1(`select id, status from data_sources`)).map((r) => [r.id, r.status]));
src.osm === "retired" && src.websearch === "active" ? ok("OpenStreetMap retired, web search listed as a source") : bad(JSON.stringify(src));
try { await q1(`insert into company_snapshots (company_id, kind, source_url, data, source_id) values ($1, 'profile', 'https://zaak2.nl/', '{"services":[]}', 'website')`, [used]); ok("a website profile can be stored as its own snapshot"); }
catch (e) { bad(e.message); }

// ---- The once-a-week rule ----
const claim = async (a = agency, u = user) => (await as("service_role", null, `select public.claim_discovery_run($1, $2) r`, [a, u]))[0].r;
let r = await claim();
r.ok && r.run_id ? ok("the first search starts") : bad(JSON.stringify(r));
const first = r.run_id;
r = await claim();
!r.ok && r.reason === "running" ? ok("one search at a time per agency") : bad(JSON.stringify(r));
await q1(`update discovery_runs set status='empty', finished_at=now() where id=$1`, [first]);
r = await claim();
r.ok ? ok("a search that found nothing does not use up the week") : bad(JSON.stringify(r));
await q1(`update discovery_runs set status='succeeded', leads_added=10, finished_at=now() where id=$1`, [r.run_id]);
const second = r.run_id;
r = await claim();
!r.ok && r.reason === "weekly" && new Date(r.next_at) > new Date(Date.now() + 6.9 * 864e5) ? ok("after a search with leads: next one in 7 days") : bad(JSON.stringify(r));
await q1(`update discovery_runs set started_at = now() - interval '8 days' where agency_id=$1`, [agency]);
r = await claim();
r.ok ? ok("a week later the agency can search again") : bad(JSON.stringify(r));
const otherAgency = (await q1(`select agency_id from agency_members where user_id=$1`, [other]))[0].agency_id;
const t1 = await claim(otherAgency, other); await q1(`update discovery_runs set status='failed' where id=$1`, [t1.run_id]);
const t2 = await claim(otherAgency, other); await q1(`update discovery_runs set status='empty' where id=$1`, [t2.run_id]);
const t3 = await claim(otherAgency, other); await q1(`update discovery_runs set status='empty' where id=$1`, [t3.run_id]);
r = await claim(otherAgency, other);
!r.ok && r.reason === "tries" ? ok("at most three searches in a week, even when they find nothing") : bad(JSON.stringify(r));
// The agency's current search has been running for 20 minutes: it counts as failed and a new one may start.
await q1(`update discovery_runs set started_at = now() - interval '20 minutes' where agency_id=$1 and status='running'`, [agency]);
r = await claim();
const stuck = await n(`select count(*)::int n from discovery_runs where agency_id=$1 and status='failed' and error like '%te lang%'`, [agency]);
r.ok && stuck === 1 ? ok("a search stuck for more than 15 minutes counts as failed, and a new one may start") : bad(JSON.stringify({ r, stuck }));

// ---- Permissions ----
try { await as("authenticated", user, `select public.claim_discovery_run($1, $2)`, [agency, user]); bad("a user can start a search directly"); } catch { ok("only the server can start a search (after checking the person)"); }
const mine = await as("authenticated", user, `select id from discovery_runs`);
mine.length > 0 && !(await as("authenticated", user, `select id from discovery_runs where agency_id=$1`, [otherAgency])).length ? ok("members see their own agency's searches, not another agency's") : bad("rls");
try { await as("authenticated", user, `select * from discovery_skipped_domains`); bad("users read skipped websites"); } catch { ok("the list of skipped websites is for the server only"); }
const leadCol = await n(`select count(*)::int n from information_schema.columns where table_name='leads' and column_name='discovery_run_id'`);
leadCol === 1 ? ok("a lead remembers the search that found it") : bad("no discovery_run_id");
void second;
process.exit(fails ? 1 : 0);
