// Data sources without KVK: OpenStreetMap discovery, PDOK placing, fact validation and the
// ingestion pipeline when a source or PDOK is unavailable. No internet: every answer is a fixture.
const OSM = require("../.build/lib/data/sources/osm.js");
const P = require("../.build/lib/data/pdok.js");
const F = require("../.build/lib/data/facts.js");
const { runPipeline } = require("../.build/lib/data/pipeline.js");
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "PASS" : "FAIL", m); };

const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// ---------- An Overpass answer, as OpenStreetMap gives it ----------
const OVERPASS = { elements: [
  { type: "node", id: 1132573105, lat: 53.2253419, lon: 6.5283279, tags: { name: "Bakkerij van Esch", shop: "bakery", "addr:street": "Siersteenlaan", "addr:housenumber": "462", "addr:postcode": "9743 ES", "addr:city": "Groningen", phone: "+31 50 123 4567", email: "info@example.nl", opening_hours: "Mo-Fr 08:30-17:30", website: "https://www.bakkerijvanesch.nl/winkel" } },
  { type: "way", id: 55, center: { lat: 53.2194, lon: 6.5665 }, tags: { name: "Kapsalon Knip", shop: "hairdresser" } },
  { type: "node", id: 7, lat: 53.2, lon: 6.5, tags: { shop: "bakery" } }, // no name: skipped
  { type: "node", id: 8, lat: 53.2, lon: 6.5, tags: { name: "Leeg pand", shop: "vacant" } }, // vacant: not a business
  { type: "node", id: 9, lat: 53.21, lon: 6.55, tags: { name: "Studio Facebook", office: "consulting", website: "https://facebook.com/studio" } },
] };

// Query
const q = OSM.buildOverpassQuery("0014", ["bakkerijen"], 100);
ok(q.includes('area["ref:gemeentecode"="0014"]["admin_level"="8"]') && q.includes('nwr(area.a)["name"]["shop"="bakery"];') && q.includes("out center tags 100;"), "Overpass query: municipality by official code, named businesses, bakery tags");
ok(!q.includes('"office"'), "only the chosen sectors are searched");
let threw = false; try { OSM.buildOverpassQuery('0014"];out;', []); } catch { threw = true; }
ok(threw, "a malformed municipality code is refused (no query injection)");

// Mapping one object
const m = { name: "Groningen", code: "0014", province: "Groningen" };
const one = OSM.elementToFacts(OVERPASS.elements[0], m);
const f = one.facts;
ok(f.name === "Bakkerij van Esch" && f.identifiers[0].kind === "osm" && f.identifiers[0].value === "node/1132573105", "name and OpenStreetMap id");
ok(f.sectors.join() === "detailhandel,bakkerijen,food" && f.sector_group === "G" && f.category_tags.includes("osm:shop=bakery"), "sectors, sector group and the raw category");
ok(f.postcode === "9743ES" && f.street === "Siersteenlaan" && f.house_number === "462" && f.municipality === "Groningen" && f.province === "Groningen", "address normalised, municipality and province from PDOK's municipality");
ok(f.website_domain === "bakkerijvanesch.nl" && f.latitude === 53.225342 && f.longitude === 6.528328, "website domain and rounded location");
ok(!("phone" in one.raw.tags) && !("email" in one.raw.tags) && !("opening_hours" in one.raw.tags) && !JSON.stringify(one).includes("123 4567"), "phone, e-mail and opening hours are never kept");
ok(one.raw.licence === "ODbL 1.0" && one.raw.attribution === "© OpenStreetMap-bijdragers", "licence and credit kept with the raw record");
ok(!("kvk_number" in f) && !f.identifiers.some((i) => i.kind === "kvk"), "no KVK number needed or invented");
ok(OSM.elementToFacts(OVERPASS.elements[1], m).facts.sectors.join() === "kappers_beauty", "a way uses its centre point; hairdresser is not retail");
ok(OSM.elementToFacts(OVERPASS.elements[2], m) === null && OSM.elementToFacts(OVERPASS.elements[3], m) === null, "objects without a name and vacant shops are skipped");
ok(!OSM.elementToFacts(OVERPASS.elements[4], m).facts.website_domain, "a social media page is not taken as the company's own website");

// A company without KVK number, postcode or address is valid
const v = F.validateFacts(OSM.elementToFacts(OVERPASS.elements[1], null).facts);
ok(v.ok && !v.facts.postcode && !v.facts.street, "a company with only a name, map id and location is accepted");
ok(!F.validateFacts({ name: "Zonder herkenning" }).ok, "a bare name cannot be recognised later, so it is refused");
ok(F.validateFacts({ name: "Bij de kerk", name_normalized: "bij de kerk", latitude: 53.2, longitude: 6.5 }).ok, "name plus location is enough");
ok(F.validateFacts({ identifiers: [{ kind: "kvk", value: "12345678" }], website_domain: "a.nl" }).ok, "a website can add only an identifier, without a name");
ok(!F.validateFacts({ name: "X", identifiers: [{ kind: "kvk", value: "1234" }] }).ok && !F.validateFacts({ name: "X", identifiers: [{ kind: "osm", value: "node/abc" }] }).ok, "identifiers must have the right format");
ok(!F.validateFacts({ name: "X", website_domain: "x.nl", latitude: 40.1, longitude: 6.5 }).ok, "a location outside the Netherlands is refused");

