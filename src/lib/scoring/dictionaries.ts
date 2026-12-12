// Translates what an agency typed in onboarding (sectors, services) and what a company says about
// itself on its website into things Seinlo can compare. Pure and deterministic: the same words always give the same result.

// ---------- Seinlo sectors ----------
// Seinlo's own sector list, independent of any source. A company gets its sectors from the words its own
// website uses about itself; an agency's sectors come from the words it typed. They match when they share a
// sector id. group is the broad sector (A..X) used in statistics.

export type Sector = { id: string; name: string; words: string[]; group: string };

export const SECTORS: Sector[] = [
  { id: "horeca", name: "horeca", words: ["horeca"], group: "I" },
  { id: "restaurants", name: "restaurants", words: ["restaurant", "eetcafe", "eetcafé", "lunchroom", "snackbar", "pizzeria"], group: "I" },
  { id: "hotels_recreatie", name: "hotels en recreatie", words: ["hotel", "b&b", "bed and breakfast", "vakantiepark", "camping", "recreatie"], group: "I" },
  { id: "cafes", name: "cafés", words: ["café", "cafe", "bar", "kroeg"], group: "I" },
  { id: "catering", name: "catering", words: ["catering", "cateraar"], group: "I" },
  { id: "zorg", name: "zorg", words: ["zorg", "gezondheid", "healthcare", "welzijn"], group: "Q" },
  { id: "paramedisch", name: "paramedische praktijken", words: ["fysio", "paramedisch", "praktijk", "therapeut", "therapie", "osteopa", "logopedie", "diëtist", "dietist"], group: "Q" },
  { id: "tandartsen", name: "tandartsen", words: ["tandarts", "mondzorg", "orthodont", "mondhygiën"], group: "Q" },
  { id: "huisartsen_medisch", name: "huisartsen en medisch", words: ["huisarts", "medisch", "kliniek"], group: "Q" },
  { id: "kinderopvang", name: "kinderopvang", words: ["kinderopvang", "opvang", "bso"], group: "Q" },
  { id: "kappers_beauty", name: "kappers en beauty", words: ["kapper", "kapsalon", "beauty", "schoonheid", "nagel", "salon", "barber"], group: "S" },
  { id: "sport_fitness", name: "sport en fitness", words: ["fitness", "sportschool", "sport", "yoga", "pilates", "personal trainer"], group: "R" },
  { id: "bouw", name: "bouw", words: ["bouw", "aannemer", "aannemerij"], group: "F" },
  { id: "installatietechniek", name: "installatietechniek", words: ["installatie", "installateur", "loodgieter", "elektricien", "klimaattechniek", "zonnepanelen"], group: "F" },
  { id: "schilders", name: "schilders", words: ["schilder"], group: "F" },
  { id: "detailhandel", name: "detailhandel", words: ["retail", "winkel", "detailhandel", "webshop", "e-commerce", "ecommerce"], group: "G" },
  { id: "groothandel", name: "groothandel", words: ["groothandel"], group: "G" },
  { id: "autobedrijven", name: "autobedrijven", words: ["auto", "garage", "autobedrijf", "mobiliteit"], group: "G" },
  { id: "bakkerijen", name: "bakkerijen", words: ["bakker", "bakkerij", "patisserie"], group: "G" },
  { id: "food", name: "food", words: ["food", "voeding", "levensmiddel"], group: "G" },
  { id: "industrie", name: "industrie", words: ["industrie", "productie", "maakindustrie", "fabriek", "fabrikant", "metaal"], group: "C" },
  { id: "ict_software", name: "ict en software", words: ["ict", "software", "it-bedrijf", "it bedrijf", "tech", "saas", "hosting"], group: "J" },
  { id: "advocaten_notarissen", name: "advocaten en notarissen", words: ["advoca", "juridisch", "notaris", "jurist"], group: "M" },
  { id: "accountants", name: "accountants en administratie", words: ["accountant", "boekhoud", "administratie", "belastingadvies"], group: "M" },
  { id: "financieel", name: "financiële diensten", words: ["financ", "verzeker", "hypothe", "bank"], group: "K" },
  { id: "vastgoed", name: "vastgoed en makelaars", words: ["makelaar", "vastgoed", "woning"], group: "L" },
  { id: "advies_coaching", name: "advies en coaching", words: ["advies", "consultancy", "consultant", "coach", "interim"], group: "M" },
  { id: "architecten_ingenieurs", name: "architecten en ingenieurs", words: ["architect", "ingenieur"], group: "M" },
  { id: "onderwijs", name: "onderwijs en training", words: ["onderwijs", "opleiding", "training", "school", "cursus", "rijschool"], group: "P" },
  { id: "transport", name: "transport en logistiek", words: ["transport", "logistiek", "koerier", "vervoer", "taxi"], group: "H" },
  { id: "agrarisch", name: "agrarisch", words: ["agrarisch", "landbouw", "boer", "tuinbouw", "agri", "veeteelt"], group: "A" },
  { id: "cultuur", name: "cultuur en evenementen", words: ["evenement", "event", "cultuur", "museum", "theater", "muziek", "festival"], group: "R" },
  { id: "schoonmaak", name: "schoonmaak", words: ["schoonmaak", "glazenwasser"], group: "N" },
  { id: "verenigingen", name: "verenigingen en goede doelen", words: ["goede doel", "non-profit", "nonprofit", "stichting", "vereniging", "charitatief"], group: "S" },
  { id: "overheid", name: "overheid", words: ["gemeente", "overheid", "provincie"], group: "O" },
  { id: "dierenartsen", name: "dierenartsen", words: ["dierenarts", "dieren"], group: "M" },
  { id: "uitvaart", name: "uitvaart", words: ["uitvaart"], group: "S" },
  { id: "fotografie", name: "fotografie", words: ["fotograa", "fotografie"], group: "M" },
  { id: "hoveniers", name: "hoveniers", words: ["hovenier", "tuin"], group: "N" },
];

