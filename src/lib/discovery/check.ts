// Decides whether a company found on the web is a real, contactable business inside the agency's
// area, from what its own website says. Rules only, no AI. Pure code: PDOK is passed in, so it can be
// tested without the internet.
//
// A company passes when its website shows a KVK number and an address that PDOK knows, the address is
// in the agency's provinces, it does not clearly look like a one-person business (eenmanszaak, the
// lenient rule chosen on 12 December 2026) and it does not say it wants no sales approaches.
import type { Address } from "@/lib/data/pdok";
import type { CompanyFacts } from "@/lib/data/facts";
import type { CompanyReading } from "./read-company";

export type CheckRejection =
  | "geen KVK-nummer op de website"
  | "geen adres op de website"
  | "adres niet gevonden bij PDOK"
  | "buiten het werkgebied"
  | "lijkt een eenmanszaak"
  | "wil geen acquisitie"
  | "website niet bereikbaar"
  | "website vraagt geen bots"
  | "geen naam gevonden";

export type CheckResult =
  | { ok: true; facts: CompanyFacts; address: Address; evidence: { kvkUrl: string; addressUrl: string; legalFormUrl: string | null } }
  | { ok: false; reason: CheckRejection };

export type Area = { provinces: string[]; wholeCountry: boolean };
type FindAddress = (postcode: string, houseNumber: string) => Promise<Address | null>;

export async function checkCompany(domain: string, reading: CompanyReading, area: Area, findAddress: FindAddress): Promise<CheckResult> {
  if (reading.noAcquisition) return { ok: false, reason: "wil geen acquisitie" };
  if (!reading.kvk) return { ok: false, reason: "geen KVK-nummer op de website" };
  if (!reading.addresses.length) return { ok: false, reason: "geen adres op de website" };
  if (reading.oneMan) return { ok: false, reason: "lijkt een eenmanszaak" };
  if (!reading.name) return { ok: false, reason: "geen naam gevonden" };

  let found: { address: Address; url: string } | null = null;
  let outside = false;
  for (const a of reading.addresses.slice(0, 4)) {
    const address = await findAddress(a.postcode, a.house_number);
    if (!address) continue;
    if (!area.wholeCountry && (!address.province || !area.provinces.includes(address.province))) { outside = true; continue; }
    found = { address, url: a.url };
    break;
  }
  if (!found) return { ok: false, reason: outside ? "buiten het werkgebied" : "adres niet gevonden bij PDOK" };

  const { address } = found;
  const facts: CompanyFacts = {
    name: reading.name,
    identifiers: [{ kind: "kvk", value: reading.kvk.number }, { kind: "domain", value: domain }],
    website_domain: domain,
    websites: [domain],
    street: address.street,
    house_number: address.house_number,
    postcode: address.postcode,
    city: address.city ?? undefined,
    municipality: address.municipality ?? undefined,
    province: address.province ?? undefined,
    latitude: address.latitude ?? undefined,
    longitude: address.longitude ?? undefined,
    ...(reading.legalForm ? { legal_form: reading.legalForm.form } : {}),
    ...(reading.profile.sectors.length ? { sectors: reading.profile.sectors } : {}),
  };
  return { ok: true, facts, address, evidence: { kvkUrl: reading.kvk.url, addressUrl: found.url, legalFormUrl: reading.legalForm?.url ?? null } };
}
