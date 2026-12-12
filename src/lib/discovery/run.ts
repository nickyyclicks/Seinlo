import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROFILE_COLUMNS, profileFromRow, type AgencyProfile } from "@/lib/agency-profile";
import { findAddress } from "@/lib/data/pdok";
import { validateFacts } from "@/lib/data/facts";
import { findCandidates, SearchError, type FoundCandidate } from "@/lib/ai/find-companies";
import { sectorGroup } from "@/lib/scoring/dictionaries";
import { addLeads, scoreCompanies } from "@/lib/scoring/engine";
import { runSignalDetection } from "@/lib/signals/engine";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS } from "@/lib/plans";
import { checkCompany, type CheckRejection } from "./check";
import { readCompany } from "./read-company";
import { readCompanySite } from "./site";

// "Zoek nieuwe bedrijven": one search for one agency, started by a click (once a week per agency).
//
// 1. Claude Haiku searches the web for about 40 company websites that fit the agency's profile.
// 2. Seinlo reads each website itself and keeps only real, contactable companies in the agency's
//    area (KVK number and an address PDOK knows; no clear eenmanszaak; no "geen acquisitie").
// 3. The website check finds the signals (vacancy, slow site, findability, growth).
// 4. The scoring picks the best companies with a signal: 10 (Freelancer, trial) or 15 (Bureau) new leads.
// Only those companies and the ones that passed the check are stored; rejected websites are kept for
// 90 days as a web address and a reason only, so they are not suggested again.

const CANDIDATES = 40;
const SKIP_DAYS = 90;

export type StartResult = { ok: true; runId: string } | { ok: false; message: string };

export async function claimSearch(agencyId: string, userId: string): Promise<StartResult> {
  const db = createAdminClient();
  const { data, error } = await db.rpc("claim_discovery_run", { p_agency: agencyId, p_user: userId });
  if (error) return { ok: false, message: "Het zoeken kon niet starten. Probeer het zo nog eens." };
  const r = data as { ok: boolean; run_id?: string; reason?: string; next_at?: string };
  if (r.ok && r.run_id) return { ok: true, runId: r.run_id };
  if (r.reason === "running") return { ok: false, message: "Seinlo zoekt al voor je bureau. Het resultaat verschijnt hier vanzelf." };
  if (r.reason === "weekly" && r.next_at) {
    const when = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" }).format(new Date(r.next_at));
    return { ok: false, message: `Je hebt deze week al gezocht. Vanaf ${when} kun je weer zoeken.` };
  }
  if (r.reason === "tries") return { ok: false, message: "Je hebt deze week al drie keer gezocht zonder resultaat. Pas je profiel aan, dan kun je volgende week weer zoeken." };
  return { ok: false, message: "Het zoeken kon niet starten." };
}

type Stats = {
  candidates: number; checked: number; passed: number; rejected: Partial<Record<CheckRejection | "al bekend" | "niet benaderen" | "ongeldige gegevens", number>>;
  searches: number; inputTokens: number; outputTokens: number; leads: number;
};

export async function runSearch(runId: string, agencyId: string): Promise<void> {
  const db = createAdminClient();
  const stats: Stats = { candidates: 0, checked: 0, passed: 0, rejected: {}, searches: 0, inputTokens: 0, outputTokens: 0, leads: 0 };
  try {
    const { data: agency, error } = await db.from("agencies").select(`name, plan, agency_profiles(${PROFILE_COLUMNS})`).eq("id", agencyId).single();
    if (error || !agency) throw new Error("Bureau niet gevonden.");
    const row = agency.agency_profiles as unknown as Record<string, unknown> | Record<string, unknown>[] | null;
    const profile = profileFromRow(Array.isArray(row) ? row[0] ?? null : row);
    // A trial gets the Freelancer number.
    const limit = PLANS.find((p) => p.id === (agency.plan === "agency" ? "agency" : "freelancer"))!.limits.leadsPerSearch;

    const exclude = await knownDomains(db, agencyId);
    const found = await findCandidates({ profile, agencyName: String(agency.name), want: CANDIDATES, exclude: [...exclude] });
    Object.assign(stats, { searches: found.searches, inputTokens: found.inputTokens, outputTokens: found.outputTokens, candidates: found.candidates.length });

    const companyIds = await checkCandidates(db, found.candidates.filter((c) => !exclude.has(c.domain)), profile, limit * 2, stats);
    if (companyIds.length) await runSignalDetection({ companyIds, force: true, limit: companyIds.length });
    const scored = await scoreCompanies(db, agencyId, profile, companyIds);
    const leads = await addLeads(db, agencyId, scored, limit, runId);
    stats.leads = leads.length;

    await db.from("discovery_runs").update({
      status: leads.length ? "succeeded" : "empty", finished_at: new Date().toISOString(), leads_added: leads.length, stats,
    }).eq("id", runId);
  } catch (e) {
    const message = e instanceof SearchError ? e.message : "Er ging iets mis bij het zoeken. Probeer het later opnieuw.";
    console.error("discovery run failed", runId, e);
    await db.from("discovery_runs").update({ status: "failed", finished_at: new Date().toISOString(), stats, error: message }).eq("id", runId);
  }
}

