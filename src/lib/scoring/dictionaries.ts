// Translates what an agency typed in onboarding (sectors, services) and what sources say about a
// company (categories) into things Seinlo can compare. Pure and deterministic: the same words always give the same result.

// ---------- Seinlo sectors ----------
// Seinlo's own sector list, independent of any source. A company gets its sectors from the categories a
// source gives (OpenStreetMap tags such as shop=bakery); an agency's sectors come from the words it typed.
// They match when they share a sector id. group is the broad sector (A..X) used in statistics.
//
// osm: "key=value" or "key=*" (any value). notOsm: values of a wildcard key that do not belong here.

export type Sector = { id: string; name: string; words: string[]; osm: string[]; notOsm?: string[]; group: string };

export const SECTORS: Sector[] = [
  { id: "horeca", name: "horeca", words: ["horeca"], group: "I",
    osm: ["amenity=restaurant", "amenity=cafe", "amenity=bar", "amenity=pub", "amenity=fast_food", "amenity=biergarten", "amenity=ice_cream", "tourism=hotel", "tourism=guest_house", "tourism=hostel", "tourism=motel"] },
  { id: "restaurants", name: "restaurants", words: ["restaurant", "eetcafe", "eetcafé", "lunchroom", "snackbar", "pizzeria"], group: "I", osm: ["amenity=restaurant", "amenity=fast_food"] },
  { id: "hotels_recreatie", name: "hotels en recreatie", words: ["hotel", "b&b", "bed and breakfast", "vakantiepark", "camping", "recreatie"], group: "I",
    osm: ["tourism=hotel", "tourism=guest_house", "tourism=hostel", "tourism=motel", "tourism=camp_site", "tourism=caravan_site", "tourism=chalet", "leisure=resort"] },
  { id: "cafes", name: "cafés", words: ["café", "cafe", "bar", "kroeg"], group: "I", osm: ["amenity=cafe", "amenity=bar", "amenity=pub", "amenity=biergarten"] },
  { id: "catering", name: "catering", words: ["catering", "cateraar"], group: "I", osm: ["craft=caterer"] },
  { id: "zorg", name: "zorg", words: ["zorg", "gezondheid", "healthcare", "welzijn"], group: "Q",
    osm: ["healthcare=*", "amenity=doctors", "amenity=dentist", "amenity=clinic", "amenity=pharmacy", "amenity=social_facility"] },
  { id: "paramedisch", name: "paramedische praktijken", words: ["fysio", "paramedisch", "praktijk", "therapeut", "therapie", "osteopa", "logopedie", "diëtist", "dietist"], group: "Q",
    osm: ["healthcare=physiotherapist", "healthcare=alternative", "healthcare=psychotherapist", "healthcare=speech_therapist", "healthcare=occupational_therapist", "healthcare=podiatrist", "healthcare=dietitian"] },
  { id: "tandartsen", name: "tandartsen", words: ["tandarts", "mondzorg", "orthodont", "mondhygiën"], group: "Q", osm: ["amenity=dentist", "healthcare=dentist"] },
  { id: "huisartsen_medisch", name: "huisartsen en medisch", words: ["huisarts", "medisch", "kliniek"], group: "Q", osm: ["amenity=doctors", "amenity=clinic", "healthcare=doctor", "healthcare=clinic"] },
  { id: "kinderopvang", name: "kinderopvang", words: ["kinderopvang", "opvang", "bso"], group: "Q", osm: ["amenity=childcare", "amenity=kindergarten"] },
  { id: "kappers_beauty", name: "kappers en beauty", words: ["kapper", "kapsalon", "beauty", "schoonheid", "nagel", "salon", "barber"], group: "S",
    osm: ["shop=hairdresser", "shop=beauty", "shop=cosmetics", "shop=massage", "shop=tattoo"] },
  { id: "sport_fitness", name: "sport en fitness", words: ["fitness", "sportschool", "sport", "yoga", "pilates", "personal trainer"], group: "R",
    osm: ["leisure=fitness_centre", "leisure=sports_centre", "leisure=dance", "amenity=dojo"] },
  { id: "bouw", name: "bouw", words: ["bouw", "aannemer", "aannemerij"], group: "F",
    osm: ["craft=builder", "craft=carpenter", "craft=roofer", "craft=tiler", "craft=stonemason", "craft=plasterer", "craft=bricklayer", "office=construction_company"] },
  { id: "installatietechniek", name: "installatietechniek", words: ["installatie", "installateur", "loodgieter", "elektricien", "klimaattechniek", "zonnepanelen"], group: "F",
    osm: ["craft=plumber", "craft=electrician", "craft=hvac", "craft=heating_engineer", "craft=insulation", "craft=solar"] },
  { id: "schilders", name: "schilders", words: ["schilder"], group: "F", osm: ["craft=painter"] },
  { id: "detailhandel", name: "detailhandel", words: ["retail", "winkel", "detailhandel", "webshop", "e-commerce", "ecommerce"], group: "G",
    osm: ["shop=*"], notOsm: ["hairdresser", "beauty", "massage", "tattoo", "car_repair", "travel_agency", "laundry", "dry_cleaning", "funeral_directors", "estate_agent", "copyshop", "wholesale", "vacant"] },
  { id: "groothandel", name: "groothandel", words: ["groothandel"], group: "G", osm: ["shop=wholesale", "office=wholesale"] },
  { id: "autobedrijven", name: "autobedrijven", words: ["auto", "garage", "autobedrijf", "mobiliteit"], group: "G",
    osm: ["shop=car", "shop=car_repair", "shop=car_parts", "shop=tyres", "shop=motorcycle", "amenity=car_wash"] },
  { id: "bakkerijen", name: "bakkerijen", words: ["bakker", "bakkerij", "patisserie"], group: "G", osm: ["shop=bakery", "shop=pastry", "shop=confectionery", "craft=confectionery"] },
  { id: "food", name: "food", words: ["food", "voeding", "levensmiddel"], group: "G",
    osm: ["shop=bakery", "shop=butcher", "shop=greengrocer", "shop=deli", "shop=cheese", "shop=seafood", "shop=supermarket", "shop=convenience", "shop=farm", "shop=organic",
      "shop=wine", "shop=beverages", "shop=chocolate", "shop=coffee", "shop=tea", "craft=brewery", "craft=winery", "craft=distillery"] },
  { id: "industrie", name: "industrie", words: ["industrie", "productie", "maakindustrie", "fabriek", "fabrikant", "metaal"], group: "C",
    osm: ["man_made=works", "industrial=*", "craft=metal_construction", "craft=welder", "craft=blacksmith"] },
  { id: "ict_software", name: "ict en software", words: ["ict", "software", "it-bedrijf", "it bedrijf", "tech", "saas", "hosting"], group: "J", osm: ["office=it", "office=telecommunication"] },
  { id: "advocaten_notarissen", name: "advocaten en notarissen", words: ["advoca", "juridisch", "notaris", "jurist"], group: "M", osm: ["office=lawyer", "office=notary"] },
  { id: "accountants", name: "accountants en administratie", words: ["accountant", "boekhoud", "administratie", "belastingadvies"], group: "M", osm: ["office=accountant", "office=tax_advisor"] },
  { id: "financieel", name: "financiële diensten", words: ["financ", "verzeker", "hypothe", "bank"], group: "K", osm: ["office=financial", "office=insurance", "office=financial_advisor", "amenity=bank"] },
  { id: "vastgoed", name: "vastgoed en makelaars", words: ["makelaar", "vastgoed", "woning"], group: "L", osm: ["office=estate_agent", "shop=estate_agent"] },
  { id: "advies_coaching", name: "advies en coaching", words: ["advies", "consultancy", "consultant", "coach", "interim"], group: "M", osm: ["office=consulting", "office=coaching"] },
  { id: "architecten_ingenieurs", name: "architecten en ingenieurs", words: ["architect", "ingenieur"], group: "M", osm: ["office=architect", "office=engineer", "office=surveyor"] },
  { id: "onderwijs", name: "onderwijs en training", words: ["onderwijs", "opleiding", "training", "school", "cursus", "rijschool"], group: "P",
    osm: ["amenity=driving_school", "amenity=language_school", "amenity=music_school", "amenity=training", "office=educational_institution"] },
  { id: "transport", name: "transport en logistiek", words: ["transport", "logistiek", "koerier", "vervoer", "taxi"], group: "H",
    osm: ["office=logistics", "office=courier", "office=moving_company", "amenity=taxi"] },
  { id: "agrarisch", name: "agrarisch", words: ["agrarisch", "landbouw", "boer", "tuinbouw", "agri", "veeteelt"], group: "A", osm: ["place=farm", "shop=farm"] },
  { id: "cultuur", name: "cultuur en evenementen", words: ["evenement", "event", "cultuur", "museum", "theater", "muziek", "festival"], group: "R",
    osm: ["amenity=theatre", "amenity=arts_centre", "amenity=cinema", "amenity=nightclub", "amenity=events_venue", "amenity=music_venue", "tourism=museum", "tourism=gallery", "office=event_management"] },
  { id: "schoonmaak", name: "schoonmaak", words: ["schoonmaak", "glazenwasser"], group: "N", osm: ["craft=cleaning", "office=cleaning"] },
  { id: "verenigingen", name: "verenigingen en goede doelen", words: ["goede doel", "non-profit", "nonprofit", "stichting", "vereniging", "charitatief"], group: "S",
    osm: ["office=association", "office=ngo", "office=charity", "office=foundation", "club=*"] },
  { id: "overheid", name: "overheid", words: ["gemeente", "overheid", "provincie"], group: "O", osm: ["office=government", "amenity=townhall"] },
  { id: "dierenartsen", name: "dierenartsen", words: ["dierenarts", "dieren"], group: "M", osm: ["amenity=veterinary"] },
  { id: "uitvaart", name: "uitvaart", words: ["uitvaart"], group: "S", osm: ["shop=funeral_directors", "amenity=funeral_hall"] },
  { id: "fotografie", name: "fotografie", words: ["fotograa", "fotografie"], group: "M", osm: ["craft=photographer", "shop=photo"] },
  { id: "hoveniers", name: "hoveniers", words: ["hovenier", "tuin"], group: "N", osm: ["craft=gardener", "craft=landscaper"] },
];

