// Phase 9 database tests: win intelligence.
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
let q;
const mkAgency = async (i) => {
  const u = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [`u${i}@x.nl`, JSON.stringify({ agency_name: "Bureau " + i })])).rows[0].id;
  const ag = (await db.query(`select agency_id from agency_members where user_id=$1`, [u])).rows[0].agency_id;
  return { u, ag };
};
let kvk = 10000000;
const comp = async (o = {}) => (await svc(`select public.record_company_facts('website', null, 'website', 'x', $1, '{}', false) as r`,
  [JSON.stringify({ identifiers: [{ kind: "domain", value: "b" + kvk++ + ".nl" }], name: "Bedrijf " + kvk, name_normalized: "bedrijf " + kvk, province: "Groningen", sector_group: "I", size_band: "klein", ...o })])).rows[0].r.company_id;
const sig = async (c, type) => (await svc(`insert into signals (company_id, type, summary, source_name, source_url, fingerprint) values ($1, $2, 'x', 'x', 'https://x.nl', gen_random_uuid()::text) returning id`, [c, type])).rows[0].id;
const mkLead = async (ag, c, signals, score = 75) => (await svc(`insert into leads (agency_id, company_id, score, reason, signal_ids) values ($1, $2, $3, 'x', $4) returning id`, [ag, c, score, signals])).rows[0].id;
const setStatus = (uid, id, s, extra = "") => as("authenticated", uid, `update leads set status=$2${extra} where id=$1 returning id`, [id, s]);

const A = await mkAgency(1), B = await mkAgency(2);
const c1 = await comp(); const s1 = await sig(c1, "job"), s2 = await sig(c1, "speed");
const l1 = await mkLead(A.ag, c1, [s1, s2], 88);
await setStatus(A.u, l1, "won");
q = await svc(`select * from lead_outcomes where lead_id=$1`, [l1]);
const o = q.rows[0];
o && o.outcome === "won" && o.sector === "I" && o.size_band === "2-9" && o.score_band === "85-100" && o.signal_types.join() === "job,speed"
  ? ok("winning a lead records the outcome with signals, sector, size and score band") : bad("outcome " + JSON.stringify(o));
await as("authenticated", A.u, `update leads set deal_value_cents=250000 where id=$1`, [l1]);
q = await svc(`select deal_value_cents from lead_outcomes where lead_id=$1`, [l1]);
Number(q.rows[0].deal_value_cents) === 250000 ? ok("deal value follows the lead") : bad("deal");
await svc(`update companies set size_band='groot' where id=$1`, [c1]);
await as("authenticated", A.u, `update leads set deal_value_cents=300000 where id=$1`, [l1]);
q = await svc(`select size_band from lead_outcomes where lead_id=$1`, [l1]);
q.rows[0].size_band === "2-9" ? ok("characteristics stay as they were when the lead was won") : bad("frozen");
await setStatus(A.u, l1, "lost", ", lost_reason='chose_other'");
q = await svc(`select outcome, lost_reason, deal_value_cents from lead_outcomes where lead_id=$1`, [l1]);
q.rows[0].outcome === "lost" && q.rows[0].lost_reason === "chose_other" && q.rows[0].deal_value_cents === null ? ok("lost with a reason; a lost lead has no revenue") : bad("lost " + JSON.stringify(q.rows[0]));
await setStatus(A.u, l1, "meeting");
q = await svc(`select count(*)::int n from lead_outcomes where lead_id=$1`, [l1]);
q.rows[0].n === 0 ? ok("moving a lead back removes the outcome") : bad("removed");
q = await svc(`select lost_reason from leads where id=$1`, [l1]);
q.rows[0].lost_reason === null ? ok("the lost reason is cleared when the lead is no longer lost") : bad("reason clear");
await setStatus(A.u, l1, "won");
q = await as("authenticated", B.u, `select count(*)::int n from lead_outcomes`);
q.rows[0].n === 0 ? ok("another agency cannot see the outcomes or revenue") : bad("cross read");
q = await as("authenticated", A.u, `select count(*)::int n from lead_outcomes`);
q.rows[0].n === 1 ? ok("the agency sees its own outcome") : bad("own read");
try { await as("authenticated", A.u, `insert into lead_outcomes (lead_id, agency_id, outcome) values ($1, $2, 'won')`, [await mkLead(A.ag, await comp(), []), A.ag]); bad("direct insert"); } catch { ok("outcomes cannot be written by hand"); }
try { await as("authenticated", A.u, `update leads set status='lost', lost_reason='nonsense' where id=$1`, [l1]); bad("bad reason"); } catch { ok("unknown reasons are refused"); }
q = await as("authenticated", A.u, `update leads set feedback=-1, feedback_reason='too_small' where id=$1 returning feedback_reason`, [l1]);
q.rows[0]?.feedback_reason === "too_small" ? ok("thumbs down with a reason") : bad("fb reason");
q = await as("authenticated", A.u, `update leads set feedback=1 where id=$1 returning feedback_reason`, [l1]);
q.rows[0]?.feedback_reason === null ? ok("reason cleared on thumbs up") : bad("fb clear");

