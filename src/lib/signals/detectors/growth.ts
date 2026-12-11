import { combineConfidence, joinNl, toEvidence, type Detector, type EvidenceItem } from "../types";

// Growth and expansion, from sources Seinlo can check itself:
// - KVK history Seinlo keeps: more employees, a new address (only changes in the last 12 months)
// - the company's website over time: new location pages, many open vacancies, phrases such as
//   "nieuwe vestiging" or "nu ook in".
// News sites are not used yet: there is no reliable, permitted feed for local Dutch business news.

type Item = EvidenceItem & { confidence: number; source: "kvk" | "website" };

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
    const kvkUrl = company.kvk_number ? `https://www.kvk.nl/zoeken/?source=all&q=${company.kvk_number}` : null;

    for (const c of recent.filter((c) => c.field === "employees")) {
      const from = Number(c.old_value), to = Number(c.new_value);
      if (Number.isFinite(from) && Number.isFinite(to) && to - from >= Math.max(2, from * 0.2))
        items.push({ code: "employees_up", label: `groeide van ${from} naar ${to} medewerkers (${date(c.changed_at)})`, value: to - from, confidence: 0.8, source: "kvk", url: kvkUrl ?? undefined });
    }
    const moved = recent.find((c) => c.field === "postcode" && c.old_value);
    if (moved) items.push({ code: "relocated", label: `verhuisd naar een nieuw adres (${date(moved.changed_at)})`, confidence: 0.6, source: "kvk", url: kvkUrl ?? undefined });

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
    const fromKvk = items.some((i) => i.source === "kvk");
    const first = items.find((i) => i.url)?.url ?? kvkUrl ?? `https://${company.website_domain}/`;
    return {
      type: "grow",
      detector: "growth",
      version: 1,
      fingerprint: items.map((i) => `${i.code}:${i.value ?? ""}`).sort().join("+").slice(0, 200),
      summary: `${company.name} ${joinNl(items.slice(0, 2).map((i) => i.label))}.`.slice(0, 500),
      sourceName: fromKvk ? "KVK Handelsregister" : "Website van het bedrijf",
      sourceUrl: first,
      evidence: items.map((i) => toEvidence({ ...i, label: `${i.label}${i.source === "kvk" ? " (KVK)" : ""}` })),
      confidence: combineConfidence(items.map((i) => i.confidence)),
      metadata: { items: items.map((i) => i.code), sources: [...new Set(items.map((i) => i.source))] },
      expiresAt: new Date(now.getTime() + 120 * 864e5).toISOString(),
    };
  },
};
