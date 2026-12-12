// Company database tests (Phase 3, rewritten in Phase 10 and 11): companies from any source, without KVK.
// Deduplication, history, field provenance, several sources on one company, test data isolation
// and permissions.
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
// The first source in these tests is TenderNed (a tender names the company and its website); the second is
// the company's own website. Any source works the same way.
const rec = async (facts, raw, test = false, src = "tenderned") =>
  (await svc(`select public.record_company_facts($1, null, $2, 'https://example.org/x', $3, $4, $5) as r`, [src, src === "tenderned" ? "tender" : src, facts, raw, test])).rows[0].r;
const u = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('a@x.nl','{"agency_name":"A"}') returning id`)).rows[0].id;
let q, r;

// A company found in a tender: no KVK number, no postcode yet.
const first = { identifiers: [{ kind: "tenderned", value: "T-101" }], name: "Bakkerij Jansen", name_normalized: "bakkerij jansen",
  latitude: 53.2194, longitude: 6.5665, sectors: ["bakkerijen", "food"], sector_group: "C", category_tags: ["tender:cpv-15810000"], websites: ["https://jansen.nl"], website_domain: "jansen.nl" };
r = await rec(first, { v: 1 });
r.created ? ok("a company can be created without a KVK number, postcode or address") : bad("not created");
const id = r.company_id;
q = await svc(`select sources, sectors, field_sources->'name'->>'source' as name_src, needs_reverification from companies where id=$1`, [id]);
q.rows[0].sources.join() === "tenderned" && q.rows[0].sectors.join() === "bakkerijen,food" && q.rows[0].name_src === "tenderned" && !q.rows[0].needs_reverification
  ? ok("source, sectors and per-field provenance recorded") : bad(JSON.stringify(q.rows[0]));
r = await rec(first, { v: 1 });
!r.created && r.company_id === id && !r.snapshot_new && r.changed_fields === 0 ? ok("same record again: no duplicate, no new snapshot, no changes") : bad(JSON.stringify(r));

// The place is filled in later.
r = await rec({ ...first, postcode: "9711AB", city: "Groningen", municipality: "Groningen", province: "Groningen" }, { v: 2 });
r.company_id === id && r.snapshot_new && r.changed_fields === 4 ? ok("added place: 4 field changes + new snapshot") : bad(JSON.stringify(r));
q = await svc(`select field, old_value, new_value from company_field_changes where company_id=$1 and field='city'`, [id]);
q.rows.length === 1 && q.rows[0].old_value === null && q.rows[0].new_value === "Groningen" ? ok("history keeps old and new values") : bad(JSON.stringify(q.rows));

// The website source adds to the same company, recognised by domain.
r = await rec({ name: "Bakkerij Jansen", name_normalized: "bakkerij jansen", website_domain: "jansen.nl", identifiers: [{ kind: "kvk", value: "12345678" }], size_band: "klein" }, { w: 1 }, false, "website");
r.company_id === id ? ok("a second source joins the same company through its website domain") : bad("not matched on domain");
q = await svc(`select sources, size_band, field_sources->'size_band'->>'source' s, field_sources->'latitude'->>'source' l from companies where id=$1`, [id]);
q.rows[0].sources.join() === "tenderned,website" && q.rows[0].size_band === "klein" && q.rows[0].s === "website" && q.rows[0].l === "tenderned"
  ? ok("multiple sources contribute to one company, each field keeps its own source") : bad(JSON.stringify(q.rows[0]));
q = await svc(`select kind, value, source_id from company_identifiers where company_id=$1 order by kind`, [id]);
q.rows.map(x => `${x.kind}:${x.source_id}`).join() === "domain:tenderned,kvk:website,tenderned:tenderned" ? ok("identifiers from each source kept with their source") : bad(JSON.stringify(q.rows));

// The website source may add only an identifier (the KVK number a site shows), without a name.
r = await rec({ website_domain: "jansen.nl", identifiers: [{ kind: "lei", value: "724500ABCDEFGHIJKL12" }] }, { w: 3 }, false, "website");
q = await svc(`select name from companies where id=$1`, [id]);
r.company_id === id && q.rows[0].name === "Bakkerij Jansen" ? ok("a record without a name updates the known company and keeps its name") : bad(JSON.stringify(r));
try { await rec({ website_domain: "onbekend-nieuw.nl", identifiers: [{ kind: "kvk", value: "11112222" }] }, { w: 4 }, false, "website"); bad("nameless new company created"); }
catch (e) { /name is required/.test(e.message) ? ok("a new company always needs a name") : bad(e.message); }

// Missing facts never erase known ones; another record without postcode is matched by name + location.
r = await rec({ identifiers: [{ kind: "tenderned", value: "T-555" }], name: "Bakkerij Jansen", name_normalized: "bakkerij jansen", latitude: 53.2196, longitude: 6.5668 }, { v: 3 });
r.company_id === id ? ok("same name within 150 m (another record) is the same company") : bad("location match failed");
q = await svc(`select city, size_band, website_domain from companies where id=$1`, [id]);
q.rows[0].city === "Groningen" && q.rows[0].size_band === "klein" && q.rows[0].website_domain === "jansen.nl" ? ok("missing facts never erase known values") : bad(JSON.stringify(q.rows[0]));
r = await rec({ identifiers: [{ kind: "tenderned", value: "T-777" }], name: "Bakkerij Jansen", name_normalized: "bakkerij jansen", latitude: 52.37, longitude: 4.89 }, { v: 1 });
r.company_id !== id && r.created ? ok("same name far away is a different company") : bad("merged across the country");

// Identifiers that belong to one company only.
r = await rec({ name: "Jansen Brood BV", name_normalized: "jansen brood bv", website_domain: "jansen.nl", identifiers: [{ kind: "kvk", value: "87654321" }] }, { w: 2 }, false, "website");
if (r.company_id !== id) {
  q = await svc(`select reason from company_duplicate_candidates where company_id=$1 and other_company_id=$2`, [r.company_id, id]);
  q.rows.length === 1 ? ok("shared domain with a different KVK number: duplicate candidate, not merged") : bad("no candidate");
} else bad("different KVK numbers merged via shared domain");
try { await rec({ name: "X", name_normalized: "x", identifiers: [{ kind: "kvk", value: "123" }] }, {}); bad("bad KVK number accepted"); } catch { ok("invalid KVK number rejected"); }
try { await rec({ name: "X", name_normalized: "x", identifiers: [{ kind: "osm", value: "node/1" }] }, {}); bad("OSM id accepted"); } catch { ok("OpenStreetMap ids are no longer an identifier"); }
try { await rec({ name: "X", name_normalized: "x", identifiers: [{ kind: "vestiging", value: "000012345678" }] }, {}); bad("old KVK branch number accepted"); } catch { ok("KVK branch numbers are no longer an identifier"); }
try { await rec({ name: "Y", name_normalized: "y", postcode: "0123AB" }, {}); bad("bad postcode accepted"); } catch { ok("invalid postcode rejected"); }
try { await rec({ name: "Z", name_normalized: "z", province: "Bretagne" }, {}); bad("bad province accepted"); } catch { ok("unknown province rejected"); }
try { await rec({ name: "Z", name_normalized: "z", sectors: ["Not Valid"] }, {}); bad("bad sector accepted"); } catch { ok("invalid sector id rejected"); }
try { await rec({ name: "" }, {}); bad("empty name accepted"); } catch { ok("empty name rejected"); }
r = await rec({ name: "Alleen Naam", name_normalized: "alleen naam", identifiers: [{ kind: "tenderned", value: "T-9" }] }, {});
r.created ? ok("a record with only a name and a source id is accepted (incomplete records allowed)") : bad("incomplete record refused");

// Do-not-contact is Seinlo's own mark and no source can clear it.
await svc(`select public.mark_do_not_contact($1, 'Wil niet benaderd worden')`, [id]);
await rec({ ...first, name: "Bakkerij Jansen" }, { v: 4 });
q = await svc(`select do_not_contact, do_not_contact_reason from companies where id=$1`, [id]);
q.rows[0].do_not_contact && q.rows[0].do_not_contact_reason === "Wil niet benaderd worden" ? ok("do-not-contact mark survives new source data") : bad(JSON.stringify(q.rows[0]));

// Test data and permissions.
const t = await rec({ identifiers: [{ kind: "tenderned", value: "T-101" }], name: "Test Bakker", name_normalized: "test bakker" }, { t: 1 }, true);
t.company_id !== id ? ok("test data never merges with real companies (same source id)") : bad("test merged into real");
q = await as("authenticated", u, `select id, is_test from companies`);
q.rows.length >= 1 && q.rows.every(x => !x.is_test) ? ok("logged-in users never see test companies") : bad(JSON.stringify(q.rows));
q = await as("authenticated", u, `select count(*)::int n from company_snapshots where company_id=$1`, [t.company_id]);
q.rows[0].n === 0 ? ok("test snapshots hidden too") : bad("test snapshot visible");
q = await as("authenticated", u, `select count(*)::int n from company_field_changes`);
q.rows[0].n >= 2 ? ok("logged-in users can read real company history") : bad("history not readable");
q = await as("authenticated", u, `select kind, value from company_identifiers where company_id=$1 order by kind`, [id]);
q.rows.length >= 3 ? ok("logged-in users can read identifiers of real companies") : bad("identifiers " + q.rows.length);
q = await as("authenticated", u, `select count(*)::int n from company_identifiers where company_id=$1`, [t.company_id]);
q.rows[0].n === 0 ? ok("identifiers of test companies stay hidden") : bad("test identifiers visible");
try { await as("authenticated", u, `select public.record_company_facts('website', null, 'website', 'x', '{"name":"Hack"}', '{}', false)`); bad("user can write companies"); } catch { ok("logged-in users cannot write companies"); }
try { await as("authenticated", u, `select public.mark_do_not_contact('${id}', 'x')`); bad("user marks"); } catch { ok("only the server sets do-not-contact"); }
try { await as("authenticated", u, `insert into companies (name) values ('x')`); bad("user insert"); } catch { ok("logged-in users cannot insert companies directly"); }
try { await as("authenticated", u, `insert into company_identifiers (kind, value, company_id, source_id) values ('kvk', '99999999', '${id}', 'website')`); bad("user writes identifiers"); } catch { ok("logged-in users cannot write identifiers"); }
try { await as("anon", null, `select * from companies`); bad("anon reads"); } catch { ok("visitors without login cannot read companies"); }
q = await as("authenticated", u, `select id, status from data_sources order by id`);
const st = Object.fromEntries(q.rows.map(x => [x.id, x.status]));
st.kvk === "retired" && st.osm === "retired" && st.websearch === "active" && st.pdok === "active" && st.website === "active" && st.tenderned === "planned" && st.gleif === "planned"
  ? ok("sources: KVK and OpenStreetMap retired; web search, PDOK and websites active; TenderNed and GLEIF optional") : bad(JSON.stringify(st));
q = await svc(`select count(*)::int n from information_schema.columns where table_name='companies' and column_name in ('kvk_number','non_mailing')`);
q.rows[0].n === 0 ? ok("KVK-only company columns are gone") : bad("KVK columns remain");
try { await as("authenticated", u, `select public.delete_test_company_data()`); bad("user deletes"); } catch { ok("only the server can clear test data"); }
q = await svc(`select public.delete_test_company_data() n`);
q.rows[0].n === 1 ? ok("test data cleanup removes exactly the test companies") : bad("deleted " + q.rows[0].n);
console.log(fails ? `${fails} FAILED` : "ALL PASSED"); process.exit(fails ? 1 : 0);
