// The agency profile: what the agency offers, to whom and where.
// It is saved during onboarding and is the input for lead discovery and AI scoring later on.

export const PROVINCES = [
  "Groningen", "Friesland", "Drenthe", "Overijssel", "Flevoland", "Gelderland",
  "Utrecht", "Noord-Holland", "Zuid-Holland", "Zeeland", "Noord-Brabant", "Limburg",
] as const;
export type Province = (typeof PROVINCES)[number];

export const COMPANY_SIZES = [
  { id: "zzp", label: "Zzp'ers", hint: "1 persoon" },
  { id: "klein", label: "Kleine bedrijven", hint: "2 tot 9 mensen" },
  { id: "mkb", label: "Mkb", hint: "10 tot 49 mensen" },
  { id: "middel", label: "Middelgroot", hint: "50 tot 249 mensen" },
  { id: "groot", label: "Groot", hint: "250 of meer" },
] as const;
export const SIZE_IDS = ["zzp", "klein", "mkb", "middel", "groot"] as const;
export type CompanySize = (typeof SIZE_IDS)[number];

export type ProfileInput = {
  website: string;
  services: string[];
  target_audience: string;
  positioning: string;
  tone: string;
  default_formality: "je" | "u";
  ideal_clients: string;
  ideal_sectors: string[];
  ideal_sizes: CompanySize[];
  provinces: Province[];
  whole_country: boolean;
  analysis_id: string | null;
};
export type AgencyProfile = ProfileInput & { onboarded_at: string | null };

export const PROFILE_COLUMNS =
  "website, services, target_audience, positioning, tone, default_formality, ideal_clients, ideal_sectors, ideal_sizes, provinces, whole_country, analysis_id, onboarded_at";

export function emptyProfile(): AgencyProfile {
  return {
    website: "", services: [], target_audience: "", positioning: "", tone: "", default_formality: "je",
    ideal_clients: "", ideal_sectors: [], ideal_sizes: [], provinces: [], whole_country: false,
    analysis_id: null, onboarded_at: null,
  };
}

// Turns a database row into a profile with no empty values.
export function profileFromRow(row: Record<string, unknown> | null): AgencyProfile {
  const base = emptyProfile();
  if (!row) return base;
  const out = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(base)) if (row[key] !== null && row[key] !== undefined) out[key] = row[key];
  return out as AgencyProfile;
}

// The regions to search in: every province when the agency works nationwide.
export function searchProvinces(p: Pick<AgencyProfile, "provinces" | "whole_country">): Province[] {
  return p.whole_country ? [...PROVINCES] : (p.provinces as Province[]);
}

// A short, plain description of the agency for AI prompts (lead scoring and first messages).
// Only facts the agency itself confirmed in onboarding.
export function profileForPrompt(p: AgencyProfile, agencyName: string): string {
  const sizes = COMPANY_SIZES.filter((s) => p.ideal_sizes.includes(s.id)).map((s) => `${s.label} (${s.hint})`);
  const lines = [
    `Bureau: ${agencyName}${p.website ? ` (${p.website})` : ""}`,
    `Diensten: ${p.services.join(", ")}`,
    `Doelgroep: ${p.target_audience}`,
    p.positioning && `Positionering: ${p.positioning}`,
    p.tone && `Tone of voice: ${p.tone} (spreekt klanten aan met "${p.default_formality}")`,
    p.ideal_clients && `Ideale klant: ${p.ideal_clients}`,
    p.ideal_sectors.length > 0 && `Sectoren: ${p.ideal_sectors.join(", ")}`,
    sizes.length > 0 && `Bedrijfsgrootte: ${sizes.join(", ")}`,
    `Werkgebied: ${p.whole_country ? "heel Nederland" : p.provinces.join(", ")}`,
  ];
  return lines.filter(Boolean).join("\n");
}
