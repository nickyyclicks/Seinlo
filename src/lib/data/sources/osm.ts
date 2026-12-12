// OpenStreetMap source: finds businesses in a municipality, by Seinlo sector.
//
// * Data: OpenStreetMap contributors, licence ODbL 1.0. Wherever these facts are shown, Seinlo shows
//   "© OpenStreetMap-bijdragers" with a link to openstreetmap.org/copyright. OSM-derived data is kept
//   in its own records (company_snapshots with source osm), so it can be shared under the ODbL if asked.
// * Search: one Overpass API query per municipality (the boundary is found through its official
//   code, which PDOK supplies). The public Overpass server is meant for light use: Seinlo asks for
//   one municipality at a time, identifies itself and backs off when the server is busy. The server
//   can be changed with OVERPASS_URL (for example a self-hosted one).
// * Only business facts are taken: name, category, location, address and website. Phone numbers,
//   e-mail addresses and opening hours are left out on purpose (they can point to a person).
//
// Pure code (no server imports); fetch and the municipality lookup are passed in.
import { companyDomain, normalizeName, normalizePostcode, type CompanyFacts } from "../facts";
import { OSM_CATEGORY_KEYS, osmFilters, sectorGroup, sectorsFromOsm } from "../../scoring/dictionaries";
import type { DataSource, SourceRecord, SourceRef } from "../source";

export const OVERPASS_DEFAULT_URL = "https://overpass-api.de/api/interpreter";
export const OSM_ATTRIBUTION = "© OpenStreetMap-bijdragers";
export const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

export type OsmQuery = { gemeente: string; sectors?: string[] };

export type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type Municipality = { name: string; code: string; province: string | null };

export type OsmSourceOptions = {
  fetchImpl?: typeof fetch;
  overpassUrl?: string;
  findMunicipality: (name: string) => Promise<Municipality | null>;
  // Waits between retries (milliseconds); shorter in tests.
  retryDelays?: number[];
};

// The tags Seinlo keeps from an object. Everything else (phone, e-mail, opening hours, notes) is dropped.
const KEEP_TAGS = new Set<string>(["name", "brand", "website", "contact:website", "url", "addr:street", "addr:housenumber", "addr:postcode", "addr:city", ...OSM_CATEGORY_KEYS]);

export function osmRef(el: Pick<OsmElement, "type" | "id">): string {
  return `${el.type}/${el.id}`;
}

export function osmUrl(ref: string): string {
  return `https://www.openstreetmap.org/${ref}`;
}

// The Overpass query for businesses with a name in one municipality.
export function buildOverpassQuery(municipalityCode: string, sectors: string[] = [], limit = 500): string {
  if (!/^[0-9]{4}$/.test(municipalityCode)) throw new Error("Ongeldige gemeentecode");
  const lines = osmFilters(sectors).map((f) => {
    const [k, v] = f.split("=");
    if (!/^[a-z_:]+$/.test(k) || !/^[a-z_*]+$/.test(v)) throw new Error(`Ongeldig filter ${f}`);
    return v === "*" ? `  nwr(area.a)["name"]["${k}"];` : `  nwr(area.a)["name"]["${k}"="${v}"];`;
  });
  return `[out:json][timeout:120];\narea["ref:gemeentecode"="${municipalityCode}"]["admin_level"="8"]->.a;\n(\n${lines.join("\n")}\n);\nout center tags ${Math.min(Math.max(limit, 1), 5000)};`;
}