const SECTOR_BY_ID = new Map(SECTORS.map((s) => [s.id, s]));
export const sectorName = (id: string) => SECTOR_BY_ID.get(id)?.name ?? id;

// The OpenStreetMap keys Seinlo reads categories from.
export const OSM_CATEGORY_KEYS = ["shop", "office", "craft", "amenity", "healthcare", "tourism", "leisure", "industrial", "man_made", "club", "place"] as const;

// Seinlo sectors for an OpenStreetMap object, from its tags.
export function sectorsFromOsm(tags: Record<string, string>): string[] {
  const out: string[] = [];
  for (const s of SECTORS) {
    const hitTag = s.osm.some((p) => {
      const [k, v] = p.split("=");
      const value = tags[k];
      if (!value) return false;
      if (v === "*") return !(s.notOsm ?? []).includes(value);
      return value.split(";").map((x) => x.trim()).includes(v);
    });
    if (hitTag) out.push(s.id);
  }
  return out;
}

// The broad sector group (A..X) for a list of sectors: the group of the first one in SECTORS order.
export function sectorGroup(ids: string[]): string | null {
  const s = SECTORS.find((x) => ids.includes(x.id));
  return s ? s.group : null;
}

// OpenStreetMap tag filters for the chosen sectors (all sectors when none are chosen), for discovery.
export function osmFilters(sectorIds: string[] = []): string[] {
  const chosen = sectorIds.length ? SECTORS.filter((s) => sectorIds.includes(s.id)) : SECTORS;
  return [...new Set(chosen.flatMap((s) => s.osm))];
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
