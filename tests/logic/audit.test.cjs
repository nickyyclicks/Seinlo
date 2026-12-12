const B = require("../.build/lib/audit/build.js"), L = require("../.build/lib/audit/lighthouse.js"), BR = require("../.build/lib/audit/brand.js");
let fails = 0; const t = (ok, m) => { console.log(ok ? "PASS" : "FAIL", m); if (!ok) fails++; };
const home = (o = {}) => ({ title: "Bakkerij Jansen in Assen", description: "x".repeat(120), h1: ["Brood"], viewport: true, canonical: "https://x.nl/", lang: "nl", noindex: false, structuredData: true, openGraph: true, images: 10, imagesWithoutAlt: 0, scripts: 3, copyrightYear: 2026, internalPaths: [], careersUrl: null, locationPaths: [], growthPhrases: [], ...o });
const site = (o = {}, h = {}) => ({ domain: "x.nl", checkedAt: "", reachable: true, error: null, status: 200, finalUrl: "https://x.nl/", https: true, httpsWorks: true, httpRedirectsToHttps: true, redirects: 0, responseMs: 300, htmlBytes: 1, truncated: false, home: home(h), robotsFound: true, sitemapFound: true, careers: null, pagespeed: null, ...o });
const lh = (perf, audits = {}, seo = 100) => L.parseLighthouse({ lighthouseResult: { lighthouseVersion: "13.7.0", finalUrl: "https://x.nl/", categories: { performance: { score: perf }, seo: { score: seo / 100 }, accessibility: { score: 0.9 } }, audits: Object.fromEntries(Object.entries(audits).map(([k, v]) => [k, typeof v === "object" ? v : { score: null, numericValue: v }])) } }, "mobile");

// A healthy site: nothing to recommend, nothing invented.
let r = B.buildAudit({ url: "https://x.nl/", website: site(), mobile: lh(0.95, { "largest-contentful-paint": 1800 }), desktop: lh(0.99) });
t(r.recommendations.length === 0, "healthy site gets no made-up recommendations");
t(r.scores.mobile === 95 && r.scores.desktop === 99, "scores come straight from Lighthouse");
t(r.checks.find(c => c.id === "lcp").value === "1,8 s", "Dutch number format (1,8 s)");

// A poor site.
r = B.buildAudit({ url: "https://x.nl/", website: site({ https: false, httpRedirectsToHttps: null }, { title: "", description: "", h1: [], viewport: false }), mobile: lh(0.31, { "largest-contentful-paint": 7400, "total-blocking-time": 900, "total-byte-weight": 6e6 }), desktop: lh(0.6) });
t(r.recommendations.length === 3, "poor site gets exactly three recommendations");
t(r.recommendations[0].checkId === "https", "missing https comes first");
t(new Set(r.recommendations.map(x => x.checkId)).size === 3, "three different problems");
const themes = r.recommendations.map(x => x.checkId);
t(!(themes.includes("lcp") && themes.includes("perf_mobile")), "not two speed points when other themes are waiting");
t(r.recommendations.every(x => !/!/.test(x.why + x.action + x.title)), "no exclamation marks");
const perf = B.buildAudit({ url: "https://x.nl/", website: site(), mobile: lh(0.31, { "largest-contentful-paint": 7400 }), desktop: null }).recommendations;
t(perf[0].why.includes("31 van 100") || perf[0].why.includes("7,4 s"), "recommendation quotes the measured value: " + perf[0].why);

// Without Google's measurement: nothing guessed.
r = B.buildAudit({ url: "https://x.nl/", website: site(), mobile: null, desktop: null });
t(r.scores.mobile === null && r.checks.find(c => c.id === "perf_mobile").status === "unknown", "no PageSpeed: speed marked as not measured");
t(!r.checks.some(c => c.id === "lcp"), "no PageSpeed: no invented loading times");
t(B.summary(r.checks).total === r.checks.filter(c => c.status !== "unknown").length, "summary skips unmeasured checks");

// Titles and descriptions.
const ttl = (title) => B.buildAudit({ url: "", website: site({}, { title }), mobile: null, desktop: null }).checks.find(c => c.id === "title");
t(ttl("").status === "bad" && ttl("x".repeat(70)).status === "warn" && ttl("Goede titel van een bedrijf").status === "good", "title length bands");
r = B.recommend([{ id: "title", group: "seo", label: "", status: "warn", value: "70 tekens, te lang", source: "seinlo" }]);
t(r[0].why === "De paginatitel heeft 70 tekens. Google toont er ongeveer 60.", "title advice reads well");
t(B.buildAudit({ url: "", website: site({ responseMs: 45 }), mobile: null, desktop: null }).checks.find(c => c.id === "server").value === "45 ms", "fast server shown in ms");

// Lighthouse parser safety.
const shot = L.parseLighthouse({ lighthouseResult: { categories: {}, audits: { "final-screenshot": { details: { data: "data:image/jpeg;base64,AAAA" } } } } }, "mobile");
t(shot.screenshot === "data:image/jpeg;base64,AAAA", "screenshot kept");
const evil = L.parseLighthouse({ lighthouseResult: { categories: {}, audits: { "final-screenshot": { details: { data: "javascript:alert(1)" } } } } }, "mobile");
t(evil.screenshot === null, "anything that is not a plain image is dropped");
t(L.parseLighthouse(null, "mobile") === null && L.parseLighthouse({ lighthouseResult: { audits: {} } }, "mobile") === null, "an answer without scores counts as not measured");

// Brand colours.
t(BR.brandColor("#ff00aa") === "#FF00AA" && BR.brandColor("red") === BR.DEFAULT_BRAND && BR.brandColor("#fff;}") === BR.DEFAULT_BRAND, "only real hex colours are used");
t(BR.textOn("#FFD66B") === "#12151C" && BR.textOn("#1F2A6B") === "#FFFFFF", "text on the colour stays readable");
t(BR.brandTextColor("#FFD66B") === "#12151C" && BR.brandTextColor("#1F6F5C") === "#1F6F5C", "light colours are not used for text on white");
t(BR.validLogo("data:image/png;base64,iVBORw0KGgo=") && !BR.validLogo("data:image/svg+xml;base64,PHN2Zz4=") && !BR.validLogo("data:image/png;base64," + "A".repeat(500000)), "logo rules");
console.log(fails ? fails + " FAILED" : "ALL PASS");
