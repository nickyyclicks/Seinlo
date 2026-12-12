// Lead types, pipeline steps, filtering and the company timeline. Pure: used by server pages,
// client components and tests alike.

import type { SignalType } from "@/components/SignalBadge";

export const STATUSES = ["new", "contacted", "meeting", "won", "lost"] as const;
export type LeadStatus = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<LeadStatus, string> = { new: "Nieuw", contacted: "Benaderd", meeting: "Gesprek", won: "Gewonnen", lost: "Verloren" };
// Dot colour per step, same as the pipeline tiles on Vandaag.
export const STATUS_DOTS: Record<LeadStatus, string> = { new: "sn-dot", contacted: "sn-dot sn-dot--sun", meeting: "sn-dot sn-dot--rose", won: "sn-dot sn-dot--mint", lost: "sn-dot sn-dot--muted" };

export type LeadListItem = {
  id: string;
  companyId: string;
  score: number;
  reason: string;
  status: LeadStatus;
  name: string;
  place: string;
  signals: SignalType[];
  shortlistedOn: string;
  statusChangedAt: string;
  assignedTo: string | null;
  dealValueCents: number | null;
};

export const SORTS = { score: "Hoogste score", recent: "Nieuwste eerst", updated: "Laatst bijgewerkt", name: "Naam" } as const;
export type LeadSort = keyof typeof SORTS;

export type LeadFilters = { q: string; status: LeadStatus | "open" | "all"; signal: SignalType | "all"; mine: boolean; sort: LeadSort };

export function parseFilters(p: Record<string, string | string[] | undefined>): LeadFilters {
  const one = (k: string) => (Array.isArray(p[k]) ? p[k]![0] : p[k]) ?? "";
  const status = one("status");
  const signal = one("signaal");
  const sort = one("sort");
  return {
    q: one("q").trim().slice(0, 80),
    status: (STATUSES as readonly string[]).includes(status) || status === "all" ? (status as LeadFilters["status"]) : "open",
    signal: ["job", "speed", "seo", "grow", "tender"].includes(signal) ? (signal as SignalType) : "all",
    mine: one("van") === "mij",
    sort: sort in SORTS ? (sort as LeadSort) : "score",
  };
}

