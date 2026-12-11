// Company facts: the one shape every data source is translated into before it is stored.
// Pure code (no server imports) so it can be tested on its own.
import { z } from "zod";

export const PROVINCE_NAMES = [
  "Groningen", "Friesland", "Drenthe", "Overijssel", "Flevoland", "Gelderland",
  "Utrecht", "Noord-Holland", "Zuid-Holland", "Zeeland", "Noord-Brabant", "Limburg",
] as const;

const optional = <T extends z.ZodTypeAny>(s: T) => s.nullable().optional();

export const CompanyFactsSchema = z.object({
  kvk_number: optional(z.string().regex(/^[0-9]{8}$/, "KVK-nummer moet 8 cijfers zijn")),
  vestiging: optional(z.string().regex(/^[0-9]{12}$/, "Vestigingsnummer moet 12 cijfers zijn")),
  name: z.string().trim().min(1, "Naam ontbreekt").max(300),
  name_normalized: z.string().min(1).max(300),
  legal_form: optional(z.string().max(100)),
  street: optional(z.string().max(200)),
  house_number: optional(z.string().max(20)),
  postcode: optional(z.string().regex(/^[1-9][0-9]{3}[A-Z]{2}$/, "Ongeldige postcode")),
  city: optional(z.string().max(100)),
  municipality: optional(z.string().max(100)),
  province: optional(z.enum(PROVINCE_NAMES)),
  sbi_codes: optional(z.array(z.string().regex(/^[0-9]{2,6}$/, "Ongeldige SBI-code")).max(30)),
  main_sbi: optional(z.string().regex(/^[0-9]{2,6}$/)),
  employees: optional(z.number().int().min(0).max(1_000_000)),
  registered_on: optional(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  is_active: optional(z.boolean()),
  non_mailing: optional(z.boolean()),
  websites: optional(z.array(z.string().max(300)).max(20)),
  website_domain: optional(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Ongeldig domein")),
});
export type CompanyFacts = z.infer<typeof CompanyFactsSchema>;

// "Bakkerij Jansen B.V." and "bakkerij jansen bv" are the same name for matching purposes.
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " en ")
    .replace(/\b(b\.?\s?v\.?|n\.?\s?v\.?|v\.?\s?o\.?\s?f\.?|c\.?\s?v\.?|eenmanszaak|stichting|vereniging)(?=\s|$)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ") || name.toLowerCase().trim();
}

export function normalizePostcode(input: string | null | undefined): string | null {
  const p = (input ?? "").replace(/\s+/g, "").toUpperCase();
  return /^[1-9][0-9]{3}[A-Z]{2}$/.test(p) ? p : null;
}

// "https://www.Example.nl/contact" -> "example.nl". Returns null for anything that is not a hostname.
export function domainFromUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let host = input.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].split("@").pop() ?? "";
  host = host.replace(/:\d+$/, "").replace(/^www\d?\./, "").replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !/^\d+(\.\d+){3}$/.test(host) ? host : null;
}

// Addresses shared by many companies (social media, marketplaces, link pages, KVK itself). They are
// kept in the websites list but never used to recognise a company.
const SHARED_HOSTS = new Set([
  "kvk.nl", "facebook.com", "fb.com", "m.facebook.com", "instagram.com", "linkedin.com", "nl.linkedin.com", "twitter.com", "x.com",
  "youtube.com", "tiktok.com", "pinterest.com", "linktr.ee", "google.com", "goo.gl", "maps.google.com", "business.site", "g.page",
  "wa.me", "whatsapp.com", "marktplaats.nl", "werkspot.nl", "thuisbezorgd.nl", "booking.com", "tripadvisor.nl", "tripadvisor.com",
  "airbnb.nl", "airbnb.com", "etsy.com", "bol.com", "amazon.nl", "treatwell.nl", "salonized.com", "calendly.com",
]);

export function companyDomain(input: string | null | undefined): string | null {
  const d = domainFromUrl(input);
  return d && !SHARED_HOSTS.has(d) ? d : null;
}

// KVK dates are "YYYYMMDD"; zeros mean unknown.
export function kvkDate(input: string | null | undefined): string | null {
  if (!input || !/^\d{8}$/.test(input) || /^0+$/.test(input)) return null;
  const [y, m, d] = [input.slice(0, 4), input.slice(4, 6), input.slice(6, 8)];
  const date = new Date(`${y}-${m}-${d}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.getUTCMonth() + 1 !== Number(m) || Number(m) === 0 || Number(d) === 0) return null;
  return `${y}-${m}-${d}`;
}

// PDOK uses the Frisian name for Friesland.
export function provinceFromPdok(name: string | null | undefined): (typeof PROVINCE_NAMES)[number] | null {
  if (!name) return null;
  const n = name === "Fryslân" ? "Friesland" : name;
  return (PROVINCE_NAMES as readonly string[]).includes(n) ? (n as (typeof PROVINCE_NAMES)[number]) : null;
}

export type FactsResult = { ok: true; facts: CompanyFacts } | { ok: false; reason: string };

export function validateFacts(input: unknown): FactsResult {
  const r = CompanyFactsSchema.safeParse(input);
  if (r.success) {
    const f = r.data;
    if (!f.kvk_number && !f.vestiging && !f.website_domain && !(f.postcode && f.name_normalized)) {
      return { ok: false, reason: "Geen manier om het bedrijf te herkennen (KVK-nummer, vestiging, domein of postcode)" };
    }
    return { ok: true, facts: f };
  }
  const issue = r.error.issues[0];
  return { ok: false, reason: `${issue.path.join(".") || "record"}: ${issue.message}` };
}