const SECTOR_BY_ID = new Map(SECTORS.map((s) => [s.id, s]));
export const sectorName = (id: string) => SECTOR_BY_ID.get(id)?.name ?? id;

// The broad sector group (A..X) for a list of sectors: the group of the first one in SECTORS order.
export function sectorGroup(ids: string[]): string | null {
  const s = SECTORS.find((x) => ids.includes(x.id));
  return s ? s.group : null;
}

// Words that mean "any kind of business": they neither help nor hurt the sector part of the score.
const ANY = ["mkb", "ondernemer", "bedrijven", "lokale", "b2b", "zakelijk", "dienstverlen", "zzp", "startup", "start-up", "familiebedrijf"];

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
// A word matches at the start of a word in the text ("restaurants" matches "restaurant"; "ict" does
// not match "dictee"). Short words (3 letters or fewer, like "pr", "ux", "bar") must match a whole word.
const hit = (text: string, word: string) => {
  const w = norm(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${w}${word.length <= 3 ? "(?![a-z0-9])" : ""}`).test(text);
};

export type SectorReading = { recognised: { input: string; sectors: Sector[] }[]; unrecognised: string[]; anyBusiness: string[] };

export function readSectors(inputs: string[]): SectorReading {
  const out: SectorReading = { recognised: [], unrecognised: [], anyBusiness: [] };
  for (const input of inputs) {
    const t = norm(input);
    const sectors = SECTORS.filter((s) => s.words.some((w) => hit(t, w)));
    if (sectors.length) out.recognised.push({ input, sectors });
    else if (ANY.some((w) => hit(t, w))) out.anyBusiness.push(input);
    else out.unrecognised.push(input);
  }
  return out;
}

// Which of the agency's sectors this company belongs to, by Seinlo sector id.
export function sectorMatch(reading: SectorReading, companySectors: string[]): { input: string; sector: string } | null {
  for (const r of reading.recognised) {
    const hit = r.sectors.find((s) => companySectors.includes(s.id));
    if (hit) return { input: r.input, sector: hit.name };
  }
  return null;
}

// ---------- Services → what kind of work the agency does ----------

export type ServiceKind = "web" | "seo" | "social" | "content" | "branding" | "marketing" | "communicatie";

const SERVICE_WORDS: Record<ServiceKind, string[]> = {
  web: ["website", "webdesign", "web design", "webdevelop", "development", "wordpress", "webshop", "ux", "ui", "landingspagina", "app"],
  seo: ["seo", "vindbaar", "zoekmachine", "sea", "google ads", "adwords"],
  social: ["social", "instagram", "facebook", "linkedin", "tiktok", "community"],
  content: ["content", "copywrit", "tekst", "blog", "fotografie", "video", "film", "animatie"],
  branding: ["branding", "huisstijl", "logo", "grafisch", "ontwerp", "identiteit", "drukwerk", "verpakking", "design"],
  marketing: ["marketing", "strategie", "campagne", "advertent", "adverteren", "e-mail", "email", "nieuwsbrief", "performance", "leadgeneratie", "groei"],
  communicatie: ["communicatie", "pr", "pers", "woordvoer"],
};

export function readServices(services: string[]): ServiceKind[] {
  const kinds = new Set<ServiceKind>();
  for (const s of services) {
    const t = norm(s);
    for (const [kind, words] of Object.entries(SERVICE_WORDS) as [ServiceKind, string[]][]) if (words.some((w) => hit(t, w))) kinds.add(kind);
  }
  return [...kinds];
}

export const SERVICE_LABELS: Record<ServiceKind, string> = {
  web: "websites", seo: "SEO", social: "social media", content: "content", branding: "branding", marketing: "marketing", communicatie: "communicatie",
};
