// The fact sheet Seinlo hands to the AI when it writes outreach for one lead.
// Every fact gets a short id (C = company, S = signal, E = evidence). The AI must cite the ids it
// used, and the checks in check.ts compare the text it wrote against these facts only.
// Pure code: no server or database imports, so it can be tested on its own.

import type { DetailSignal } from "@/lib/leads-shared";
import { sectorName } from "@/lib/scoring/dictionaries";

export type Fact = { id: string; text: string; url?: string };

export type FactInput = {
  company: { name: string; place: string; province: string | null; sectors: string[]; website: string | null };
  signals: DetailSignal[];
};

const TYPE_NAMES: Record<string, string> = {
  speed: "Websiteprobleem",
  seo: "Vindbaarheid",
  job: "Marketingvacature",
  grow: "Groei",
  tender: "Aanbesteding",
};

const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const longDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

const clean = (s: string, max = 300) => s.replace(/\s+/g, " ").trim().slice(0, max);

export function buildFacts(input: FactInput): Fact[] {
  const { company } = input;
  const facts: Fact[] = [];
  const add = (id: string, text: string, url?: string) => facts.push(url ? { id, text: clean(text), url } : { id, text: clean(text) });

  add("C1", `Bedrijfsnaam: ${company.name}`);
  const place = [...new Set([company.place, company.province].filter(Boolean))].join(", ");
  if (place) add("C2", `Vestigingsplaats: ${place}`);
  // The kind of business, from public map data or the company's website. Never a guess.
  if (company.sectors.length) add("C3", `Soort bedrijf: ${company.sectors.slice(0, 3).map(sectorName).join(", ")}`);
  if (company.website) add("C4", `Website: ${company.website}`);

  // Strongest and most recent signals first, at most four, so the message stays focused.
  const open = input.signals
    .filter((s) => !s.resolvedAt)
    .sort((a, b) => b.confidence - a.confidence || b.lastSeenAt.localeCompare(a.lastSeenAt))
    .slice(0, 4);

  open.forEach((s, i) => {
    const sid = `S${i + 1}`;
    add(sid, `Signaal "${TYPE_NAMES[s.type] ?? s.type}", voor het laatst gezien op ${longDate(s.lastSeenAt)}: ${s.summary}`, s.sourceUrl || undefined);
    s.evidence.slice(0, 6).forEach((e, j) => {
      add(`E${i + 1}.${j + 1}`, e.value ? `${e.label}: ${e.value}` : e.label, e.url);
    });
  });
  return facts;
}

export function signalFactIds(facts: Fact[]) {
  return facts.filter((f) => f.id.startsWith("S") || f.id.startsWith("E")).map((f) => f.id);
}

// The fact sheet as the AI sees it.
export function factSheet(facts: Fact[]) {
  return facts.map((f) => `[${f.id}] ${f.text}${f.url ? ` (bron: ${f.url})` : ""}`).join("\n");
}
