// Phase 10 migration test: what happens to KVK data that was stored before Seinlo stopped using KVK.
// Builds the database as it was before Phase 10, fills it with KVK-style data, runs the Phase 10
// migration and checks the agreed rule (docs/data-architecture.md).
import { PGlite } from "@electric-sql/pglite";
import fs from "fs"; import path from "path";
const dir = process.argv[2];
const PHASE10 = "20261218000000_source_independent.sql";
const db = new PGlite();
await db.exec(`create role authenticated; create role anon; create role service_role bypassrls; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
grant usage on schema public, auth to authenticated, anon, service_role; grant execute on function auth.uid() to authenticated, anon;`);
const files = fs.readdirSync(dir).sort();
for (const f of files.filter((f) => f < PHASE10)) await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
let fails = 0; const ok = m => console.log("PASS", m), bad = m => { fails++; console.log("FAIL", m); };
const q1 = async (sql, p) => (await db.query(sql, p)).rows;

// ---- Before Phase 10 ----
const kvk = async (facts, test = false) => (await q1(`select public.record_company_facts('kvk', null, 'kvk', 'https://api.kvk.nl/x', $1, '{"raw":1}', $2) r`,
  [JSON.stringify(facts), test]))[0].r.company_id;
const base = (n, o = {}) => ({ kvk_number: n, vestiging: "0000" + n, name: "Bedrijf " + n, name_normalized: "bedrijf " + n, legal_form: "Besloten Vennootschap",
  street: "Straat", house_number: "1", postcode: "9711AB", city: "Groningen", municipality: "Groningen", province: "Groningen",
  sbi_codes: ["5610"], main_sbi: "5610", employees: 7, registered_on: "2020-01-01", is_active: true, non_mailing: false, websites: [], website_domain: null, ...o });

const user = (await q1(`insert into auth.users (email, raw_user_meta_data) values ('a@x.nl', '{"agency_name":"Bureau"}') returning id`))[0].id;
const agency = (await q1(`select agency_id from agency_members where user_id=$1`, [user]))[0].agency_id;

const unused = await kvk(base("11111111"));
const fictional = await kvk(base("22222222"), true);
const usedLead = await kvk(base("33333333", { websites: ["https://eetcafe.nl"], website_domain: "eetcafe.nl" }));
const usedNoMail = await kvk(base("44444444", { non_mailing: true }));
const tracked = await kvk(base("55555555", { website_domain: "kapper.nl", websites: ["https://kapper.nl"] }));
await kvk(base("33333333", { employees: 9 })); // a change in KVK history

// Seinlo's own work on these companies.
const webSig = (await q1(`insert into signals (company_id, type, summary, source_name, source_url, fingerprint) values ($1, 'speed', 'Trage website', 'Website van het bedrijf', 'https://eetcafe.nl/', 'f1') returning id`, [usedLead]))[0].id;
const kvkSig = (await q1(`insert into signals (company_id, type, summary, source_name, source_url, fingerprint) values ($1, 'grow', 'Groeide van 7 naar 9 medewerkers', 'KVK Handelsregister', 'https://www.kvk.nl/', 'f2') returning id`, [usedLead]))[0].id;
await q1(`insert into company_snapshots (company_id, kind, source_url, content_hash, data, source_id) values ($1, 'website', 'https://eetcafe.nl/', 'h', '{}', 'website')`, [usedLead]);
const lead = (await q1(`insert into leads (agency_id, company_id, score, reason, signal_ids, notes) values ($1, $2, 80, 'x', $3, 'Gebeld, terugbellen in januari') returning id`, [agency, usedLead, [webSig, kvkSig]]))[0].id;
const lead2 = (await q1(`insert into leads (agency_id, company_id, score, reason) values ($1, $2, 60, 'y') returning id`, [agency, usedNoMail]))[0].id;
await q1(`update leads set status='won', deal_value_cents=150000 where id=$1`, [lead]);
await q1(`insert into tracked_companies (agency_id, company_id) values ($1, $2)`, [agency, tracked]);
await q1(`insert into lead_scores (agency_id, company_id, score, method_version, components, explanation) values ($1, $2, 80, 'v1', '{}', 'SBI 5610, 7 medewerkers')`, [agency, usedLead]);
const before = (await q1(`select sector, size_band, province from lead_outcomes where lead_id=$1`, [lead]))[0];
before?.sector === "I" && before?.size_band === "2-9" ? ok("before: outcome frozen from KVK facts") : bad("setup " + JSON.stringify(before));

// ---- Phase 10 ----
await db.exec(fs.readFileSync(path.join(dir, PHASE10), "utf8"));

const exists = async (id) => (await q1(`select count(*)::int n from companies where id=$1`, [id]))[0].n === 1;
!(await exists(fictional)) ? ok("fictional KVK test companies are deleted") : bad("test company left");
!(await exists(unused)) ? ok("companies only KVK knew and no agency uses are deleted") : bad("unused KVK company left");
(await exists(usedLead)) && (await exists(usedNoMail)) && (await exists(tracked)) ? ok("companies agencies use are kept") : bad("used company removed");

