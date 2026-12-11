// KVK Handelsregister source.
//
// Verified on 2026-12-11 against developers.kvk.nl and live calls to the test environment:
// * Zoeken (search) is free; Basisprofiel costs EUR 0.02 per call; the subscription is EUR 6.40 per
//   month per key. Limits: 300,000 calls per month and 100 per second.
// * Without a subscription Seinlo uses KVK's public test environment and its published test key.
//   It returns a small set of fictional companies, so everything from it is stored as test data.
// * Zoeken cannot filter on registration date. Discovering new registrations every day needs the
//   KVK Mutatieservice (EUR 1,279 per year), which is not connected yet.
// * indNonMailing = "Ja" means the company does not want unsolicited advertising. It is stored as
//   non_mailing and Seinlo must never draft outreach to such a company.
//
// Pure code (no server imports); the API key is passed in.
import { z } from "zod";
import { companyDomain, kvkDate, normalizeName, normalizePostcode } from "../facts";
import type { DataSource, SourceRecord, SourceRef } from "../source";

export const KVK_TEST = { baseUrl: "https://api.kvk.nl/test/api", key: "l7xx1f2691f2520d487b902f4e0b57a0b197" } as const;
export const KVK_PRODUCTION_URL = "https://api.kvk.nl/api";

export type KvkQuery = { plaats?: string; postcode?: string; naam?: string };

const Address = z.object({
  type: z.string().optional(),
  indAfgeschermd: z.string().optional(),
  straatnaam: z.string().optional(),
  huisnummer: z.union([z.number(), z.string()]).optional(),
  huisletter: z.string().optional(),
  huisnummerToevoeging: z.string().optional(),
  postcode: z.string().optional(),
  plaats: z.string().optional(),
  land: z.string().optional(),
}).passthrough();

const Sbi = z.object({ sbiCode: z.string(), sbiOmschrijving: z.string().optional(), indHoofdactiviteit: z.string().optional() }).passthrough();
const Registration = z.object({ datumAanvang: z.string().optional(), datumEinde: z.string().optional() }).passthrough();

export const SearchResponse = z.object({
  totaal: z.number().optional(),
  resultaten: z.array(z.object({
    kvkNummer: z.string(),
    vestigingsnummer: z.string().optional(),
    naam: z.string().optional(),
    type: z.string().optional(),
    actief: z.string().optional(),
  }).passthrough()).default([]),
  volgende: z.string().optional(),
}).passthrough();

export const BasisprofielResponse = z.object({
  kvkNummer: z.string(),
  indNonMailing: z.string().optional(),
  naam: z.string(),
  formeleRegistratiedatum: z.string().optional(),
  materieleRegistratie: Registration.optional(),
  totaalWerkzamePersonen: z.number().optional(),
  sbiActiviteiten: z.array(Sbi).optional(),
  _embedded: z.object({
    eigenaar: z.object({ rechtsvorm: z.string().optional(), websites: z.array(z.string()).optional() }).passthrough().optional(),
    hoofdvestiging: z.object({
      vestigingsnummer: z.string().optional(),
      indNonMailing: z.string().optional(),
      totaalWerkzamePersonen: z.number().optional(),
      materieleRegistratie: Registration.optional(),
      adressen: z.array(Address).optional(),
      websites: z.array(z.string()).optional(),
      sbiActiviteiten: z.array(Sbi).optional(),
    }).passthrough().optional(),
  }).passthrough().optional(),
}).passthrough();
export type Basisprofiel = z.infer<typeof BasisprofielResponse>;

export class KvkError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

