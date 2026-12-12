import { combineConfidence, joinNl, toEvidence, type Detector, type EvidenceItem } from "../types";

// Growth and expansion, from sources Seinlo can check itself:
// - the history Seinlo keeps of company facts, from any source: a bigger size band, a move to a new
//   address (only changes in the last 12 months). The source of each change is named.
// - the company's website over time: new location pages, many open vacancies, phrases such as
//   "nieuwe vestiging" or "nu ook in".
// News sites are not used yet: there is no reliable, permitted feed for local Dutch business news.

type Item = EvidenceItem & { confidence: number; source: string };

const SIZE_ORDER = ["zzp", "klein", "mkb", "middel", "groot"];
const SIZE_LABEL: Record<string, string> = { zzp: "zzp (1 persoon)", klein: "klein (2 tot 9 mensen)", mkb: "mkb (10 tot 49 mensen)", middel: "middelgroot (50 tot 249 mensen)", groot: "groot (250 of meer)" };
const SOURCE_LABEL: Record<string, string> = { osm: "OpenStreetMap", website: "website van het bedrijf", pdok: "PDOK", gleif: "GLEIF", tenderned: "TenderNed", seinlo: "Seinlo" };
const sourceLabel = (id: string | null | undefined) => (id ? SOURCE_LABEL[id] ?? id : "onbekende bron");
const str = (v: unknown) => (typeof v === "string" ? v.replace(/^"|"$/g, "") : v == null ? "" : String(v));

const YEAR = 365 * 864e5;

export const growth: Detector = {
  key: "growth",
  type: "grow",
  version: 1,
  needsWebsite: false,
  detect({ company, website: w, previousWebsite: prev, fieldChanges, now }) {
    const items: Item[] = [];
    const recent = fieldChanges.filter((c) => now.getTime() - new Date(c.changed_at).getTime() <= YEAR);
    const date = (iso: string) => new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric" }).format(new Date(iso));
    // Changes from the old KVK connection were deleted in Phase 10; any left are ignored.
    const usable = recent.filter((c) => c.source_id !== "kvk");

    for (const c of usable.filter((c) => c.field === "size_band")) {
      const from = SIZE_ORDER.indexOf(str(c.old_value)), to = SIZE_ORDER.indexOf(str(c.new_value));
      if (from >= 0 && to > from)
        items.push({ code: "size_up", label: `groeide van ${SIZE_LABEL[SIZE_ORDER[from]]} naar ${SIZE_LABEL[SIZE_ORDER[to]]} (${date(c.changed_at)}, ${sourceLabel(c.source_id)})`, value: to - from, confidence: 0.7, source: c.source_id ?? "seinlo" });
    }
    const moved = usable.find((c) => c.field === "postcode" && c.old_value);
    if (moved) items.push({ code: "relocated", label: `verhuisd naar een nieuw adres (${date(moved.changed_at)}, ${sourceLabel(moved.source_id)})`, confidence: 0.5, source: moved.source_id ?? "seinlo" });

    if (w?.reachable && w.home) {
      const url = w.finalUrl ?? `https://${w.domain}/`;
      if (prev?.home) {
        const before = new Set(prev.home.locationPaths);
        const added = w.home.locationPaths.filter((p) => !before.has(p));
        if (added.length) items.push({ code: "new_location_page", label: `nieuwe locatiepagina op de website (${added.slice(0, 2).join(", ")})`, confidence: 0.6, source: "website", url });
      }
      if (w.home.growthPhrases.length)
        items.push({ code: "growth_phrase", label: `op de website: "${w.home.growthPhrases[0]}"`, confidence: 0.5, source: "website", url });
      if (w.careers && w.careers.openings >= 3)
        items.push({ code: "hiring", label: `${w.careers.openings} vacatures op de eigen website`, value: w.careers.openings, confidence: 0.6, source: "website", url: w.careers.url });
    }

    if (!items.length) return "none";
    const onlyWebsite = items.every((i) => i.source === "website");
    const first = items.find((i) => i.url)?.url ?? (company.website_domain ? `https://${company.website_domain}/` : "https://seinlo.nl/verantwoord");
    return {
      type: "grow",
      detector: "growth",
      version: 1,
      fingerprint: items.map((i) => `${i.code}:${i.value ?? ""}`).sort().join("+").slice(0, 200),
      summary: `${company.name} ${joinNl(items.slice(0, 2).map((i) => i.label))}.`.slice(0, 500),
      sourceName: onlyWebsite ? "Website van het bedrijf" : "Bedrijfsgegevens in Seinlo",
      sourceUrl: first,
      evidence: items.map((i) => toEvidence(i)),
      confidence: combineConfidence(items.map((i) => i.confidence)),
      metadata: { items: items.map((i) => i.code), sources: [...new Set(items.map((i) => i.source))] },
      expiresAt: new Date(now.getTime() + 120 * 864e5).toISOString(),
    };
  },
};
