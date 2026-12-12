import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { provinceFromPdok, type CompanyFacts } from "./facts";
import { placeForPoint, placeForPostcode } from "./pdok";
import { runPipeline, type IngestOptions, type IngestReport, type IngestStore } from "./pipeline";
import type { DataSource } from "./source";

// Runs a data source with the real database (record_company_facts) and PDOK. Every run is logged
// in job_runs. The pipeline itself is in pipeline.ts.

export type { IngestOptions, IngestReport };

export async function runIngestion<Q>(source: DataSource<Q>, query: Q, opts: IngestOptions = {}): Promise<IngestReport> {
  const db = createAdminClient();
  return runPipeline(source, query, supabaseStore(db), (facts) => placeOf(db, facts), opts);
}

function supabaseStore(db: SupabaseClient): IngestStore {
  return {
    async startRun(sourceId, isTest, query) {
      const { data, error } = await db.from("job_runs").insert({ job: `ingest:${sourceId}`, source_id: sourceId, is_test: isTest, stats: { query } }).select("id").single();
      if (error) throw new Error(`Kon de run niet starten: ${error.message}`);
      return data.id as number;
    },
    async finishRun(runId, report, failed, query) {
      await db.from("job_runs").update({
        finished_at: new Date().toISOString(), status: failed ? "failed" : "succeeded",
        stats: { query, ...report, runId: undefined }, error: report.errors[0] ?? null,
      }).eq("id", runId);
      await db.from("data_sources").update({ last_run_at: new Date().toISOString() }).eq("id", report.source);
    },
    async recentlyFetched(sourceId, identifiers, days) {
      const fresh = new Set<string>();
      if (!identifiers.length || days <= 0) return fresh;
      const since = new Date(Date.now() - days * 86_400_000).toISOString();
      const byKind = new Map<string, string[]>();
      for (const i of identifiers) byKind.set(i.kind, [...(byKind.get(i.kind) ?? []), i.value]);
      for (const [kind, values] of byKind) {
        for (let i = 0; i < values.length; i += 200) {
          const { data: ids } = await db.from("company_identifiers").select("value, company_id").eq("kind", kind).in("value", values.slice(i, i + 200));
          const rows = (ids ?? []) as { value: string; company_id: string }[];
          if (!rows.length) continue;
          const { data: snaps } = await db.from("company_snapshots").select("company_id")
            .in("company_id", [...new Set(rows.map((r) => r.company_id))]).eq("source_id", sourceId).gte("last_seen_at", since);
          const seen = new Set(((snaps ?? []) as { company_id: string }[]).map((r) => r.company_id));
          for (const r of rows) if (seen.has(r.company_id)) fresh.add(`${kind}:${r.value}`);
        }
      }
      return fresh;
    },
    async record({ source, runId, kind, sourceUrl, facts, raw, isTest }) {
      const { data, error } = await db.rpc("record_company_facts", {
        p_source: source, p_run: runId, p_kind: kind, p_source_url: sourceUrl, p_facts: facts, p_raw: raw, p_is_test: isTest,
      });
      if (error) throw new Error(error.message);
      return data as { created: boolean; changed_fields: number };
    },
  };
}

// City, municipality and province: from the postcode (cached) or else from the location.
async function placeOf(db: SupabaseClient, facts: CompanyFacts): Promise<Partial<CompanyFacts>> {
  if (facts.postcode) {
    const { data: cached } = await db.from("postcode_areas").select("city, municipality, province").eq("postcode", facts.postcode).maybeSingle();
    if (cached) return clean({ city: cached.city, municipality: cached.municipality, province: provinceFromPdok(cached.province) });
    const p = await placeForPostcode(facts.postcode);
    if (p) {
      await db.from("postcode_areas").upsert({ postcode: facts.postcode, city: p.city ?? null, municipality: p.municipality ?? null, province: p.province ?? null });
      return clean(p);
    }
  }
  if (facts.latitude != null && facts.longitude != null) return clean((await placeForPoint(facts.latitude, facts.longitude)) ?? {});
  return {};
}

const clean = (o: Partial<CompanyFacts>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Partial<CompanyFacts>;
