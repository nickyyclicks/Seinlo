import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditResult } from "./build";

export type AuditListItem = {
  id: string;
  token: string;
  url: string;
  companyName: string | null;
  leadId: string | null;
  createdAt: string;
  mobileScore: number | null;
  views: number;
  lastViewedAt: string | null;
};

type Row = { id: string; public_token: string; url: string; company_name: string | null; lead_id: string | null; created_at: string; results: Partial<AuditResult> | null };

// The agency's checks with how often each was opened. Screenshots are never loaded here.
export async function listAudits(db: SupabaseClient, agencyId: string, opts: { leadId?: string; limit?: number } = {}): Promise<AuditListItem[]> {
  let q = db.from("audits").select("id, public_token, url, company_name, lead_id, created_at, results->scores").eq("agency_id", agencyId)
    .order("created_at", { ascending: false }).limit(opts.limit ?? 100);
  if (opts.leadId) q = q.eq("lead_id", opts.leadId);
  const { data } = await q;
  const rows = (data ?? []) as unknown as (Omit<Row, "results"> & { scores: AuditResult["scores"] | null })[];
  if (!rows.length) return [];
  const { data: views } = await db.from("audit_views").select("audit_id, viewed_at").in("audit_id", rows.map((r) => r.id)).order("viewed_at", { ascending: false }).limit(5000);
  const stats = new Map<string, { n: number; last: string }>();
  for (const v of (views ?? []) as { audit_id: string; viewed_at: string }[]) {
    const s = stats.get(v.audit_id);
    if (s) s.n++;
    else stats.set(v.audit_id, { n: 1, last: v.viewed_at });
  }
  return rows.map((r) => ({
    id: r.id, token: r.public_token, url: r.url, companyName: r.company_name, leadId: r.lead_id, createdAt: r.created_at,
    mobileScore: r.scores?.mobile ?? null, views: stats.get(r.id)?.n ?? 0, lastViewedAt: stats.get(r.id)?.last ?? null,
  }));
}

export const hostOf = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
};
