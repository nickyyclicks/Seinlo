// Seinlo's lead score, method v1. Pure and deterministic: the same facts always give the same score,
// and every point comes with a written reason, so the score can be checked.
//
// 100 points in four parts:
//   Signals   max 50  how strongly the company shows a need the agency can help with
//   Fit       max 30  sector (15), company size (10), location (5) against the agency's profile.
//                     Unknown sector or size counts as neutral (the same as no preference), never as a
//                     penalty: many companies are known from a map or a website, without those facts.
//   Evidence  max 15  how many independent findings and sources support it
//   Feedback  -5..+5  the agency's own thumbs up/down on earlier leads with the same signals
// Before scoring, companies that can never be a lead are excluded (score 0, reason stored).

import type { AgencyProfile } from "@/lib/agency-profile";
import { COMPANY_SIZES, PROVINCES } from "@/lib/agency-profile";
import { readSectors, readServices, sectorMatch, sectorName, type ServiceKind } from "./dictionaries";

export const METHOD_VERSION = "v1";

export type ScoreSignal = {
  id: string;
  type: "job" | "speed" | "seo" | "grow" | "tender";
  summary: string;
  confidence: number;
  detected_at: string;
  last_seen_at: string;
  source_name: string;
  evidence_count: number;
};

export type ScoreCompany = {
  id: string;
  name: string;
  sectors: string[]; // Seinlo sector ids (from any source)
  size_band: (typeof COMPANY_SIZES)[number]["id"] | null; // null = unknown
  province: string | null;
  municipality: string | null;
  website_domain: string | null;
  do_not_contact: boolean;
  is_active: boolean;
};

// Net feedback per signal type from this agency: thumbs up minus thumbs down on earlier leads.
export type FeedbackBySignal = Partial<Record<ScoreSignal["type"], { up: number; down: number }>>;

export type Part = { key: "signals" | "fit" | "evidence" | "feedback"; label: string; points: number; max: number; lines: string[] };

export type ScoreResult = {
  score: number;
  excluded: string | null;
  parts: Part[];
  signals: { id: string; type: ScoreSignal["type"]; value: number }[];
  explanation: string; // full, for "Waarom deze score?"
  reason: string; // short, for the lead list
};

const TYPE_LABEL: Record<ScoreSignal["type"], string> = { job: "Vacature", speed: "Websiteprobleem", seo: "Vindbaarheid", grow: "Groei", tender: "Aanbesteding" };

// How strongly each signal type points to a need for outside marketing help (0..1).
const WEIGHT: Record<ScoreSignal["type"], number> = { tender: 0.95, job: 0.9, speed: 0.8, grow: 0.75, seo: 0.7 };

// How well each signal fits each kind of agency work (0..1).
const RELEVANCE: Record<ScoreSignal["type"], Record<ServiceKind, number>> = {
  speed: { web: 1, seo: 0.6, branding: 0.3, marketing: 0.3, content: 0.2, social: 0.1, communicatie: 0.1 },
  seo: { seo: 1, web: 0.7, marketing: 0.6, content: 0.6, communicatie: 0.3, social: 0.2, branding: 0.1 },
  job: { marketing: 1, social: 1, content: 0.8, communicatie: 0.8, seo: 0.7, branding: 0.5, web: 0.4 },
  grow: { branding: 0.9, web: 0.8, marketing: 0.8, communicatie: 0.7, content: 0.6, social: 0.6, seo: 0.5 },
  tender: { communicatie: 0.9, marketing: 0.8, branding: 0.8, web: 0.7, content: 0.7, social: 0.5, seo: 0.4 },
};