// Market insights: hidden until 5 agencies and 40 outcomes.
q = await as("authenticated", A.u, `select * from market_insights()`);
q.rows.length === 0 ? ok("no shared insights while there is too little data") : bad("early insight " + JSON.stringify(q.rows));
const agencies = [A, B];
for (let i = 3; i <= 6; i++) agencies.push(await mkAgency(i));
let n = 0;
for (const g of agencies) for (let k = 0; k < 8; k++) {
  const c = await comp({ sector_group: k % 2 ? "G" : "I" });
  const l = await mkLead(g.ag, c, [await sig(c, k % 3 ? "job" : "speed")], 60);
  await setStatus(g.u, l, k % 4 === 0 ? "won" : "lost"); n++;
}
q = await as("authenticated", B.u, `select * from market_insights()`);
const all = q.rows.find((r) => r.dimension === "all");
all && all.total >= 40 && all.agencies === 6 ? ok("insights appear once 6 agencies have 49 outcomes") : bad("all " + JSON.stringify(q.rows));
const keys = Object.keys(q.rows[0] ?? {}).join();
keys === "dimension,value,total,positive,agencies" ? ok("insights hold only counts: no names, amounts or agencies") : bad("keys " + keys);
q.rows.every((r) => r.total >= 40 && r.agencies >= 5) ? ok("every shared group has at least 5 agencies and 40 leads") : bad("thresholds");
const job = q.rows.find((r) => r.dimension === "signal" && r.value === "job");
const speed = q.rows.find((r) => r.dimension === "signal" && r.value === "speed");
!job && !speed && q.rows.some((r) => r.dimension === "size") ? ok("groups under 40 leads stay hidden (job 31, speed 18), larger ones show") : bad("small group");
await svc(`update agency_profiles set share_insights=false where agency_id=$1`, [agencies[5].ag]);
q = await as("authenticated", B.u, `select * from market_insights() where dimension='all'`);
q.rows[0]?.agencies === 5 && q.rows[0]?.total === 41 ? ok("an agency that stops sharing is left out of the totals") : bad("opt out " + JSON.stringify(q.rows));
await svc(`update agency_profiles set share_insights=false where agency_id=$1`, [agencies[4].ag]);
q = await as("authenticated", B.u, `select * from market_insights()`);
q.rows.length === 0 ? ok("with only 4 sharing agencies nothing is shown at all") : bad("4 agencies");
q = await as("authenticated", A.u, `update agency_profiles set share_insights=false where agency_id=$1 returning share_insights`, [A.ag]);
q.rows[0]?.share_insights === false ? ok("member can switch sharing off") : bad("toggle");
try { await as("anon", null, `select * from market_insights()`); bad("anon insights"); } catch { ok("visitors without login cannot read insights"); }
console.log(fails ? fails + " FAILED" : "ALL PASS");
