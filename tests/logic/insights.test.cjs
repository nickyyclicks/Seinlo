const S = require("../.build/lib/insights/stats.js");
let fails = 0; const t = (ok, m) => { console.log(ok ? "PASS" : "FAIL", m); if (!ok) fails++; };
const o = (outcome, x = {}) => ({ outcome, decided_at: "2026-11-01T10:00:00Z", deal_value_cents: null, lost_reason: null, signal_types: ["job"], sector: "I", size_band: "2-9", score_band: "70-84", had_audit: false, audit_viewed: false, days_to_decision: 10, ...x });

let r = S.ownResults([]);
t(r.won === 0 && r.revenueCents === 0 && r.winRate === null && r.medianDays === null, "nothing recorded: zeros, no percentages");
r = S.ownResults([o("won", { deal_value_cents: 250000 }), o("won"), o("lost", { lost_reason: "no_budget" })], new Date("2026-12-12"));
t(r.revenueCents === 250000 && r.wonWithValue === 1 && r.averageDealCents === 250000, "revenue only counts won leads with an amount");
t(r.winRate === null, "no win percentage below 5 decided leads");
t(r.groups.signal[0].rate === null && r.groups.signal[0].positive === 2 && r.groups.signal[0].total === 3, "small group shows counts but no percentage");
t(r.lostReasons[0].reason === "no_budget", "lost reasons counted");
r = S.ownResults([o("won", { deal_value_cents: 100000, decided_at: "2025-06-01T00:00:00Z" }), o("won", { deal_value_cents: 50000 })], new Date("2026-12-12"));
t(r.revenueThisYearCents === 50000 && r.revenueCents === 150000, "this year's revenue split out");

// Significance: 12 of 15 won with viewed website check vs 3 of 25 without.
const many = [];
for (let i = 0; i < 15; i++) many.push(o(i < 12 ? "won" : "lost", { audit_viewed: true, had_audit: true }));
for (let i = 0; i < 25; i++) many.push(o(i < 3 ? "won" : "lost"));
r = S.ownResults(many);
const viewed = r.groups.audit.find((g) => g.value === "viewed"), none = r.groups.audit.find((g) => g.value === "none");
t(viewed.compare === "higher" && none.compare === "lower", "a clear difference is marked");
t(r.groups.audit[0].value === "viewed", "best converting group listed first");
// A small difference is not claimed.
const close = [];
for (let i = 0; i < 12; i++) close.push(o(i < 5 ? "won" : "lost", { signal_types: ["job"] }));
for (let i = 0; i < 12; i++) close.push(o(i < 4 ? "won" : "lost", { signal_types: ["speed"] }));
r = S.ownResults(close);
t(r.groups.signal.every((g) => g.compare === null), "a small difference (42% vs 33%) is not called better");

const [lo, hi] = S.wilson(10, 40);
t(lo > 0.13 && lo < 0.15 && hi > 0.39 && hi < 0.41, `Wilson range for 10 of 40 is about 14% to 40% (${lo.toFixed(3)}-${hi.toFixed(3)})`);

let m = S.marketResults([]);
t(m.overall === null && Object.keys(m.groups).length === 0 && m.feedbackBySignal.length === 0, "no shared data: nothing shown");
m = S.marketResults([
  { dimension: "all", value: "all", total: 400, positive: 80, agencies: 12 },
  { dimension: "signal", value: "job", total: 150, positive: 50, agencies: 9 },
  { dimension: "signal", value: "speed", total: 120, positive: 25, agencies: 8 },
  { dimension: "feedback_all", value: "all", total: 300, positive: 200, agencies: 10 },
  { dimension: "feedback_signal", value: "job", total: 100, positive: 80, agencies: 7 },
]);
t(m.overall.rate === 0.2 && m.overall.agencies === 12, "overall shared rate");
t(m.groups.signal[0].value === "job" && m.groups.signal[0].compare === "higher", "job converts clearly better than the 20% average (33% of 150)");
t(m.groups.signal[1].compare === null, "speed (21% of 120) is not called different");
t(m.feedbackBySignal[0].label === "Vacature" && m.feedbackBySignal[0].compare === "higher", "feedback per signal compared with all votes");
t(S.pct(0.333) === "33%", "percent formatting");
console.log(fails ? fails + " FAILED" : "ALL PASS");