const c = (await q1(`select * from companies where id=$1`, [usedLead]))[0];
const kvkFacts = ["legal_form", "street", "house_number", "postcode", "city", "municipality", "province", "main_sbi", "employees", "registered_on"];
kvkFacts.every((f) => c[f] === null) && c.sbi_codes.length === 0 ? ok("every fact that came from KVK is removed") : bad(JSON.stringify(kvkFacts.map((f) => [f, c[f]])));
c.name === "Bedrijf 33333333" && c.needs_reverification && c.field_sources.name.source === "kvk" && c.field_sources.name.reverify
  ? ok("the name stays, marked as from KVK and to be confirmed again") : bad(JSON.stringify({ n: c.name, r: c.needs_reverification, fs: c.field_sources }));
c.website_domain === "eetcafe.nl" && c.field_sources.website_domain.source === "website" && !c.sources.includes("kvk")
  ? ok("a website Seinlo crawled itself stays, credited to the website") : bad(JSON.stringify({ d: c.website_domain, s: c.sources }));
const t = (await q1(`select website_domain from companies where id=$1`, [tracked]))[0];
t.website_domain === null ? ok("a website known only from KVK is removed") : bad("KVK-only website kept");
const nm = (await q1(`select do_not_contact, do_not_contact_reason from companies where id=$1`, [usedNoMail]))[0];
nm.do_not_contact && /KVK/.test(nm.do_not_contact_reason) ? ok("a KVK no-advertising mark becomes Seinlo's own do-not-contact mark") : bad(JSON.stringify(nm));

const n = async (sql, p) => (await q1(sql, p))[0].n;
(await n(`select count(*)::int n from company_snapshots where source_id='kvk' or kind='kvk'`)) === 0 ? ok("raw KVK records are deleted") : bad("KVK snapshots left");
(await n(`select count(*)::int n from company_field_changes where source_id='kvk'`)) === 0 ? ok("KVK field history is deleted") : bad("KVK history left");
(await n(`select count(*)::int n from company_identifiers where kind in ('kvk','vestiging') or source_id='kvk'`)) === 0 ? ok("KVK numbers and branch numbers are deleted") : bad("KVK identifiers left");
(await n(`select count(*)::int n from company_identifiers where kind='domain' and value='eetcafe.nl' and source_id='website'`)) === 1 ? ok("the crawled website still recognises the company") : bad("domain identifier missing");
(await n(`select count(*)::int n from signals where id=$1`, [kvkSig])) === 0 && (await n(`select count(*)::int n from signals where id=$1`, [webSig])) === 1
  ? ok("signals based on KVK data are deleted, website signals stay") : bad("signals");
(await n(`select count(*)::int n from lead_scores where company_id=$1`, [usedLead])) === 0 ? ok("scores explained with KVK facts are deleted (recalculated by the next run)") : bad("old scores left");

const l = (await q1(`select status, deal_value_cents, notes from leads where id=$1`, [lead]))[0];
l.status === "won" && Number(l.deal_value_cents) === 150000 && l.notes === "Gebeld, terugbellen in januari" ? ok("the agency's pipeline, deal value and notes are untouched") : bad(JSON.stringify(l));
(await n(`select count(*)::int n from leads where id=$1`, [lead2])) === 1 && (await n(`select count(*)::int n from tracked_companies where company_id=$1`, [tracked])) === 1
  ? ok("other leads and followed companies are untouched") : bad("agency data lost");
const o = (await q1(`select outcome, deal_value_cents, sector, size_band, province from lead_outcomes where lead_id=$1`, [lead]))[0];
o.outcome === "won" && Number(o.deal_value_cents) === 150000 && o.sector === null && o.size_band === null && o.province === null
  ? ok("won/lost results stay; sector, size and province frozen from KVK are cleared") : bad(JSON.stringify(o));
const s = (await q1(`select status from data_sources where id='kvk'`))[0];
s.status === "retired" ? ok("KVK is marked as no longer used") : bad(s.status);
try { await q1(`insert into messages (agency_id, lead_id, formality, body, model, batch_id, subject, follow_up, call_script, explanation, facts, warnings, created_by)
  values ($1, $2, 'je', 'Hoi', 'm', gen_random_uuid(), 'O', 'F', 'S', 'U', '[]', '[]', $3)`, [agency, lead2, user]); bad("draft for do-not-contact company"); }
catch (e) { /niet benaderd/.test(e.message) ? ok("no drafts for a company that told KVK it wanted no advertising") : bad(e.message); }

// A company kept from KVK is confirmed again when OpenStreetMap delivers it.
const r = (await q1(`select public.record_company_facts('osm', null, 'osm', 'x', $1, '{}', false) r`,
  [JSON.stringify({ name: "Eetcafé Het Hoekje", name_normalized: "eetcafe het hoekje", website_domain: "eetcafe.nl", identifiers: [{ kind: "osm", value: "node/42" }] })]))[0].r;
const after = (await q1(`select name, needs_reverification, field_sources->'name'->>'source' s from companies where id=$1`, [usedLead]))[0];
r.company_id === usedLead && after.name === "Eetcafé Het Hoekje" && !after.needs_reverification && after.s === "osm"
  ? ok("a kept company is confirmed again by a current source") : bad(JSON.stringify({ r, after }));
console.log(fails ? `${fails} FAILED` : "ALL PASSED"); process.exit(fails ? 1 : 0);
