import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { provinceFromPdok, validateFacts, type CompanyFacts } from "./facts";
import type { DataSource } from "./source";

// Runs one data source end to end: search, skip companies fetched recently, fetch details,
// validate, add the province, and store through record_company_facts (deduplication and history
// happen in the database, in one transaction per company). Every run is logged in job_runs.

export type IngestOptions = {
  // Most companies to fetch details for in this run (paid calls at KVK). Hard cap 500.
  maxFetches?: number;
  // Companies fetched from this source within this many days are skipped.
  refreshDays?: number;
};

export type IngestReport = {
  runId: number | null;
  source: string;
  test: boolean;
  searched: number;
  found: number;
  skippedFresh: number;
  fetched: number;
  notFound: number;
  created: number;
  updated: number;
  unchanged: number;
  changedFields: number;
  rejected: { ref: string; reason: string }[];
  errors: string[];
  estimatedCostEur: number;
};

export async function runIngestion<Q>(source: DataSource<Q>, query: Q, opts: IngestOptions = {}): Promise<IngestReport> {
  const db = createAdminClient();
  const maxFetches = Math.min(Math.max(opts.maxFetches ?? 25, 1), 500);
  const refreshDays = opts.refreshDays ?? 30;
  const report: IngestReport = {
    runId: null, source: source.id, test: source.isTest, searched: 0, found: 0, skippedFresh: 0, fetched: 0, notFound: 0,
    created: 0, updated: 0, unchanged: 0, changedFields: 0, rejected: [], errors: [], estimatedCostEur: 0,
  };

  const { data: run, error: runErr } = await db.from("job_runs")
    .insert({ job: `ingest:${source.id}`, source_id: source.id, is_test: source.isTest, stats: { query } })
    .select("id").single();
  if (runErr) throw new Error(`Kon de run niet starten: ${runErr.message}`);
  report.runId = run.id as number;

  try {
    // Search for more than we fetch, so recently fetched companies can be skipped.
    const { refs, searched } = await source.discover(query, maxFetches * 4);
    report.searched = searched;
    report.found = refs.length;
    const fresh = await recentlyFetched(db, source.id, refs.flatMap((r) => r.identifiers.filter((i) => i.kind === "kvk").map((i) => i.value)), refreshDays);

    for (const ref of refs) {
      if (report.fetched >= maxFetches) break;
      if (ref.identifiers.some((i) => i.kind === "kvk" && fresh.has(i.value))) { report.skippedFresh++; continue; }

      let record;
      try {
        record = await source.fetch(ref);
      } catch (e) {
        report.errors.push(`${ref.externalId}: ${e instanceof Error ? e.message : "onbekende fout"}`);
        if (report.errors.length >= 5) break; // stop early when the source keeps failing
        continue;
      } finally {
        report.fetched++;
        report.estimatedCostEur = Math.round(report.fetched * source.costPerFetch * 100) / 100;
      }
      if (!record) { report.notFound++; continue; }

      const checked = validateFacts(record.facts);
      if (!checked.ok) { report.rejected.push({ ref: ref.externalId, reason: checked.reason }); continue; }
      const facts: CompanyFacts = { ...checked.facts };
      if (facts.postcode && !facts.province) Object.assign(facts, await placeOf(db, facts.postcode));

      const { data, error } = await db.rpc("record_company_facts", {
        p_source: source.id, p_run: report.runId, p_kind: source.snapshotKind, p_source_url: record.sourceUrl,
        p_facts: facts, p_raw: record.raw, p_is_test: source.isTest,
      });
      if (error) { report.rejected.push({ ref: ref.externalId, reason: `Database: ${error.message}` }); continue; }
      const r = data as { created: boolean; changed_fields: number };
      if (r.created) report.created++;
      else if (r.changed_fields > 0) report.updated++;
      else report.unchanged++;
      report.changedFields += r.changed_fields;
    }
  } catch (e) {
    report.errors.push(e instanceof Error ? e.message : "onbekende fout");
  }

  report.rejected = report.rejected.slice(0, 50);
  const failed = report.errors.length > 0 && report.created + report.updated + report.unchanged === 0;
  await db.from("job_runs").update({
    finished_at: new Date().toISOString(), status: failed ? "failed" : "succeeded",
    stats: { query, ...report, runId: undefined }, error: report.errors[0] ?? null,
  }).eq("id", report.runId);
  await db.from("data_sources").update({ last_run_at: new Date().toISOString() }).eq("id", source.id);
  return report;
}

// KVK numbers fetched from this source within the last `days` days.
async function recentlyFetched(db: SupabaseClient, sourceId: string, kvkNumbers: string[], days: number) {
  const fresh = new Set<string>();
  if (!kvkNumbers.length || days <= 0) return fresh;
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  for (let i = 0; i < kvkNumbers.length; i += 200) {
    const chunk = kvkNumbers.slice(i, i + 200);
    const { data } = await db.from("companies")
      .select("kvk_number, company_snapshots!inner(source_id, last_seen_at)")
      .in("kvk_number", chunk)
      .eq("company_snapshots.source_id", sourceId)
      .gte("company_snapshots.last_seen_at", since);
    for (const row of data ?? []) if (row.kvk_number) fresh.add(row.kvk_number as string);
  }
  return fresh;
}

// City, municipality and province for a postcode, from the cache or PDOK (free government service).
async function placeOf(db: SupabaseClient, postcode: string): Promise<Partial<CompanyFacts>> {
  const { data: cached } = await db.from("postcode_areas").select("city, municipality, province").eq("postcode", postcode).maybeSingle();
  if (cached) return clean({ municipality: cached.municipality, province: provinceFromPdok(cached.province) });
  try {
    const url = `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${encodeURIComponent(postcode)}&fq=type:postcode&fl=postcode,woonplaatsnaam,gemeentenaam,provincienaam&rows=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return {};
    const doc = (await res.json())?.response?.docs?.[0];
    if (!doc || doc.postcode !== postcode) return {};
    await db.from("postcode_areas").upsert({ postcode, city: doc.woonplaatsnaam ?? null, municipality: doc.gemeentenaam ?? null, province: doc.provincienaam ?? null });
    return clean({ municipality: doc.gemeentenaam ?? null, province: provinceFromPdok(doc.provincienaam) });
  } catch {
    return {}; // the province is filled in on a later run
  }
}

const clean = (o: Partial<CompanyFacts>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Partial<CompanyFacts>;