// ---------- PDOK ----------
(async () => {
  const pdok = (docs) => async () => json({ response: { docs } });
  ok((await P.findMunicipality("groningen", pdok([{ gemeentenaam: "Groningen", gemeentecode: "0014", provincienaam: "Groningen" }])))?.code === "0014", "PDOK: municipality name to official code");
  ok((await P.placeForPoint(53.2, 6.5, pdok([{ woonplaatsnaam: "Groningen", gemeentenaam: "Groningen", provincienaam: "Groningen", afstand: 12 }])))?.city === "Groningen", "PDOK: a point gets its place");
  ok((await P.placeForPoint(53.2, 6.5, pdok([{ woonplaatsnaam: "Ver", gemeentenaam: "Ver", provincienaam: "Groningen", afstand: 900 }]))) === null, "PDOK: no place when the nearest address is too far away");
  ok((await P.placeForPostcode("9743ES", async () => { throw new Error("offline"); })) === null && (await P.placeForPoint(53, 6, async () => json({}, 503))) === null, "PDOK unreachable: no place, no crash");

  // ---------- The OpenStreetMap source end to end, with a fake Overpass ----------
  let calls = 0;
  const busyThenOk = async () => (++calls === 1 ? json({}, 429) : json(OVERPASS));
  const src = OSM.osmSource({ fetchImpl: busyThenOk, findMunicipality: async () => m, retryDelays: [1] });
  const found = await src.discover({ gemeente: "Groningen", sectors: ["bakkerijen"] }, 50);
  ok(calls === 2 && found.refs.length === 4 && found.searched === 5, "Overpass busy once: Seinlo waits and asks again; unnamed objects are not listed");
  const rec = await src.fetch(found.refs[0]);
  ok(rec.sourceUrl === "https://www.openstreetmap.org/node/1132573105" && rec.facts.name === "Bakkerij van Esch", "fetch gives the facts and a link to the map object");
  const down = OSM.osmSource({ fetchImpl: async () => json({}, 504), findMunicipality: async () => m, retryDelays: [1] });
  let msg = ""; try { await down.discover({ gemeente: "Groningen" }, 10); } catch (e) { msg = e.message; }
  ok(/te druk/.test(msg), "Overpass keeps failing: a clear Dutch error");
  let nf = ""; try { await OSM.osmSource({ fetchImpl: busyThenOk, findMunicipality: async () => null }).discover({ gemeente: "Atlantis" }, 10); } catch (e) { nf = e.message; }
  ok(/niet gevonden/.test(nf), "unknown municipality: a clear Dutch error");

  // ---------- The pipeline, with a store in memory ----------
  function memoryStore() {
    const s = { runs: [], records: [], fresh: new Set(), failNext: false };
    s.startRun = async () => { s.runs.push({}); return s.runs.length; };
    s.finishRun = async (id, report, failed) => { s.runs[id - 1] = { report, failed }; };
    s.recentlyFetched = async () => s.fresh;
    s.record = async (a) => {
      if (s.failNext) { s.failNext = false; throw new Error("db weg"); }
      const seen = s.records.find((r) => r.facts.identifiers?.[0]?.value === a.facts.identifiers?.[0]?.value);
      s.records.push(a);
      return { created: !seen, changed_fields: seen ? 0 : 5 };
    };
    return s;
  }
  const okSrc = () => OSM.osmSource({ fetchImpl: async () => json(OVERPASS), findMunicipality: async () => m, retryDelays: [1] });
  const st = memoryStore();
  const r1 = await runPipeline(okSrc(), { gemeente: "Groningen" }, st, async () => ({}));
  ok(r1.created === 3 && r1.notFound === 1 && r1.rejected.length === 0 && st.runs[0].failed === false, "discovery through OpenStreetMap stores 3 companies and skips the vacant shop");
  ok(st.records.every((r) => r.source === "osm" && r.kind === "osm" && r.isTest === false), "records go in with source osm");
  const r2 = await runPipeline(okSrc(), { gemeente: "Groningen" }, st, async () => ({}));
  ok(r2.created === 0 && r2.unchanged === 3, "a second run changes nothing (idempotent)");
  st.fresh = new Set(["osm:node/1132573105"]);
  const r3 = await runPipeline(okSrc(), { gemeente: "Groningen" }, st, async () => ({}));
  ok(r3.skippedFresh === 1, "companies read recently from this source are skipped");

  // PDOK down while importing: companies are still stored, without a place
  const st2 = memoryStore();
  const noPlace = OSM.osmSource({ fetchImpl: async () => json(OVERPASS), findMunicipality: async () => ({ name: "Groningen", code: "0014", province: null }), retryDelays: [1] });
  const r4 = await runPipeline(noPlace, { gemeente: "Groningen" }, st2, async () => { throw new Error("PDOK offline"); });
  ok(r4.created === 3 && r4.unplaced === 3 && r4.errors.length === 0, "PDOK unavailable: companies stored anyway, place filled in on a later run");
  const r4b = await runPipeline(noPlace, { gemeente: "Groningen" }, memoryStore(), async () => ({ province: "Groningen", municipality: "Groningen" }));
  ok(r4b.placed === 3, "with PDOK back, the place is added");

  // The source is down: the run fails cleanly and stored companies are untouched
  const before = st.records.length;
  const r5 = await runPipeline(OSM.osmSource({ fetchImpl: async () => json({}, 503), findMunicipality: async () => m, retryDelays: [1] }), { gemeente: "Groningen" }, st, async () => ({}));
  ok(r5.errors.length === 1 && st.records.length === before && st.runs.at(-1).failed === true, "OpenStreetMap unavailable: run marked failed, nothing stored or changed");

  // One database error does not stop the rest
  const st3 = memoryStore(); st3.failNext = true;
  const r6 = await runPipeline(okSrc(), { gemeente: "Groningen" }, st3, async () => ({}));
  ok(r6.created === 2 && r6.rejected.some((x) => x.reason.startsWith("Database")), "one failed save is reported; the other companies are stored");

  console.log(fails ? fails + " FAILED" : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