// One OpenStreetMap object as Seinlo company facts. Null when it is not usable (no name, no location).
export function elementToFacts(el: OsmElement, municipality?: Municipality | null): { facts: CompanyFacts; raw: Record<string, unknown> } | null {
  const tags = el.tags ?? {};
  const name = (tags.name ?? "").trim();
  const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
  if (!name || lat == null || lon == null) return null;
  if (tags.shop === "vacant" || Object.keys(tags).some((k) => k.startsWith("disused:") || k.startsWith("was:"))) return null;

  const kept = Object.fromEntries(Object.entries(tags).filter(([k]) => KEEP_TAGS.has(k)));
  const website = tags.website ?? tags["contact:website"] ?? tags.url ?? null;
  const domain = companyDomain(website);
  const sectors = sectorsFromOsm(tags);
  const categories = OSM_CATEGORY_KEYS.filter((k) => tags[k]).map((k) => `osm:${k}=${tags[k]}`.slice(0, 80));
  const round = (v: number) => Math.round(v * 1e6) / 1e6;

  const facts: CompanyFacts = {
    name: name.slice(0, 300),
    name_normalized: normalizeName(name),
    identifiers: [{ kind: "osm", value: osmRef(el) }],
    latitude: round(lat),
    longitude: round(lon),
  };
  if (sectors.length) { facts.sectors = sectors; facts.sector_group = sectorGroup(sectors) ?? undefined; }
  if (categories.length) facts.category_tags = categories;
  if (tags["addr:street"]) facts.street = tags["addr:street"].slice(0, 200);
  if (tags["addr:housenumber"]) facts.house_number = tags["addr:housenumber"].slice(0, 20);
  const postcode = normalizePostcode(tags["addr:postcode"]);
  if (postcode) facts.postcode = postcode;
  if (tags["addr:city"]) facts.city = tags["addr:city"].slice(0, 100);
  if (municipality) { facts.municipality = municipality.name; if (municipality.province) facts.province = municipality.province as CompanyFacts["province"]; }
  if (website && domain) { facts.websites = [website.slice(0, 300)]; facts.website_domain = domain; }

  return { facts, raw: { type: el.type, id: el.id, lat: round(lat), lon: round(lon), tags: kept, licence: "ODbL 1.0", attribution: OSM_ATTRIBUTION } };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function osmSource(opts: OsmSourceOptions): DataSource<OsmQuery> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const url = opts.overpassUrl || OVERPASS_DEFAULT_URL;
  const delays = opts.retryDelays ?? [5000, 15000];
  // Overpass returns everything in one answer; fetch() reads from here.
  const found = new Map<string, { el: OsmElement; municipality: Municipality }>();

  async function overpass(q: string): Promise<OsmElement[]> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Seinlo/1.0 (bedrijfsgegevens, ODbL)" },
        body: new URLSearchParams({ data: q }).toString(),
        signal: AbortSignal.timeout(150_000),
        cache: "no-store",
      });
      if (res.ok) {
        const body = await res.json().catch(() => null);
        if (!body || !Array.isArray(body.elements)) throw new Error("OpenStreetMap gaf een onleesbaar antwoord.");
        return body.elements as OsmElement[];
      }
      const busy = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
      if (!busy || attempt >= delays.length) throw new Error(busy ? "OpenStreetMap is nu te druk, probeer het later opnieuw." : `OpenStreetMap antwoordde met status ${res.status}.`);
      await sleep(delays[attempt]);
    }
  }

  return {
    id: "osm",
    snapshotKind: "osm",
    isTest: false,
    costPerFetch: 0,
    async discover(query, limit) {
      const municipality = await opts.findMunicipality(query.gemeente);
      if (!municipality) throw new Error(`Gemeente "${query.gemeente}" niet gevonden.`);
      const elements = await overpass(buildOverpassQuery(municipality.code, query.sectors ?? [], limit));
      const refs: SourceRef[] = [];
      for (const el of elements) {
        if (!el.tags?.name) continue;
        const ref = osmRef(el);
        found.set(ref, { el, municipality });
        refs.push({ externalId: ref, identifiers: [{ kind: "osm", value: ref }], label: el.tags.name });
      }
      return { refs, searched: elements.length };
    },
    async fetch(ref): Promise<SourceRecord | null> {
      const hit = found.get(ref.externalId);
      if (!hit) return null;
      const out = elementToFacts(hit.el, hit.municipality);
      if (!out) return null;
      return { sourceUrl: osmUrl(ref.externalId), raw: out.raw, facts: out.facts };
    },
  };
}
