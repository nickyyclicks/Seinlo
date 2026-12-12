import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { inspectWebsite } from "./inspect";
import { runDetectors } from "./registry";
import type { CompanyForSignals, FieldChange, WebsiteReport } from "./types";

// Runs signal detection for a batch of companies:
// check the website (at most once per refreshDays), keep the check as a snapshot (history), run every
// detector, then store new findings, refresh repeated ones and close the ones that are gone.

export type DetectionOptions = {
  limit?: number; // companies per run, max 200
  refreshDays?: number; // do not re-check a website more often than this
  companyIds?: string[]; // only these companies (still respecting the refresh rule unless force)
  force?: boolean;
  includeTest?: boolean; // also test companies (fictional data)
};

export type DetectionReport = {
  runId: number | null;
  checked: number;
  websitesChecked: number;
  websitesUnreachable: number;
  signalsNew: number;
  signalsRefreshed: number;
  signalsClosed: number;
  byType: Record<string, number>;
  errors: string[];
};

const COLUMNS = "id, name, website_domain, size_band, province, municipality, is_test";

export async function runSignalDetection(opts: DetectionOptions = {}): Promise<DetectionReport> {
  const db = createAdminClient();
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 200);
  const refreshDays = opts.refreshDays ?? 7;
  const report: DetectionReport = { runId: null, checked: 0, websitesChecked: 0, websitesUnreachable: 0, signalsNew: 0, signalsRefreshed: 0, signalsClosed: 0, byType: {}, errors: [] };

  const { data: run, error: runErr } = await db.from("job_runs")
    .insert({ job: "signals", source_id: "website", is_test: !!opts.includeTest, stats: { limit, refreshDays } }).select("id").single();
  if (runErr) throw new Error(`Kon de run niet starten: ${runErr.message}`);
  report.runId = run.id as number;

  try {
    const companies = await pickCompanies(db, limit, refreshDays, opts);
    // A few companies at a time: polite to websites, fast enough for a daily run.
    for (let i = 0; i < companies.length; i += 4) {
      await Promise.all(companies.slice(i, i + 4).map((c) => detectOne(db, c, report).catch((e) => {
        report.errors.push(`${c.name}: ${e instanceof Error ? e.message : "onbekende fout"}`);
      })));
    }
    await db.from("data_sources").update({ last_run_at: new Date().toISOString() }).eq("id", "website");
  } finally {
    await db.from("job_runs").update({ finished_at: new Date().toISOString(), status: report.checked > 0 && report.errors.length >= report.checked ? "failed" : "succeeded", stats: report, error: report.errors[0] ?? null }).eq("id", report.runId);
  }
  return report;
}

