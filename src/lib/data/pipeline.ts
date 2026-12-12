// The ingestion pipeline: runs one data source end to end without knowing which source it is.
// Search, skip companies read recently, read details, validate, add the place (PDOK), and store
// (deduplication and history happen in the database, in one transaction per company).
//
// Pure code: the database and the place lookup are passed in (see ingest.ts for the real ones), so
// the pipeline can be tested on its own. When a source or PDOK is unavailable the run reports it and
// stores what it can; companies already stored are never touched by a failed run.
import { validateFacts, type CompanyFacts, type IdentifierKind } from "./facts";
import type { DataSource } from "./source";

export type IngestOptions = {
  // Most companies to read details for in this run. Hard cap 500.
  maxFetches?: number;
  // Companies read from this source within this many days are skipped.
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
  placed: number;
  unplaced: number;
  rejected: { ref: string; reason: string }[];
  errors: string[];
  estimatedCostEur: number;
};

export type IngestStore = {
  startRun(sourceId: string, isTest: boolean, query: unknown): Promise<number>;
  finishRun(runId: number, report: IngestReport, failed: boolean, query: unknown): Promise<void>;
  // "kind:value" of the identifiers whose company was read from this source within `days` days.
  recentlyFetched(sourceId: string, identifiers: { kind: IdentifierKind; value: string }[], days: number): Promise<Set<string>>;
  record(args: { source: string; runId: number; kind: string; sourceUrl: string; facts: CompanyFacts; raw: unknown; isTest: boolean }): Promise<{ created: boolean; changed_fields: number }>;
};

// Adds city, municipality and province when the source did not give them. Returns {} when unknown.
export type PlaceLookup = (facts: CompanyFacts) => Promise<Partial<CompanyFacts>>;

export async function runPipeline<Q>(source: DataSource<Q>, query: Q, store: IngestStore, place: PlaceLookup, opts: IngestOptions = {}): Promise<IngestReport> {
  const maxFetches = Math.min(Math.max(opts.maxFetches ?? 25, 1), 500);
  const refreshDays = opts.refreshDays ?? 30;
  const report: IngestReport = {
    runId: null, source: source.id, test: source.isTest, searched: 0, found: 0, skippedFresh: 0, fetched: 0, notFound: 0,
    created: 0, updated: 0, unchanged: 0, changedFields: 0, placed: 0, unplaced: 0, rejected: [], errors: [], estimatedCostEur: 0,
  };
  report.runId = await store.startRun(source.id, source.isTest, query);

  try {
    // Search for more than we read, so recently read companies can be skipped.
    const { refs, searched } = await source.discover(query, maxFetches * 4);
    report.searched = searched;
    report.found = refs.length;
    const fresh = await store.recentlyFetched(source.id, refs.flatMap((r) => r.identifiers), refreshDays);

    for (const ref of refs) {
      if (report.fetched >= maxFetches) break;
      if (ref.identifiers.some((i) => fresh.has(`${i.kind}:${i.value}`))) { report.skippedFresh++; continue; }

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
      if ("reason" in checked) { report.rejected.push({ ref: ref.externalId, reason: checked.reason }); continue; }
      const facts: CompanyFacts = { ...checked.facts };
      if (!facts.province || !facts.municipality) {
        const extra = await place(facts).catch(() => ({}));
        for (const [k, v] of Object.entries(extra)) if (v != null && (facts as Record<string, unknown>)[k] == null) (facts as Record<string, unknown>)[k] = v;
      }
      if (facts.province) report.placed++; else report.unplaced++;

      try {
        const r = await store.record({ source: source.id, runId: report.runId, kind: source.snapshotKind, sourceUrl: record.sourceUrl, facts, raw: record.raw, isTest: source.isTest });
        if (r.created) report.created++;
        else if (r.changed_fields > 0) report.updated++;
        else report.unchanged++;
        report.changedFields += r.changed_fields;
      } catch (e) {
        report.rejected.push({ ref: ref.externalId, reason: `Database: ${e instanceof Error ? e.message : "onbekende fout"}` });
      }
    }
  } catch (e) {
    report.errors.push(e instanceof Error ? e.message : "onbekende fout");
  }

  report.rejected = report.rejected.slice(0, 50);
  const failed = report.errors.length > 0 && report.created + report.updated + report.unchanged === 0;
  await store.finishRun(report.runId, report, failed, query);
  return report;
}