// The query string for a set of filters, leaving out defaults so links stay short.
export function filterHref(base: string, f: LeadFilters, change: Partial<LeadFilters> = {}) {
  const n = { ...f, ...change };
  const p = new URLSearchParams();
  if (n.q) p.set("q", n.q);
  if (n.status !== "open") p.set("status", n.status);
  if (n.signal !== "all") p.set("signaal", n.signal);
  if (n.mine) p.set("van", "mij");
  if (n.sort !== "score") p.set("sort", n.sort);
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

export function applyFilters(items: LeadListItem[], f: LeadFilters, userId: string | null): LeadListItem[] {
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  const out = items.filter((l) => {
    if (f.status === "open" ? l.status === "won" || l.status === "lost" : f.status !== "all" && l.status !== f.status) return false;
    if (f.signal !== "all" && !l.signals.includes(f.signal)) return false;
    if (f.mine && (!userId || l.assignedTo !== userId)) return false;
    if (words.length) {
      const hay = fold(`${l.name} ${l.place} ${l.reason}`);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const by: Record<LeadSort, (a: LeadListItem, b: LeadListItem) => number> = {
    score: (a, b) => b.score - a.score || b.shortlistedOn.localeCompare(a.shortlistedOn),
    recent: (a, b) => b.shortlistedOn.localeCompare(a.shortlistedOn) || b.score - a.score,
    updated: (a, b) => b.statusChangedAt.localeCompare(a.statusChangedAt),
    name: (a, b) => a.name.localeCompare(b.name, "nl"),
  };
  return out.sort(by[f.sort]);
}

// ---------- Company timeline ----------

export type EvidenceLink = { label: string; value?: string; url?: string };

export type DetailSignal = {
  id: string;
  type: SignalType;
  summary: string;
  confidence: number;
  sourceName: string;
  sourceUrl: string;
  detectedAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  evidence: EvidenceLink[];
};

export type FieldChange = { field: string; oldValue: unknown; newValue: unknown; changedAt: string; source: string };
export type LeadEvent = { kind: "status" | "assigned" | "deal"; from: string | null; to: string | null; at: string; who: string | null };

export type TimelineItem = { at: string; text: string; kind: "signal" | "resolved" | "change" | "crm" | "start"; url?: string };

const FIELD_LABELS: Record<string, string> = {
  name: "Naam", employees: "Aantal medewerkers", city: "Plaats", municipality: "Gemeente", street: "Straat", house_number: "Huisnummer",
  postcode: "Postcode", province: "Provincie", website_domain: "Website", websites: "Websites", legal_form: "Rechtsvorm", is_active: "Actief",
  size_band: "Grootte", sector_group: "Sectorgroep",
};

// Small changes that say nothing to a person (a map point moved a few metres) stay out of the timeline.
const HIDDEN_FIELDS = new Set(["latitude", "longitude", "name_normalized"]);

// The name of a data source as people know it.
export const SOURCE_LABELS: Record<string, string> = {
  osm: "OpenStreetMap (oude koppeling)", pdok: "PDOK", website: "Website van het bedrijf", seinlo: "Seinlo", gleif: "GLEIF", tenderned: "TenderNed", kvk: "KVK (oude koppeling)",
};
export const sourceLabel = (id: string) => SOURCE_LABELS[id] ?? id;

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "leeg" : Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "ja" : "nee") : String(v));

export function euroText(cents: number) {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);
}

export function buildTimeline(input: { leadCreatedAt: string; signals: DetailSignal[]; changes: FieldChange[]; events: LeadEvent[]; people: Record<string, string> }): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const s of input.signals) {
    items.push({ at: s.detectedAt, kind: "signal", text: s.summary, url: s.sourceUrl });
    if (s.resolvedAt) items.push({ at: s.resolvedAt, kind: "resolved", text: `Niet meer gezien: ${s.summary.replace(/\.$/, "")}.` });
  }
  for (const c of input.changes) {
    if (HIDDEN_FIELDS.has(c.field)) continue;
    const label = FIELD_LABELS[c.field] ?? c.field;
    items.push({ at: c.changedAt, kind: "change", text: `${label}: ${show(c.oldValue)} werd ${show(c.newValue)} (bron: ${sourceLabel(c.source)}).` });
  }
  const who = (id: string | null) => (id ? input.people[id] ?? "een collega" : null);
  for (const e of input.events) {
    const by = who(e.who);
    const suffix = by ? ` (${by})` : "";
    if (e.kind === "status") items.push({ at: e.at, kind: "crm", text: `Van ${STATUS_LABELS[e.from as LeadStatus] ?? e.from} naar ${STATUS_LABELS[e.to as LeadStatus] ?? e.to}${suffix}.` });
    if (e.kind === "assigned") items.push({ at: e.at, kind: "crm", text: e.to ? `Opgepakt door ${who(e.to)}${by && by !== who(e.to) ? `, toegewezen door ${by}` : ""}.` : `Niet meer toegewezen${suffix}.` });
    if (e.kind === "deal") items.push({ at: e.at, kind: "crm", text: e.to ? `Opdrachtwaarde ${euroText(Number(e.to))}${suffix}.` : `Opdrachtwaarde verwijderd${suffix}.` });
  }
  items.push({ at: input.leadCreatedAt, kind: "start", text: "Seinlo zette dit bedrijf op je lijst." });
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

// "11 december 2026" or "vandaag" / "gisteren".
export function dayText(iso: string, now = new Date(), short = false) {
  const tz = "Europe/Amsterdam";
  const d = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(x);
  const day = d(new Date(iso));
  if (day === d(now)) return "Vandaag";
  if (day === d(new Date(now.getTime() - 864e5))) return "Gisteren";
  if (short) {
    const sameYear = day.slice(0, 4) === d(now).slice(0, 4);
    return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: tz }).format(new Date(iso));
  }
  return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: tz }).format(new Date(iso));
}

// ---------- Phase 9: reasons ----------
export const LOST_REASONS = {
  no_reply: "Geen reactie",
  no_budget: "Geen budget",
  chose_other: "Koos een ander bureau",
  not_now: "Nu niet, misschien later",
  not_a_fit: "Past niet bij ons",
  other: "Iets anders",
} as const;
export type LostReason = keyof typeof LOST_REASONS;

export const FEEDBACK_REASONS = {
  wrong_sector: "Verkeerde branche",
  too_small: "Te klein",
  too_big: "Te groot",
  too_far: "Te ver weg",
  has_agency: "Heeft al een bureau",
  signal_wrong: "Signaal klopt niet",
  other: "Iets anders",
} as const;
export type FeedbackReason = keyof typeof FEEDBACK_REASONS;