// Websites not to suggest again: this agency's leads, companies that asked not to be contacted, and
// websites that failed the check in the last 90 days.
async function knownDomains(db: SupabaseClient, agencyId: string): Promise<Set<string>> {
  const since = new Date(Date.now() - SKIP_DAYS * 864e5).toISOString();
  const [leads, blocked, skipped] = await Promise.all([
    db.from("leads").select("company:companies(website_domain)").eq("agency_id", agencyId).limit(2000),
    db.from("companies").select("website_domain").eq("do_not_contact", true).not("website_domain", "is", null).limit(2000),
    db.from("discovery_skipped_domains").select("domain").gte("checked_at", since).limit(5000),
  ]);
  const out = new Set<string>();
  for (const r of (leads.data ?? []) as unknown as { company: { website_domain: string | null } | null }[]) if (r.company?.website_domain) out.add(r.company.website_domain);
  for (const r of (blocked.data ?? []) as { website_domain: string }[]) out.add(r.website_domain);
  for (const r of (skipped.data ?? []) as { domain: string }[]) out.add(r.domain);
  return out;
}

const SITE_ERRORS: Record<string, CheckRejection> = { robots: "website vraagt geen bots", unreachable: "website niet bereikbaar", not_html: "website niet bereikbaar" };

async function checkCandidates(db: SupabaseClient, candidates: FoundCandidate[], profile: AgencyProfile, enough: number, stats: Stats): Promise<string[]> {
  const ids: string[] = [];
  // remember = false for problems that may be gone tomorrow (a website or PDOK that did not answer):
  // those candidates may be suggested again in a later search.
  const reject = async (domain: string, reason: CheckRejection | "niet benaderen", remember = true) => {
    stats.rejected[reason] = (stats.rejected[reason] ?? 0) + 1;
    if (remember) await db.from("discovery_skipped_domains").upsert({ domain, reason, checked_at: new Date().toISOString() });
  };
  const area = { provinces: profile.provinces as string[], wholeCountry: profile.whole_country };

  // Three websites at a time; stop once there are enough companies to choose the leads from.
  for (let i = 0; i < candidates.length && ids.length < enough; i += 3) {
    await Promise.all(candidates.slice(i, i + 3).map(async (c) => {
      stats.checked++;
      // A company that asked Seinlo not to contact it is never checked again.
      const { data: known } = await db.from("company_identifiers").select("company:companies(do_not_contact)").eq("kind", "domain").eq("value", c.domain).limit(1).maybeSingle();
      if ((known?.company as unknown as { do_not_contact: boolean } | null)?.do_not_contact) return reject(c.domain, "niet benaderen");

      const site = await readCompanySite(c.domain);
      if (!site.ok) return reject(c.domain, SITE_ERRORS[site.reason], site.reason !== "unreachable");
      const reading = readCompany(site.pages, c.name);
      // Notes whether PDOK itself failed, so "address not found" is only remembered when PDOK really answered.
      let pdokDown = false;
      const pdokFetch: typeof fetch = async (input, init) => {
        try { const res = await fetch(input, init); if (!res.ok) pdokDown = true; return res; }
        catch (e) { pdokDown = true; throw e; }
      };
      const result = await checkCompany(c.domain, reading, area, (p, n) => findAddress(p, n, pdokFetch));
      if (!result.ok) return reject(c.domain, result.reason, !(result.reason === "adres niet gevonden bij PDOK" && pdokDown));

      if (!result.facts.sectors?.length && c.sector) result.facts.sectors = [c.sector];
      if (result.facts.sectors?.length) result.facts.sector_group = sectorGroup(result.facts.sectors) ?? undefined;
      const checked = validateFacts(result.facts);
      if (!checked.ok) { stats.rejected["ongeldige gegevens"] = (stats.rejected["ongeldige gegevens"] ?? 0) + 1; return; }

      const checkedAt = new Date().toISOString();
      const { data, error } = await db.rpc("record_company_facts", {
        p_source: "website", p_run: null, p_kind: "website", p_source_url: site.finalUrl, p_facts: checked.facts,
        p_raw: { foundVia: "websearch", kvkShownOn: result.evidence.kvkUrl, addressShownOn: result.evidence.addressUrl, legalFormShownOn: result.evidence.legalFormUrl, checkedAt },
        p_is_test: false,
      });
      if (error) { stats.rejected["al bekend"] = (stats.rejected["al bekend"] ?? 0) + 1; return; }
      const companyId = (data as { company_id: string }).company_id;
      // What the website says about the company, with the page for each fact. Facts only, no assessment.
      await db.from("company_snapshots").insert({
        company_id: companyId, kind: "profile", source_url: site.finalUrl, source_id: "website",
        data: { ...reading.profile, legalForm: reading.legalForm, pagesRead: site.pages.map((p) => p.url), checkedAt },
      });
      stats.passed++;
      ids.push(companyId);
    }).map((p) => p.catch((e) => { console.error("discovery check failed", e); })));
  }
  return ids;
}
