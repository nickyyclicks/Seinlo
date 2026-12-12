// PDOK Locatieserver: the government's free location service (BAG addresses, public domain).
// Used to place companies: postcode to place, coordinates to place, and municipality name to the
// official municipality code (which OpenStreetMap uses for municipality boundaries).
//
// Pure code (no server imports): fetch is passed in, so it can be tested without the internet.
// Every function returns null when PDOK has no answer or cannot be reached; callers carry on
// without the place and try again on a later run.
import { provinceFromPdok, type CompanyFacts } from "./facts";

const BASE = "https://api.pdok.nl/bzk/locatieserver/search/v3_1";
type Fetch = typeof fetch;
export type Place = Pick<CompanyFacts, "city" | "municipality" | "province">;

async function query(fetchImpl: Fetch, path: string): Promise<Record<string, unknown>[] | null> {
  try {
    const res = await fetchImpl(`${BASE}/${path}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return null;
    const docs = (await res.json())?.response?.docs;
    return Array.isArray(docs) ? docs : null;
  } catch {
    return null;
  }
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function place(doc: Record<string, unknown>): Place {
  const p: Place = {};
  const city = str(doc.woonplaatsnaam), municipality = str(doc.gemeentenaam), province = provinceFromPdok(str(doc.provincienaam));
  if (city) p.city = city;
  if (municipality) p.municipality = municipality;
  if (province) p.province = province;
  return p;
}

// City, municipality and province for a postcode.
export async function placeForPostcode(postcode: string, fetchImpl: Fetch = fetch): Promise<Place | null> {
  const docs = await query(fetchImpl, `free?q=${encodeURIComponent(postcode)}&fq=type:postcode&fl=postcode,woonplaatsnaam,gemeentenaam,provincienaam&rows=1`);
  const doc = docs?.[0];
  if (!doc || doc.postcode !== postcode) return null;
  return place(doc);
}

// City, municipality and province for a point, from the nearest address within 150 metres. Only the
// place is used, never the street or house number of that nearest address: it may be a neighbour.
export async function placeForPoint(lat: number, lon: number, fetchImpl: Fetch = fetch): Promise<Place | null> {
  const docs = await query(fetchImpl, `reverse?lat=${lat}&lon=${lon}&type=adres&rows=1&fl=woonplaatsnaam,gemeentenaam,provincienaam,afstand`);
  const doc = docs?.[0];
  if (!doc || typeof doc.afstand !== "number" || doc.afstand > 150) return null;
  return place(doc);
}

// The official municipality name and four-digit code for what someone typed ("groningen" -> 0014).
export async function findMunicipality(name: string, fetchImpl: Fetch = fetch): Promise<{ name: string; code: string; province: string | null } | null> {
  const docs = await query(fetchImpl, `free?q=${encodeURIComponent(name)}&fq=type:gemeente&fl=gemeentenaam,gemeentecode,provincienaam&rows=5`);
  if (!docs?.length) return null;
  const wanted = name.trim().toLowerCase();
  const doc = docs.find((d) => str(d.gemeentenaam)?.toLowerCase() === wanted) ?? docs[0];
  const code = str(doc.gemeentecode), official = str(doc.gemeentenaam);
  if (!code || !/^[0-9]{4}$/.test(code) || !official) return null;
  return { name: official, code, province: provinceFromPdok(str(doc.provincienaam)) };
}
