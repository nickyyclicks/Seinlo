const F = require("../.build/lib/outreach/facts.js");
const C = require("../.build/lib/outreach/check.js");
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "PASS" : "FAIL", m); };

const sig = (o) => ({ id: "x", type: "speed", summary: "", confidence: 0.8, sourceName: "Website", sourceUrl: "https://www.debrug.nl/", detectedAt: "2026-12-04T08:00:00Z", lastSeenAt: "2026-12-10T08:00:00Z", resolvedAt: null, evidence: [], ...o });
const facts = F.buildFacts({
  company: { name: "Eetcafé De Brug", place: "Groningen", province: "Groningen", sectors: ["horeca", "cafes"], website: "debrug.nl" },
  signals: [
    sig({ id: "a", type: "seo", confidence: 0.6, summary: "De homepage mist een omschrijving voor Google.", evidence: [{ label: "Geen meta description", url: "https://www.debrug.nl/" }] }),
    sig({ id: "b", type: "speed", confidence: 0.9, summary: "De homepage laadt traag op mobiel.", evidence: [{ label: "Laadtijd op mobiel (LCP)", value: "6,1 s", url: "https://pagespeed.web.dev/" }, { label: "Prestatiescore mobiel", value: "38 van 100" }] }),
    sig({ id: "c", type: "job", resolvedAt: "2026-12-09T08:00:00Z", summary: "Oude vacature" }),
  ],
});
console.log(F.factSheet(facts).split("\n").map((l) => "   " + l).join("\n"));
ok(facts.find((f) => f.id === "C2").text === "Vestigingsplaats: Groningen", "place without duplicate province");
ok(facts.find((f) => f.id === "S1").text.includes("Websiteprobleem") && facts.find((f) => f.id === "S2").text.includes("Vindbaarheid"), "strongest signal first");
ok(!facts.some((f) => f.text.includes("Oude vacature")), "solved signals left out");
ok(facts.find((f) => f.id === "E1.1").text === "Laadtijd op mobiel (LCP): 6,1 s", "evidence with value");
ok(F.signalFactIds(facts).length === 5, "signal and evidence ids");
ok(facts.find((f) => f.id === "C3").text === "Soort bedrijf: horeca, cafés", "kind of business by Seinlo sector name");
ok(F.buildFacts({ company: { name: "X", place: "", province: null, sectors: [], website: null }, signals: [] }).every((f) => !f.id.startsWith("C3")), "no kind of business when it is unknown (never guessed)");
ok(!F.factSheet(facts).match(/kvk|handelsregister/i), "no KVK facts in the fact sheet");

const v = (o = {}) => ({
  subject: "Je homepage op mobiel",
  first_message: "Hoi,\n\nIk keek naar de website van Eetcafé De Brug en zag dat de homepage op mobiel 6,1 s nodig heeft om te laden. De prestatiescore is 38 van 100. Ik help bedrijven in Groningen met snellere websites. Mag ik je mijn bevindingen sturen?\n\nGroet,\nSanne\nStudio Noord",
  follow_up: "Hoi, vorige week stuurde ik je een bericht over de laadtijd van je homepage. Ik zag ook dat Google geen omschrijving van de pagina krijgt. Zal ik een gratis websitecheck sturen?\n\nSanne",
  call_script: "Opening: Sanne van Studio Noord, ik bel over je website.\nObservatie: homepage laadt in 6,1 s op mobiel.\nVraag: merk je dat zelf ook?\nVraag: wie doet je website nu?\nGeen interesse: helemaal goed, mag ik de bevindingen mailen?\nAfsluiting: dank je wel.",
  ...o,
});
const u = (o = {}) => ({
  subject: "Uw homepage op mobiel",
  first_message: "Goedemiddag,\n\nIk zag dat de homepage van Eetcafé De Brug op mobiel 6,1 s nodig heeft om te laden. Mag ik u mijn bevindingen sturen?\n\nMet vriendelijke groet,\nSanne\nStudio Noord",
  follow_up: "Goedemiddag, vorige week stuurde ik u een bericht over de laadtijd van uw homepage. Zal ik een gratis websitecheck sturen?\n\nSanne",
  call_script: "Opening: Sanne van Studio Noord.\nVraag: wie onderhoudt uw website?\nAfsluiting: dank u wel.",
  ...o,
});
const allowed = "Naam afzender: Sanne\nBureau: Studio Noord\nDiensten: Websites, SEO";
const good = { explanation: "De Brug heeft een trage homepage (6,1 s) en mist een omschrijving voor Google. Dat past bij websites en SEO.", facts_used: ["S1", "E1.1", "E1.2", "C1"], je: v(), u: u() };
const codes = (d) => C.checkDraft(d, facts, allowed).map((i) => i.code);
const show = (d) => C.checkDraft(d, facts, allowed).map((i) => "      " + i.message).join("\n");

ok(codes(good).length === 0, "a grounded draft passes" + (codes(good).length ? "\n" + show(good) : ""));
ok(codes({ ...good, facts_used: ["S9", "C1"] }).includes("unknown_fact"), "unknown fact id caught");
ok(codes({ ...good, facts_used: ["C1"] }).includes("no_signal"), "a draft without a signal is caught");
ok(codes({ ...good, je: v({ first_message: good.je.first_message.replace("6,1 s", "8 seconden") }) }).includes("number"), "an invented number is caught");
ok(codes({ ...good, je: v({ first_message: good.je.first_message + " Ik deed dit al voor 40 restaurants." }) }).includes("number"), "an invented track record is caught");
ok(!codes({ ...good, je: v({ call_script: good.je.call_script + "\nVraag: heb je 10 minuten deze week?" }) }).includes("number"), "a short call (10 minuten) is allowed");
ok(codes({ ...good, je: v({ first_message: good.je.first_message + " Kijk op www.voorbeeld.nl." }) }).includes("domain"), "an unknown website is caught");
ok(!codes({ ...good, je: v({ first_message: good.je.first_message + " Je site debrug.nl" }) }).includes("domain"), "the company's own website is allowed");
ok(codes({ ...good, je: v({ first_message: "Ik hoop dat deze mail je goed bereikt. " + good.je.first_message }) }).includes("cliche"), "sales cliché caught");
ok(codes({ ...good, u: u({ first_message: good.u.first_message + " Wij garanderen meer klanten." }) }).includes("cliche"), "promised results caught");
ok(codes({ ...good, je: v({ subject: "Snellere site!" }) }).includes("exclamation"), "exclamation mark caught");
ok(codes({ ...good, je: v({ follow_up: good.je.follow_up + " 🚀" }) }).includes("emoji"), "emoji caught");
ok(codes({ ...good, je: v({ follow_up: "Kort nog — de laadtijd." }) }).includes("dash"), "long dash caught");
ok(codes({ ...good, je: v({ first_message: "Beste [naam], " + good.je.first_message }) }).includes("placeholder"), "placeholder caught");
ok(codes({ ...good, je: v({ follow_up: "Mag ik u bellen?" }) }).includes("formality_je"), "u in the je version caught");
ok(codes({ ...good, u: u({ follow_up: "Mag ik je bellen?" }) }).includes("formality_u"), "je in the u version caught");
ok(codes({ ...good, je: v({ first_message: "woord ".repeat(140) }) }).includes("long"), "too long caught");
ok(C.tidy("Snel — en goed!  🚀\n\n\n\nGroet") === "Snel, en goed.\n\nGroet", "tidy fixes dashes, exclamation marks, emoji and blank lines");
console.log(fails ? fails + " FAILED" : "ALL PASS");
