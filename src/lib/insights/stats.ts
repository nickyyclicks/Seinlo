// Win intelligence: turns recorded outcomes into results an agency can trust.
// Rules that keep it honest:
// - Counts are always shown as counts ("4 van 11 gewonnen").
// - A percentage is only shown when enough leads are behind it (MIN_OWN for an agency's own groups;
//   shared groups are already filtered by the database to 5+ agencies and 40+ leads).
// - A group is only called better or worse than average when the difference is clear: the 95% range
//   (Wilson interval) of the group lies entirely above or below the overall rate. Otherwise nothing
//   is claimed.
// Pure code, so it can be tested on its own.

export const MIN_OWN = 10;

export type Outcome = {
  outcome: "won" | "lost";
  decided_at: string;
  deal_value_cents: number | null;
  lost_reason: string | null;
  signal_types: string[];
  sector: string | null;
  size_band: string | null;
  score_band: string | null;
  had_audit: boolean;
  audit_viewed: boolean;
  days_to_decision: number | null;
};

export type MarketRow = { dimension: string; value: string; total: number; positive: number; agencies: number };

export type Dimension = "signal" | "sector" | "size" | "score" | "audit";

export const DIMENSION_LABELS: Record<Dimension, string> = {
  signal: "Signaal",
  sector: "Branche",
  size: "Aantal medewerkers",
  score: "Score van Seinlo",
  audit: "Websitecheck",
};

export const VALUE_LABELS: Record<Dimension, Record<string, string>> = {
  signal: { new: "Nieuw bedrijf", job: "Vacature", speed: "Websiteprobleem", grow: "Groei", tender: "Aanbesteding" },
  sector: {
    A: "Landbouw", B: "Delfstoffen", C: "Industrie", D: "Energie", F: "Bouw", G: "Handel en winkels", H: "Vervoer en opslag",
    I: "Horeca", J: "ICT en media", K: "Financiële diensten", L: "Vastgoed", M: "Advies en specialistische diensten",
    N: "Verhuur en zakelijke diensten", O: "Overheid", P: "Onderwijs", Q: "Zorg en welzijn", R: "Cultuur, sport en recreatie",
    S: "Overige diensten (zoals kappers)", X: "Overig",
  },
  size: { "1": "1 persoon", "2-9": "2 tot 10", "10-49": "10 tot 50", "50-249": "50 tot 250", "250+": "250 of meer" },
  score: { "85-100": "85 tot 100", "70-84": "70 tot 85", "50-69": "50 tot 70", "0-49": "Onder de 50" },
  audit: { viewed: "Websitecheck bekeken door de klant", made: "Websitecheck gemaakt, niet bekeken", none: "Geen websitecheck" },
};

const ORDER: Record<Dimension, string[]> = {
  signal: ["job", "speed", "grow", "tender", "new"],
  sector: Object.keys(VALUE_LABELS.sector),
  size: ["1", "2-9", "10-49", "50-249", "250+"],
  score: ["85-100", "70-84", "50-69", "0-49"],
  audit: ["viewed", "made", "none"],
};

// 95% Wilson score interval for k successes out of n.
export function wilson(k: number, n: number): [number, number] {
  if (n <= 0) return [0, 1];
  const z = 1.96, p = k / n, z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

export type Compare = "higher" | "lower" | null;

export function compare(k: number, n: number, baseline: number | null): Compare {
  if (baseline == null || n <= 0) return null;
  const [lo, hi] = wilson(k, n);
  return lo > baseline ? "higher" : hi < baseline ? "lower" : null;
}

export type GroupRow = {
  value: string;
  label: string;
  total: number;
  positive: number;
  rate: number | null; // only when enough data
  range: [number, number] | null;
  compare: Compare;
};

function row(dim: Dimension, value: string, positive: number, total: number, enough: boolean, baseline: number | null): GroupRow {
  return {
    value, label: VALUE_LABELS[dim][value] ?? value, total, positive,
    rate: enough ? positive / total : null,
    range: enough ? wilson(positive, total) : null,
    compare: enough ? compare(positive, total, baseline) : null,
  };
}

const sortRows = (dim: Dimension, rows: GroupRow[]) =>
  rows.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.total - a.total || ORDER[dim].indexOf(a.value) - ORDER[dim].indexOf(b.value));

