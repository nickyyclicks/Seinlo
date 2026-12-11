import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROFILE_COLUMNS, profileFromRow, type AgencyProfile } from "@/lib/agency-profile";
import { PLANS } from "@/lib/plans";
import { createAdminClient } from "@/lib/supabase/admin";
import { amsterdamToday } from "@/lib/dashboard";
import { METHOD_VERSION, scoreLead, type FeedbackBySignal, type ScoreCompany, type ScoreSignal } from "./score";

// Scores every company with open signals for each onboarded agency, stores every score (also the
// ones that did not make it, so the method can be checked later) and puts the best on the agency's
// shortlist for today, within the plan's limits.

export const SHORTLIST_MIN_SCORE = 55;
const DAILY = { freelancer: 5, agency: 25 } as const;

export type ScoringOptions = { agencyId?: string; includeTest?: boolean };

export type AgencyScoringReport = {
  agencyId: string;
  candidates: number;
  scored: number;
  excluded: Record<string, number>;
  shortlisted: number;
  updated: number;
  top: { company: string; score: number; reason: string }[];
};

export type ScoringReport = { runId: number | null; test: boolean; agencies: AgencyScoringReport[]; errors: string[] };

const COMPANY_COLS = "id, name, sbi_codes, main_sbi, employees, province, municipality, website_domain, non_mailing, is_active, is_test";

export async function runScoring(opts: ScoringOptions = {}): Promise<ScoringReport> {
  const db = createAdminClient();
  const test = !!opts.includeTest;
  const report: ScoringReport = { runId: null, test, agencies: [], errors: [] };
  const { data: run, error: runErr } = await db.from("job_runs").insert({ job: "score", is_test: test, stats: { method: METHOD_VERSION } }).select("id").single();
  if (runErr) throw new Error(`Kon de run niet starten: ${runErr.message}`);
  report.runId = run.id as number;

  try {
    let q = db.from("agencies").select(`id, plan, chosen_plan, agency_profiles!inner(${PROFILE_COLUMNS})`).not("agency_profiles.onboarded_at", "is", null);
    if (opts.agencyId) q = q.eq("id", opts.agencyId);
    const { data: agencies, error } = await q;
    if (error) throw new Error(error.message);

    const candidates = await loadCandidates(db, test);
    for (const a of (agencies ?? []) as { id: string; plan: string; chosen_plan: "freelancer" | "agency"; agency_profiles: Record<string, unknown> | Record<string, unknown>[] }[]) {
      try {
        const profile = profileFromRow(Array.isArray(a.agency_profiles) ? a.agency_profiles[0] : a.agency_profiles);
        const plan = a.plan === "agency" ? "agency" : "freelancer"; // a trial gets freelancer limits
        report.agencies.push(await scoreAgency(db, a.id, plan, profile, candidates, test, report.runId));
      } catch (e) {
        report.errors.push(`${a.id}: ${e instanceof Error ? e.message : "onbekende fout"}`);
      }
    }
  } finally {
    await db.from("job_runs").update({
      finished_at: new Date().toISOString(), status: report.errors.length && !report.agencies.length ? "failed" : "succeeded",
      stats: { method: METHOD_VERSION, agencies: report.agencies.map((r) => ({ agencyId: r.agencyId, scored: r.scored, shortlisted: r.shortlisted, updated: r.updated, excluded: r.excluded })) }, error: report.errors[0] ?? null,
    }).eq("id", report.runId);
  }
  return report;
}

type Candidate = { company: ScoreCompany & { is_test: boolean }; signals: ScoreSignal[] };

