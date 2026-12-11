// Translates what an agency typed in onboarding (sectors, services) into things Seinlo can compare
// with company data. Pure and deterministic: the same words always give the same result.

// ---------- Sectors → SBI codes (the KVK activity codes) ----------
// An agency sector matches a company when one of the company's SBI codes starts with a listed prefix.

type Sector = { name: string; words: string[]; sbi: string[] };

export const SECTORS: Sector[] = [
  { name: "horeca", words: ["horeca"], sbi: ["55", "56"] },
  { name: "restaurants", words: ["restaurant", "eetcafe", "eetcafé", "lunchroom", "snackbar", "pizzeria"], sbi: ["561"] },
  { name: "hotels en recreatie", words: ["hotel", "b&b", "bed and breakfast", "vakantiepark", "camping", "recreatie"], sbi: ["55", "932"] },
  { name: "cafés", words: ["café", "cafe", "bar", "kroeg"], sbi: ["563"] },
  { name: "catering", words: ["catering", "cateraar"], sbi: ["562"] },
  { name: "zorg", words: ["zorg", "gezondheid", "healthcare", "welzijn"], sbi: ["86", "87", "88"] },
  { name: "paramedische praktijken", words: ["fysio", "paramedisch", "praktijk", "therapeut", "therapie", "osteopa", "logopedie", "diëtist", "dietist"], sbi: ["869"] },
  { name: "tandartsen", words: ["tandarts", "mondzorg", "orthodont", "mondhygiën"], sbi: ["8623"] },
  { name: "huisartsen en medisch", words: ["huisarts", "medisch", "kliniek"], sbi: ["862"] },
  { name: "kinderopvang", words: ["kinderopvang", "opvang", "bso"], sbi: ["8891"] },
  { name: "kappers en beauty", words: ["kapper", "kapsalon", "beauty", "schoonheid", "nagel", "salon", "barber"], sbi: ["9602"] },
  { name: "sport en fitness", words: ["fitness", "sportschool", "sport", "yoga", "pilates", "personal trainer"], sbi: ["931", "8551"] },
  { name: "bouw", words: ["bouw", "aannemer", "aannemerij"], sbi: ["41", "42", "43"] },
  { name: "installatietechniek", words: ["installatie", "installateur", "loodgieter", "elektricien", "klimaattechniek", "zonnepanelen"], sbi: ["432"] },
  { name: "schilders", words: ["schilder"], sbi: ["4334"] },
  { name: "detailhandel", words: ["retail", "winkel", "detailhandel", "webshop", "e-commerce", "ecommerce"], sbi: ["47"] },
  { name: "groothandel", words: ["groothandel"], sbi: ["46"] },
  { name: "autobedrijven", words: ["auto", "garage", "autobedrijf", "mobiliteit"], sbi: ["45"] },
  { name: "bakkerijen", words: ["bakker", "bakkerij", "patisserie"], sbi: ["1071", "4724"] },
  { name: "food", words: ["food", "voeding", "levensmiddel"], sbi: ["10", "11", "4721", "4722", "4729"] },
  { name: "industrie", words: ["industrie", "productie", "maakindustrie", "fabriek", "fabrikant", "metaal"], sbi: ["1", "2", "30", "31", "32", "33"] },
  { name: "ict en software", words: ["ict", "software", "it-bedrijf", "it bedrijf", "tech", "saas", "hosting"], sbi: ["62", "63"] },
  { name: "advocaten en notarissen", words: ["advoca", "juridisch", "notaris", "jurist"], sbi: ["691"] },
  { name: "accountants en administratie", words: ["accountant", "boekhoud", "administratie", "belastingadvies"], sbi: ["692"] },
  { name: "financiële diensten", words: ["financ", "verzeker", "hypothe", "bank"], sbi: ["64", "65", "66"] },
  { name: "vastgoed en makelaars", words: ["makelaar", "vastgoed", "woning"], sbi: ["68"] },
  { name: "advies en coaching", words: ["advies", "consultancy", "consultant", "coach", "interim"], sbi: ["70", "7490", "8559"] },
  { name: "architecten en ingenieurs", words: ["architect", "ingenieur"], sbi: ["711"] },
  { name: "onderwijs en training", words: ["onderwijs", "opleiding", "training", "school", "cursus", "rijschool"], sbi: ["85"] },
  { name: "transport en logistiek", words: ["transport", "logistiek", "koerier", "vervoer", "taxi"], sbi: ["49", "50", "51", "52", "53"] },
  { name: "agrarisch", words: ["agrarisch", "landbouw", "boer", "tuinbouw", "agri", "veeteelt"], sbi: ["01"] },
  { name: "cultuur en evenementen", words: ["evenement", "event", "cultuur", "museum", "theater", "muziek", "festival"], sbi: ["90", "91", "93", "823"] },
  { name: "schoonmaak", words: ["schoonmaak", "glazenwasser"], sbi: ["812"] },
  { name: "verenigingen en goede doelen", words: ["goede doel", "non-profit", "nonprofit", "stichting", "vereniging", "charitatief"], sbi: ["94", "889"] },
  { name: "overheid", words: ["gemeente", "overheid", "provincie"], sbi: ["84"] },
  { name: "dierenartsen", words: ["dierenarts", "dieren"], sbi: ["75"] },
  { name: "uitvaart", words: ["uitvaart"], sbi: ["9603"] },
  { name: "fotografie", words: ["fotograa", "fotografie"], sbi: ["742"] },
  { name: "hoveniers", words: ["hovenier", "tuin"], sbi: ["813"] },
];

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

// Which of the agency's sectors this company belongs to, by SBI code.
export function sectorMatch(reading: SectorReading, sbiCodes: string[]): { input: string; sbi: string } | null {
  for (const r of reading.recognised) {
    for (const code of sbiCodes) {
      if (r.sectors.some((s) => s.sbi.some((p) => code.startsWith(p)))) return { input: r.input, sbi: code };
    }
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