// Translates a Basisprofiel into company facts. Unknown or shielded values stay empty.
export function factsFromBasisprofiel(p: Basisprofiel) {
  const hv = p._embedded?.hoofdvestiging;
  const visit = hv?.adressen?.find((a) => a.type === "bezoekadres" && a.indAfgeschermd !== "Ja" && (a.land ?? "Nederland") === "Nederland");
  const sbi = p.sbiActiviteiten ?? hv?.sbiActiviteiten ?? [];
  const websites = (hv?.websites ?? p._embedded?.eigenaar?.websites ?? []).slice(0, 20);
  const house = visit?.huisnummer != null ? `${visit.huisnummer}${visit.huisletter ?? ""}${visit.huisnummerToevoeging ? ` ${visit.huisnummerToevoeging}` : ""}` : null;
  const end = p.materieleRegistratie?.datumEinde;
  return {
    kvk_number: p.kvkNummer,
    vestiging: hv?.vestigingsnummer ?? null,
    name: p.naam.trim(),
    name_normalized: normalizeName(p.naam),
    legal_form: p._embedded?.eigenaar?.rechtsvorm ?? null,
    street: visit?.straatnaam ?? null,
    house_number: house,
    postcode: normalizePostcode(visit?.postcode),
    city: visit?.plaats ?? null,
    sbi_codes: sbi.map((s) => s.sbiCode).filter((c) => /^[0-9]{2,6}$/.test(c)),
    main_sbi: sbi.find((s) => s.indHoofdactiviteit === "Ja")?.sbiCode ?? sbi[0]?.sbiCode ?? null,
    employees: p.totaalWerkzamePersonen ?? hv?.totaalWerkzamePersonen ?? null,
    registered_on: kvkDate(p.materieleRegistratie?.datumAanvang) ?? kvkDate(p.formeleRegistratiedatum),
    is_active: !(end && kvkDate(end)),
    non_mailing: (p.indNonMailing ?? hv?.indNonMailing) === "Ja",
    websites,
    website_domain: websites.map(companyDomain).find(Boolean) ?? null,
  };
}

export function kvkSource(opts: { apiKey?: string | null; fetchImpl?: typeof fetch; timeoutMs?: number } = {}): DataSource<KvkQuery> {
  const production = Boolean(opts.apiKey);
  const baseUrl = production ? KVK_PRODUCTION_URL : KVK_TEST.baseUrl;
  const key = opts.apiKey || KVK_TEST.key;
  const doFetch = opts.fetchImpl ?? fetch;

  async function get(path: string, attempt = 0): Promise<{ status: number; body: unknown }> {
    const res = await doFetch(`${baseUrl}${path}`, {
      headers: { apikey: key, accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      cache: "no-store",
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      return get(path, attempt + 1);
    }
    if (res.status === 401 || res.status === 403) throw new KvkError("KVK weigert de sleutel. Controleer KVK_API_KEY.", res.status);
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }

  return {
    id: "kvk",
    snapshotKind: "kvk",
    isTest: !production,
    costPerFetch: production ? 0.02 : 0,

    async discover(query, limit) {
      const params = new URLSearchParams();
      if (query.plaats) params.set("plaats", query.plaats);
      if (query.postcode) params.set("postcode", query.postcode.replace(/\s+/g, "").toUpperCase());
      if (query.naam) params.set("naam", query.naam);
      if (![...params.keys()].length) throw new KvkError("Geef een plaats, postcode of naam op om in de KVK te zoeken.");
      params.set("type", "hoofdvestiging");
      params.set("resultatenPerPagina", "100");

      const refs = new Map<string, SourceRef>();
      let searched = 0;
      for (let page = 1; page <= 100 && refs.size < limit; page++) {
        params.set("pagina", String(page));
        const { status, body } = await get(`/v2/zoeken?${params}`);
        if (status === 404) break; // KVK answers 404 when nothing matches
        if (status !== 200) throw new KvkError(`KVK Zoeken gaf status ${status}.`, status);
        const parsed = SearchResponse.safeParse(body);
        if (!parsed.success) throw new KvkError("KVK Zoeken gaf een antwoord in een onbekend formaat.");
        searched += parsed.data.resultaten.length;
        for (const r of parsed.data.resultaten) {
          if (refs.size >= limit) break;
          if (!/^[0-9]{8}$/.test(r.kvkNummer) || refs.has(r.kvkNummer)) continue;
          refs.set(r.kvkNummer, {
            externalId: r.kvkNummer,
            identifiers: [{ kind: "kvk", value: r.kvkNummer }],
            label: r.naam ?? r.kvkNummer,
          });
        }
        if (!parsed.data.volgende) break;
      }
      return { refs: [...refs.values()], searched };
    },

    async fetch(ref): Promise<SourceRecord | null> {
      const path = `/v1/basisprofielen/${encodeURIComponent(ref.externalId)}`;
      const { status, body } = await get(path);
      if (status === 404) return null;
      if (status !== 200) throw new KvkError(`KVK Basisprofiel gaf status ${status}.`, status);
      const parsed = BasisprofielResponse.safeParse(body);
      if (!parsed.success) return { sourceUrl: `${baseUrl}${path}`, raw: body, facts: { name: "" } };
      return { sourceUrl: `${baseUrl}${path}`, raw: body, facts: factsFromBasisprofiel(parsed.data) };
    },
  };
}