// Freshness halves after this many days. Events (vacancy, growth) count from when they were first
// seen; states (website problems) from when they were last confirmed, because they stay true.
const HALF_LIFE: Record<ScoreSignal["type"], { days: number; from: "detected" | "seen" }> = {
  job: { days: 30, from: "detected" },
  grow: { days: 90, from: "detected" },
  tender: { days: 14, from: "detected" },
  speed: { days: 30, from: "seen" },
  seo: { days: 45, from: "seen" },
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
const round1 = (v: number) => Math.round(v * 10) / 10;
const nl = (v: number) => String(v).replace(".", ",");

export function sizeOf(employees: number): (typeof COMPANY_SIZES)[number]["id"] {
  if (employees <= 1) return "zzp";
  if (employees <= 9) return "klein";
  if (employees <= 49) return "mkb";
  if (employees <= 249) return "middel";
  return "groot";
}

const sameDomain = (a: string | null, b: string) => {
  if (!a || !b) return false;
  try { return new URL(/^https?:/.test(b) ? b : `https://${b}`).hostname.replace(/^www\./, "") === a.replace(/^www\./, ""); } catch { return false; }
};

export function scoreLead(input: {
  agency: AgencyProfile;
  company: ScoreCompany;
  signals: ScoreSignal[];
  feedback: FeedbackBySignal;
  now: Date;
}): ScoreResult {
  const { agency, company, signals, feedback, now } = input;
  const excluded = exclusion(agency, company, signals);
  if (excluded) return { score: 0, excluded, parts: [], signals: [], explanation: `Geen lead: ${excluded}.`, reason: excluded };

  // ---- Signals (max 50) ----
  const kinds = readServices(agency.services);
  const relevance = (t: ScoreSignal["type"]) => (kinds.length ? Math.max(...kinds.map((k) => RELEVANCE[t][k])) : 0.5);
  const valued = signals.map((s) => {
    const hl = HALF_LIFE[s.type];
    const ageDays = Math.max(0, (now.getTime() - new Date(hl.from === "detected" ? s.detected_at : s.last_seen_at).getTime()) / 864e5);
    const freshness = Math.pow(0.5, ageDays / hl.days);
    const value = WEIGHT[s.type] * relevance(s.type) * s.confidence * freshness;
    return { s, value, freshness, ageDays };
  }).sort((a, b) => b.value - a.value);
  const signalPoints = 50 * (1 - valued.reduce((acc, v) => acc * (1 - v.value), 1));
  const signalLines = valued.map(({ s, freshness, ageDays }) =>
    `${TYPE_LABEL[s.type]}: ${s.summary.replace(/\.$/, "")}. Zekerheid ${pct(s.confidence)}, past ${pct(relevance(s.type))} bij je diensten, actualiteit ${pct(freshness)} (${ageDays < 1 ? "vandaag" : Math.round(ageDays) === 1 ? "1 dag" : `${Math.round(ageDays)} dagen`} ${HALF_LIFE[s.type].from === "detected" ? "geleden gevonden" : "geleden bevestigd"}).`);
  if (!kinds.length) signalLines.push("Seinlo herkent je diensten nog niet, dus telt elk signaal half mee. Vul je diensten aan in je profiel.");

  // ---- Fit (max 30) ----
  const fitLines: string[] = [];
  let sector = 0;
  const reading = readSectors(agency.ideal_sectors);
  const codes = company.sectors;
  if (!agency.ideal_sectors.length || (!reading.recognised.length && !reading.unrecognised.length)) {
    sector = 8; fitLines.push("Sector: je hebt geen voorkeur opgegeven (8 van 15).");
  } else if (!codes.length) {
    sector = 8; fitLines.push("Sector: nog onbekend, telt neutraal mee (8 van 15).");
  } else {
    const m = sectorMatch(reading, codes);
    if (m) { sector = 15; fitLines.push(`Sector: ${m.sector}, past bij "${m.input}" (15 van 15).`); }
    else if (!reading.recognised.length) { sector = 8; fitLines.push(`Sector: Seinlo herkent "${reading.unrecognised.join('", "')}" nog niet, telt neutraal mee (8 van 15).`); }
    else { sector = 0; fitLines.push(`Sector: ${sectorName(codes[0])} valt buiten je sectoren (0 van 15).`); }
  }

  let size = 0;
  const sizeIds = COMPANY_SIZES.map((s) => s.id);
  if (!agency.ideal_sizes.length) { size = 6; fitLines.push("Grootte: je hebt geen voorkeur opgegeven (6 van 10)."); }
  else if (company.size_band === null) { size = 6; fitLines.push("Grootte: nog onbekend, telt neutraal mee (6 van 10)."); }
  else {
    const id = company.size_band;
    const label = COMPANY_SIZES.find((s) => s.id === id)!.label.toLowerCase();
    const dist = Math.min(...agency.ideal_sizes.map((w) => Math.abs(sizeIds.indexOf(w) - sizeIds.indexOf(id))));
    size = dist === 0 ? 10 : dist === 1 ? 5 : 0;
    fitLines.push(`Grootte: ${label}, ${dist === 0 ? "past bij je voorkeur" : dist === 1 ? "net naast je voorkeur" : "buiten je voorkeur"} (${size} van 10).`);
  }

  const place = company.municipality ?? company.province ?? "";
  const location = agency.whole_country ? 3 : 5;
  fitLines.push(agency.whole_country ? `Locatie: ${place || "Nederland"}, je werkt in heel Nederland (3 van 5).` : `Locatie: ${place}, in je werkgebied (5 van 5).`);
  const fitPoints = sector + size + location;

  // ---- Evidence (max 15) ----
  const types = new Set(signals.map((s) => s.type));
  const sources = new Set(signals.map((s) => s.source_name));
  const items = signals.reduce((n, s) => n + s.evidence_count, 0);
  const evidencePoints = Math.min(8, types.size * 4) + (sources.size >= 2 ? 4 : 0) + (items >= 3 ? 3 : 0);
  const evidenceLines = [`${types.size} ${types.size === 1 ? "soort signaal" : "soorten signalen"} uit ${sources.size} ${sources.size === 1 ? "bron" : "bronnen"} (${sources.size >= 2 ? "onafhankelijk bevestigd" : "één bron"}), ${items} ${items === 1 ? "bewijsstuk" : "bewijsstukken"}.`];

  // ---- Feedback (-5..+5) ----
  let fb = 0;
  const fbLines: string[] = [];
  for (const t of types) {
    const f = feedback[t];
    if (!f || f.up + f.down === 0) continue;
    const net = Math.max(-3, Math.min(3, f.up - f.down));
    const pts = (net / 3) * 2.5;
    fb += pts;
    if (net !== 0) fbLines.push(`${TYPE_LABEL[t]}: je gaf ${f.up}× duim omhoog en ${f.down}× duim omlaag bij eerdere leads (${pts > 0 ? "+" : ""}${nl(round1(pts))}).`);
  }
  fb = Math.max(-5, Math.min(5, fb));

  const parts: Part[] = [
    { key: "signals", label: "Signalen", points: round1(signalPoints), max: 50, lines: signalLines },
    { key: "fit", label: "Past bij je", points: fitPoints, max: 30, lines: fitLines },
    { key: "evidence", label: "Bewijs", points: evidencePoints, max: 15, lines: evidenceLines },
  ];
  if (fbLines.length) parts.push({ key: "feedback", label: "Jouw feedback", points: round1(fb), max: 5, lines: fbLines });

  const score = Math.max(0, Math.min(100, Math.round(signalPoints + fitPoints + evidencePoints + fb)));
  const explanation = [
    `Score ${score} van 100 (methode ${METHOD_VERSION}).`,
    ...parts.map((p) => `${p.label} (${p.key === "feedback" ? (p.points > 0 ? "+" : "") + nl(p.points) : `${nl(p.points)} van ${p.max}`}): ${p.lines.join(" ")}`),
  ].join("\n").slice(0, 2000);

  const fitBits = [sector === 15 ? fitLines[0].match(/"([^"]+)"/)?.[1] : null, size === 10 && company.size_band ? COMPANY_SIZES.find((s) => s.id === company.size_band)!.label.toLowerCase() : null, place || null].filter(Boolean);
  const reason = `${valued.slice(0, 2).map((v) => v.s.summary.replace(/\.$/, "")).join(". ")}.${fitBits.length ? ` Past bij je: ${fitBits.join(", ")}.` : ""}`.slice(0, 1000);

  return { score, excluded: null, parts, signals: valued.map((v) => ({ id: v.s.id, type: v.s.type, value: Math.round(v.value * 100) / 100 })), explanation, reason };
}

function exclusion(agency: AgencyProfile, company: ScoreCompany, signals: ScoreSignal[]): string | null {
  if (!company.is_active) return "het bedrijf is niet meer actief";
  if (company.do_not_contact) return "het bedrijf wil niet benaderd worden";
  if (!signals.length) return "geen actuele signalen";
  if (agency.website && company.website_domain && sameDomain(company.website_domain, agency.website)) return "dit is je eigen bedrijf";
  if (!agency.whole_country) {
    if (!company.province) return "de provincie van het bedrijf is onbekend";
    if (!(agency.provinces as string[]).includes(company.province)) return `ligt buiten je werkgebied (${company.province})`;
  }
  if (company.province && !(PROVINCES as readonly string[]).includes(company.province)) return "onbekende provincie";
  return null;
}

