const { scoreLead, sizeOf } = require("../.build/lib/scoring/score.js");
const { readSectors, readServices, sectorMatch, sectorGroup, SECTORS } = require("../.build/lib/scoring/dictionaries.js");
const { sectorsFromText } = require("../.build/lib/discovery/read-company.js");
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "PASS" : "FAIL", m); };
const now = new Date("2026-12-11T09:00:00Z");
const daysAgo = (d) => new Date(now.getTime() - d * 864e5).toISOString();
const agency = { website: "https://bureau-noord.nl", services: ["Webdesign", "SEO"], target_audience: "", positioning: "", tone: "", default_formality: "je", ideal_clients: "", ideal_sectors: ["Horeca", "Kappers"], ideal_sizes: ["klein"], provinces: ["Groningen"], whole_country: false, analysis_id: null, onboarded_at: "x" };
const company = { id: "c1", name: "Eetcafé De Brug", sectors: ["horeca", "restaurants"], size_band: "klein", province: "Groningen", municipality: "Groningen", website_domain: "debrug.nl", do_not_contact: false, is_active: true };
const sig = (type, conf, age, extra = {}) => ({ id: type + age, type, summary: `${type} probleem`, confidence: conf, detected_at: daysAgo(age), last_seen_at: daysAgo(extra.seen ?? age), source_name: extra.src ?? "website", evidence_count: 2 });
const run = (o = {}) => scoreLead({ agency: o.agency ?? agency, company: o.company ?? company, signals: o.signals ?? [sig("speed", 0.85, 1), sig("seo", 0.8, 1)], feedback: o.feedback ?? {}, now });

// Dictionaries
ok(readServices(["Webdesign", "SEO"]).join() === "web,seo", "services: webdesign + SEO recognised");
ok(readServices(["PR en persberichten"]).includes("communicatie") && !readServices(["Apparatuur"]).includes("web"), "services: 'pr' as a whole word only (no 'app' in 'apparatuur')");
const rs = readSectors(["Horeca", "MKB", "Ruimtevaart"]);
ok(rs.recognised.length === 1 && rs.anyBusiness[0] === "MKB" && rs.unrecognised[0] === "Ruimtevaart", "sectors: recognised / any business / unknown kept apart");
ok(sectorMatch(readSectors(["kapsalons"]), ["kappers_beauty"])?.sector === "kappers en beauty" && !sectorMatch(readSectors(["kapsalons"]), ["horeca"]), "sector match by Seinlo sector id");
ok(new Set(SECTORS.map((x) => x.id)).size === SECTORS.length && SECTORS.every((x) => /^[a-z0-9_]+$/.test(x.id) && /^[A-X]$/.test(x.group)), "sector ids unique, groups A..X");
ok(sectorsFromText("Bakkerij Jansen | Ambachtelijk brood en banket").includes("bakkerijen"), "a bakery website: sector bakeries, from its own words");
ok(sectorsFromText("Kapsalon Mooi. Knippen en kleuren in Assen").join() === "kappers_beauty", "a hair salon website is not counted as retail");
ok(sectorsFromText("Welkom bij ons").length === 0 && !sectorsFromText("Dictee oefenen").includes("ict_software"), "no sector without a recognisable word; short words only match whole words");
ok(sectorGroup(["bakkerijen"]) === "G" && sectorGroup(["horeca", "restaurants"]) === "I" && sectorGroup([]) === null, "sector group for statistics");
ok(sizeOf(1) === "zzp" && sizeOf(6) === "klein" && sizeOf(30) === "mkb" && sizeOf(300) === "groot", "size buckets");

// Scoring
const a = run(), b = run();
ok(a.score === b.score && a.explanation === b.explanation, `deterministic: same facts, same score (${a.score})`);
ok(a.score >= 70 && a.parts.find(p => p.key === "fit").points === 30, `strong fit + web/SEO problems for a web/SEO agency scores high (${a.score}, fit 30/30)`);
const sum = a.parts.reduce((n, p) => n + p.points, 0);
ok(Math.abs(Math.round(sum) - a.score) <= 1, `parts add up to the score (${sum.toFixed(1)} ≈ ${a.score})`);
ok(a.parts.every(p => p.lines.length > 0) && /Score \d+ van 100/.test(a.explanation), "every part has a written reason");
const social = run({ agency: { ...agency, services: ["Social media"] } });
ok(social.score < a.score - 10, `same company scores lower for a social-media agency (${social.score} vs ${a.score})`);
const old = run({ signals: [sig("speed", 0.85, 120, { seen: 90 }), sig("seo", 0.8, 120, { seen: 100 })] });
ok(old.score < a.score - 15, `stale signals score lower (${old.score})`);
const job = run({ signals: [sig("job", 0.8, 3)] , agency: { ...agency, services: ["Marketing", "Social media"] } });
const jobOld = run({ signals: [sig("job", 0.8, 60)] , agency: { ...agency, services: ["Marketing", "Social media"] } });
ok(job.score > jobOld.score, `a 3-day-old vacancy beats a 60-day-old one (${job.score} > ${jobOld.score})`);
ok(run({ company: { ...company, sectors: ["ict_software"] } }).score === a.score - 15, "outside the agency's sectors loses exactly 15 points");
ok(run({ company: { ...company, size_band: "mkb" } }).score === a.score - 5, "adjacent size loses 5 points");
const unknown = run({ company: { ...company, sectors: [], size_band: null } });
ok(!unknown.excluded && unknown.score === a.score - 7 - 4, `unknown sector and size count as neutral, not as a mismatch (${unknown.score})`);
ok(unknown.score > run({ company: { ...company, sectors: ["ict_software"], size_band: "groot" } }).score, "unknown scores above a known mismatch");
ok(unknown.parts.find(p => p.key === "fit").lines.some(l => l.includes("neutraal")), "the explanation says unknown facts count as neutral");
ok(!/kvk|sbi/i.test(a.explanation + unknown.explanation), "no KVK or SBI in explanations");
const two = run({ signals: [sig("speed", 0.85, 1), sig("grow", 0.8, 5, { src: "Bedrijfsgegevens in Seinlo" })] });
ok(two.parts.find(p => p.key === "evidence").points > a.parts.find(p => p.key === "evidence").points || two.parts.find(p => p.key === "evidence").points === 15, "two independent sources give more evidence points");
const up = run({ feedback: { speed: { up: 3, down: 0 } } }), down = run({ feedback: { speed: { up: 0, down: 4 } } });
ok(up.score > a.score && down.score < a.score && up.score - a.score <= 5, `feedback nudges the score at most 5 points (${down.score} < ${a.score} < ${up.score})`);
// Exclusions
ok(run({ company: { ...company, do_not_contact: true } }).excluded === "het bedrijf wil niet benaderd worden", "do-not-contact mark excludes");
ok(run({ company: { ...company, province: "Limburg" } }).excluded?.includes("werkgebied"), "outside working area excludes");
ok(run({ signals: [] }).excluded === "geen actuele signalen", "no signals excludes");
ok(run({ company: { ...company, website_domain: "bureau-noord.nl" } }).excluded === "dit is je eigen bedrijf", "the agency itself is never a lead");
ok(run({ company: { ...company, is_active: false } }).score === 0, "inactive company scores 0");
ok(!run({ agency: { ...agency, services: [] } }).excluded && run({ agency: { ...agency, services: [] } }).parts[0].lines.some(l => l.includes("herkent je diensten")), "unknown services: half weight, with an explanation");
console.log("\nExample explanation:\n" + a.explanation + "\n\nShort reason: " + a.reason);
console.log(fails ? fails + " FAILED" : "ALL PASS");