function valuesOf(o: Outcome, dim: Dimension): string[] {
  switch (dim) {
    case "signal": return o.signal_types;
    case "sector": return o.sector ? [o.sector] : [];
    case "size": return o.size_band ? [o.size_band] : [];
    case "score": return o.score_band ? [o.score_band] : [];
    case "audit": return [o.audit_viewed ? "viewed" : o.had_audit ? "made" : "none"];
  }
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export type OwnResults = {
  won: number;
  lost: number;
  winRate: number | null; // only with 5 or more decided leads
  revenueCents: number;
  revenueThisYearCents: number;
  wonWithValue: number;
  averageDealCents: number | null;
  medianDays: number | null;
  lostReasons: { reason: string; count: number }[];
  groups: Record<Dimension, GroupRow[]>;
};

export function ownResults(outcomes: Outcome[], now = new Date()): OwnResults {
  const won = outcomes.filter((o) => o.outcome === "won");
  const lost = outcomes.length - won.length;
  const valued = won.filter((o) => o.deal_value_cents != null && o.deal_value_cents > 0);
  const revenue = valued.reduce((s, o) => s + Number(o.deal_value_cents), 0);
  const year = now.getFullYear();
  const thisYear = valued.filter((o) => new Date(o.decided_at).getFullYear() === year).reduce((s, o) => s + Number(o.deal_value_cents), 0);
  const baseline = outcomes.length ? won.length / outcomes.length : null;

  const reasons = new Map<string, number>();
  for (const o of outcomes) if (o.outcome === "lost") reasons.set(o.lost_reason ?? "unknown", (reasons.get(o.lost_reason ?? "unknown") ?? 0) + 1);

  const groups = {} as Record<Dimension, GroupRow[]>;
  for (const dim of Object.keys(DIMENSION_LABELS) as Dimension[]) {
    const counts = new Map<string, { k: number; n: number }>();
    for (const o of outcomes) for (const v of valuesOf(o, dim)) {
      const c = counts.get(v) ?? { k: 0, n: 0 };
      c.n++; if (o.outcome === "won") c.k++;
      counts.set(v, c);
    }
    groups[dim] = sortRows(dim, [...counts].map(([v, c]) => row(dim, v, c.k, c.n, c.n >= MIN_OWN, baseline)));
  }

  return {
    won: won.length,
    lost,
    winRate: outcomes.length >= 5 ? won.length / outcomes.length : null,
    revenueCents: revenue,
    revenueThisYearCents: thisYear,
    wonWithValue: valued.length,
    averageDealCents: valued.length ? Math.round(revenue / valued.length) : null,
    medianDays: median(won.map((o) => o.days_to_decision).filter((d): d is number => d != null)),
    lostReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    groups,
  };
}

export type MarketResults = {
  overall: { total: number; positive: number; agencies: number; rate: number } | null;
  feedback: { total: number; positive: number; rate: number } | null;
  groups: Partial<Record<Dimension, GroupRow[]>>;
  feedbackBySignal: GroupRow[];
};

// Shared rows arrive already filtered by the database (5+ agencies, 40+ leads per group).
export function marketResults(rows: MarketRow[]): MarketResults {
  const all = rows.find((r) => r.dimension === "all");
  const fb = rows.find((r) => r.dimension === "feedback_all");
  const baseline = all ? all.positive / all.total : null;
  const fbBase = fb ? fb.positive / fb.total : null;
  const groups: Partial<Record<Dimension, GroupRow[]>> = {};
  for (const dim of Object.keys(DIMENSION_LABELS) as Dimension[]) {
    const list = rows.filter((r) => r.dimension === dim && r.total > 0).map((r) => row(dim, r.value, r.positive, r.total, true, baseline));
    if (list.length) groups[dim] = sortRows(dim, list);
  }
  return {
    overall: all ? { total: all.total, positive: all.positive, agencies: all.agencies, rate: all.positive / all.total } : null,
    feedback: fb ? { total: fb.total, positive: fb.positive, rate: fb.positive / fb.total } : null,
    groups,
    feedbackBySignal: sortRows("signal", rows.filter((r) => r.dimension === "feedback_signal").map((r) => row("signal", r.value, r.positive, r.total, true, fbBase))),
  };
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