async function loadCandidates(db: SupabaseClient, test: boolean): Promise<Candidate[]> {
  const nowIso = new Date().toISOString();
  let q = db.from("signals")
    .select(`id, type, summary, confidence, detected_at, last_seen_at, source_name, evidence, expires_at, company:companies!inner(${COMPANY_COLS})`)
    .is("resolved_at", null).eq("is_test", test).limit(5000);
  q = q.or(`expires_at.is.null,expires_at.gt.${nowIso}`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const byCompany = new Map<string, Candidate>();
  for (const r of (data ?? []) as unknown as (Omit<ScoreSignal, "evidence_count"> & { evidence: unknown[]; company: Candidate["company"] })[]) {
    const c = byCompany.get(r.company.id) ?? { company: r.company, signals: [] };
    c.signals.push({
      id: r.id, type: r.type, summary: r.summary, confidence: Number(r.confidence), detected_at: r.detected_at,
      last_seen_at: r.last_seen_at, source_name: r.source_name, evidence_count: Array.isArray(r.evidence) ? r.evidence.length : 0,
    });
    byCompany.set(r.company.id, c);
  }
  return [...byCompany.values()];
}

// Thumbs up/down per signal type, from the agency's latest feedback on each lead.
async function loadFeedback(db: SupabaseClient, agencyId: string): Promise<FeedbackBySignal> {
  const { data } = await db.from("leads").select("feedback, score:lead_scores!leads_score_id_fkey(components)").eq("agency_id", agencyId).not("feedback", "is", null);
  const out: FeedbackBySignal = {};
  for (const l of (data ?? []) as unknown as { feedback: number; score: { components: { signals?: { type: ScoreSignal["type"] }[] } } | null }[]) {
    for (const t of new Set((l.score?.components.signals ?? []).map((s) => s.type))) {
      const f = (out[t] ??= { up: 0, down: 0 });
      if (l.feedback > 0) f.up++; else f.down++;
    }
  }
  return out;
}

async function scoreAgency(db: SupabaseClient, agencyId: string, plan: "freelancer" | "agency", profile: AgencyProfile, candidates: Candidate[], test: boolean, runId: number | null): Promise<AgencyScoringReport> {
  const now = new Date();
  const feedback = await loadFeedback(db, agencyId);
  const rep: AgencyScoringReport = { agencyId, candidates: candidates.length, scored: 0, excluded: {}, shortlisted: 0, updated: 0, top: [] };

  // Only companies inside the agency's area are scored and stored; the rest would be excluded anyway.
  const inArea = candidates.filter((c) => profile.whole_country || (c.company.province && (profile.provinces as string[]).includes(c.company.province)));
  rep.excluded["buiten werkgebied"] = candidates.length - inArea.length;

  const scored: { c: Candidate; scoreId: string; score: number; reason: string; signalIds: string[] }[] = [];
  for (const c of inArea) {
    const r = scoreLead({ agency: profile, company: c.company, signals: c.signals, feedback, now });
    const { data, error } = await db.from("lead_scores").insert({
      agency_id: agencyId, company_id: c.company.id, score: r.score, method_version: METHOD_VERSION,
      components: { parts: r.parts, signals: r.signals }, signal_ids: r.signals.map((s) => s.id),
      explanation: r.explanation, excluded_reason: r.excluded, run_id: runId, is_test: test,
    }).select("id").single();
    if (error) throw new Error(error.message);
    rep.scored++;
    if (r.excluded) { rep.excluded[r.excluded] = (rep.excluded[r.excluded] ?? 0) + 1; continue; }
    scored.push({ c, scoreId: data.id as string, score: r.score, reason: r.reason, signalIds: r.signals.map((s) => s.id) });
  }
  scored.sort((a, b) => b.score - a.score);
  rep.top = scored.slice(0, 10).map((s) => ({ company: s.c.company.name, score: s.score, reason: s.reason }));
  if (test) return rep; // test data never becomes a lead

  // Shortlist: new leads within today's and this month's limit; existing leads get the new score.
  const today = amsterdamToday();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [{ count: todayCount }, { count: monthCount }, { data: existing }] = await Promise.all([
    db.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("shortlisted_on", today),
    db.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).gte("created_at", monthStart),
    db.from("leads").select("id, company_id, status, signal_ids").eq("agency_id", agencyId).in("company_id", scored.map((s) => s.c.company.id)),
  ]);
  const monthly = PLANS.find((p) => p.id === plan)!.limits.leadsPerMonth;
  let room = Math.max(0, Math.min(DAILY[plan] - (todayCount ?? 0), monthly - (monthCount ?? 0)));
  const known = new Map(((existing ?? []) as { id: string; company_id: string; status: string; signal_ids: string[] }[]).map((l) => [l.company_id, l]));

  for (const s of scored) {
    const lead = known.get(s.c.company.id);
    if (lead) {
      // A lead that is still "new" and has a signal it did not have before comes back on today's list.
      const fresh = lead.status === "new" && s.signalIds.some((id) => !lead.signal_ids.includes(id)) && s.score >= SHORTLIST_MIN_SCORE && room > 0;
      await db.from("leads").update({ score: s.score, reason: s.reason, signal_ids: s.signalIds, score_id: s.scoreId, ...(fresh ? { shortlisted_on: today } : {}) }).eq("id", lead.id);
      rep.updated++;
      if (fresh) { room--; rep.shortlisted++; }
      continue;
    }
    if (s.score < SHORTLIST_MIN_SCORE || room <= 0) continue;
    const { error } = await db.from("leads").insert({ agency_id: agencyId, company_id: s.c.company.id, score: s.score, reason: s.reason, signal_ids: s.signalIds, score_id: s.scoreId, shortlisted_on: today });
    if (error) throw new Error(error.message);
    room--; rep.shortlisted++;
  }
  return rep;
}