async function pickCompanies(db: SupabaseClient, limit: number, refreshDays: number, opts: DetectionOptions): Promise<CompanyForSignals[]> {
  let q = db.from("companies").select(COLUMNS).eq("is_active", true).order("last_seen_at", { ascending: false }).limit(limit * 5);
  if (!opts.includeTest) q = q.eq("is_test", false);
  if (opts.companyIds?.length) q = q.in("id", opts.companyIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const list = (data ?? []) as CompanyForSignals[];
  if (opts.force || !list.length) return list.slice(0, limit);
  const since = new Date(Date.now() - refreshDays * 864e5).toISOString();
  const { data: recent } = await db.from("company_snapshots").select("company_id")
    .eq("kind", "website").gte("last_seen_at", since).in("company_id", list.map((c) => c.id));
  const fresh = new Set(((recent ?? []) as { company_id: string }[]).map((r) => r.company_id));
  return list.filter((c) => !fresh.has(c.id)).slice(0, limit);
}

async function detectOne(db: SupabaseClient, company: CompanyForSignals, report: DetectionReport) {
  const now = new Date();
  report.checked++;

  const [{ data: prevSnap }, { data: changes }] = await Promise.all([
    // Only full website checks (they have a domain), not the small facts records the website source adds.
    db.from("company_snapshots").select("id, data, content_hash").eq("company_id", company.id).eq("kind", "website").not("data->>domain", "is", null)
      .order("taken_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("company_field_changes").select("field, old_value, new_value, changed_at, source_id")
      .eq("company_id", company.id).gte("changed_at", new Date(now.getTime() - 365 * 864e5).toISOString()),
  ]);
  const previousWebsite = (prevSnap?.data as WebsiteReport | undefined) ?? null;

  let website: WebsiteReport | null = null;
  if (company.website_domain) {
    website = await inspectWebsite(company.website_domain, { pagespeedKey: process.env.PAGESPEED_API_KEY || undefined, now });
    report.websitesChecked++;
    if (!website.reachable) report.websitesUnreachable++;
    await keepSnapshot(db, company, website, prevSnap as { id: string; content_hash: string | null } | null, report.runId);
    await recordWebsiteFacts(db, company, website, report.runId);
  }

  for (const { detector, result } of runDetectors({ company, website, previousWebsite, fieldChanges: (changes ?? []) as FieldChange[], now })) {
    if (result === "skip") continue;
    if (result === "none") {
      const { data: n } = await db.rpc("close_signals", { p_company: company.id, p_detector: detector.key });
      report.signalsClosed += Number(n ?? 0);
      continue;
    }
    const { data, error } = await db.rpc("record_signal", {
      p_company: company.id, p_type: result.type, p_detector: result.detector, p_version: result.version,
      p_fingerprint: result.fingerprint, p_summary: result.summary, p_source_name: result.sourceName, p_source_url: result.sourceUrl,
      p_evidence: result.evidence, p_confidence: result.confidence, p_metadata: result.metadata,
      p_expires: result.expiresAt ?? null, p_run: report.runId, p_is_test: company.is_test,
    });
    if (error) { report.errors.push(`${company.name} (${detector.key}): ${error.message}`); continue; }
    const r = data as { created: boolean };
    if (r.created) { report.signalsNew++; report.byType[result.type] = (report.byType[result.type] ?? 0) + 1; }
    else report.signalsRefreshed++;
  }
}

// Facts the website states about the company itself go through the same path as every other source,
// with source "website". For now that is only the KVK number a company shows on its own site.
async function recordWebsiteFacts(db: SupabaseClient, company: CompanyForSignals, w: WebsiteReport, runId: number | null) {
  const kvk = w.reachable ? w.home?.kvkNumber : null;
  if (!kvk || !company.website_domain) return;
  const { data: known } = await db.from("company_identifiers").select("value").eq("company_id", company.id).eq("kind", "kvk").maybeSingle();
  if (known) return;
  const url = w.finalUrl ?? `https://${w.domain}/`;
  // A different company on the same site, or a mistake on the page: the database refuses the merge,
  // keeps it as a duplicate candidate, and nothing changes for this company.
  await db.rpc("record_company_facts", {
    p_source: "website", p_run: runId, p_kind: "website", p_source_url: url,
    p_facts: { identifiers: [{ kind: "kvk", value: kvk }], website_domain: company.website_domain },
    p_raw: { kvkNumber: kvk, url, shownOn: "homepage" }, p_is_test: company.is_test,
  });
}

// The website check is kept as a snapshot only when something changed; otherwise the last one is
// marked as seen again. Timing varies per visit, so it is left out of the comparison.
async function keepSnapshot(db: SupabaseClient, company: CompanyForSignals, w: WebsiteReport, prev: { id: string; content_hash: string | null } | null, runId: number | null) {
  const stable: Partial<WebsiteReport> = { ...w };
  delete stable.checkedAt;
  delete stable.responseMs;
  const hash = createHash("md5").update(JSON.stringify(stable)).digest("hex");
  if (prev && prev.content_hash === hash) {
    await db.from("company_snapshots").update({ last_seen_at: new Date().toISOString() }).eq("id", prev.id);
    return;
  }
  await db.from("company_snapshots").insert({
    company_id: company.id, kind: "website", source_url: w.finalUrl ?? `https://${w.domain}/`, content_hash: hash,
    data: w, source_id: "website", run_id: runId, is_test: company.is_test,
  });
}
