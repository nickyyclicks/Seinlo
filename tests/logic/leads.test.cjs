const L = require("../.build/lib/leads-shared.js");
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "PASS" : "FAIL", m); };
const mk = (o) => ({ id: o.id, companyId: "c" + o.id, score: 60, reason: "", status: "new", name: "X", place: "", signals: [], shortlistedOn: "2026-12-01", statusChangedAt: "2026-12-01T10:00:00Z", assignedTo: null, dealValueCents: null, ...o });
const items = [
  mk({ id: "1", name: "Eetcafé De Brug", place: "Groningen", score: 83, signals: ["speed", "seo"], shortlistedOn: "2026-12-10" }),
  mk({ id: "2", name: "Bakkerij Jansen", place: "Assen", score: 68, signals: ["job"], status: "contacted", assignedTo: "me", statusChangedAt: "2026-12-11T09:00:00Z" }),
  mk({ id: "3", name: "Autobedrijf Noord", place: "Haren", score: 57, signals: ["grow"], status: "won", dealValueCents: 250000 }),
  mk({ id: "4", name: "Atelier Zuid", place: "Groningen", score: 71, signals: ["seo"], status: "lost", reason: "slechte vindbaarheid" }),
];
const f = (p) => L.applyFilters(items, L.parseFilters(p), "me").map((x) => x.id).join();
ok(f({}) === "1,2", "default: open leads only (not won/lost), highest score first");
ok(f({ status: "all" }) === "1,4,2,3", "all leads by score");
ok(f({ status: "won" }) === "3", "status filter");
ok(f({ signaal: "seo", status: "all" }) === "1,4", "signal filter");
ok(f({ q: "eetcafe" }) === "1", "search ignores accents (eetcafe finds Eetcafé)");
ok(f({ q: "groningen", status: "all" }) === "1,4", "search on place");
ok(f({ q: "vindbaarheid", status: "all" }) === "4", "search on reason");
ok(f({ q: "bakkerij assen" }) === "2", "several words must all match");
ok(f({ van: "mij" }) === "2", "only leads picked up by me");
ok(f({ sort: "name", status: "all" }) === "4,3,2,1", "sort by name (Dutch order)");
ok(f({ sort: "recent" }) === "1,2", "sort newest first");
ok(f({ sort: "updated", status: "all" })[0] === "2", "sort by last update");
ok(JSON.stringify(L.parseFilters({ status: "x", sort: "y", signaal: "z" })) === JSON.stringify({ q: "", status: "open", signal: "all", mine: false, sort: "score" }), "unknown values fall back to defaults");
ok(L.filterHref("/app/leads", L.parseFilters({})) === "/app/leads" && L.filterHref("/app/leads", L.parseFilters({}), { status: "won", q: "a b" }) === "/app/leads?q=a+b&status=won", "short links without defaults");
const tl = L.buildTimeline({
  leadCreatedAt: "2026-12-05T08:00:00Z",
  signals: [{ id: "s", type: "speed", summary: "Site traag.", confidence: 0.8, sourceName: "Website", sourceUrl: "https://x.nl", detectedAt: "2026-12-04T08:00:00Z", lastSeenAt: "2026-12-10T08:00:00Z", resolvedAt: "2026-12-11T08:00:00Z", evidence: [] }],
  changes: [{ field: "size_band", oldValue: "zzp", newValue: "klein", changedAt: "2026-11-01T08:00:00Z", source: "website" }, { field: "latitude", oldValue: 53.1, newValue: 53.10001, changedAt: "2026-11-02T08:00:00Z", source: "osm" }, { field: "city", oldValue: "Haren", newValue: "Groningen", changedAt: "2026-10-01T08:00:00Z", source: "osm" }],
  events: [{ kind: "status", from: "new", to: "contacted", at: "2026-12-06T08:00:00Z", who: "u1" }, { kind: "deal", from: null, to: "250000", at: "2026-12-07T08:00:00Z", who: "u2" }, { kind: "assigned", from: null, to: "u2", at: "2026-12-06T09:00:00Z", who: "u1" }],
  people: { u1: "jij", u2: "Sam" },
});
console.log(tl.map((t) => `   ${t.at.slice(0, 10)} ${t.text}`).join("\n"));
ok(tl.map((t) => t.at).join() === [...tl.map((t) => t.at)].sort().reverse().join(), "timeline newest first");
ok(tl.some((t) => t.text === "Van Nieuw naar Benaderd (jij).") && tl.some((t) => t.text.includes("Opgepakt door Sam, toegewezen door jij")), "status and assignment written in Dutch with who did it");
ok(tl.some((t) => t.text.startsWith("Opdrachtwaarde") && t.text.includes("2.500")), "deal value in euros");
ok(tl.some((t) => t.text === "Grootte: zzp werd klein (bron: Website van het bedrijf).") && tl.some((t) => t.text === "Plaats: Haren werd Groningen (bron: OpenStreetMap)."), "changes with their source, in plain words");
ok(!tl.some((t) => t.text.startsWith("latitude")), "tiny map-point moves stay out of the timeline");
ok(tl.some((t) => t.kind === "resolved") && tl.at(-1).text.includes("Haren werd Groningen"), "solved signals shown, oldest at the bottom");
const now = new Date("2026-12-11T12:00:00Z");
ok(L.dayText("2026-12-11T08:00:00Z", now) === "Vandaag" && L.dayText("2026-12-10T08:00:00Z", now) === "Gisteren" && L.dayText("2026-11-01T08:00:00Z", now) === "1 november 2026", "dates in Dutch");
console.log(fails ? fails + " FAILED" : "ALL PASS");
