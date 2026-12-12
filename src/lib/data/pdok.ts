// PDOK Locatieserver: the government's free location service (BAG addresses, public domain).
// Used to check the address a company shows on its own website (postcode + house number is a real
// address) and to place it: street, place, municipality and province.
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

export type Address = Place & { street: string; house_number: string; postcode: string; latitude: number | null; longitude: number | null };

// Checks that a postcode and house number together are a real address (BAG), and returns the street
// and place. Used to confirm the address a company shows on its own website.
export async function findAddress(postcode: string, houseNumber: string, fetchImpl: Fetch = fetch): Promise<Address | null> {
  const number = houseNumber.match(/^\d{1,5}/)?.[0];
  if (!/^[1-9][0-9]{3}[A-Z]{2}$/.test(postcode) || !number) return null;
  const docs = await query(fetchImpl, `free?q=*:*&fq=type:adres&fq=postcode:${postcode}&fq=huisnummer:${number}&rows=1&fl=straatnaam,huisnummer,postcode,woonplaatsnaam,gemeentenaam,provincienaam,centroide_ll`);
  const doc = docs?.[0];
  if (!doc || doc.postcode !== postcode || String(doc.huisnummer) !== number) return null;
  const street = str(doc.straatnaam);
  if (!street) return null;
  const point = String(doc.centroide_ll ?? "").match(/POINT\(([\d.]+) ([\d.]+)\)/);
  return {
    ...place(doc), street, house_number: houseNumber.replace(/\s+/g, "").slice(0, 20), postcode,
    longitude: point ? Number(point[1]) : null, latitude: point ? Number(point[2]) : null,
  };
}
