import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SignalType } from "@/components/SignalBadge";

// Real numbers for the Vandaag screen and the side navigation. Nothing here is invented:
// with no leads yet every count is 0 and the lists are empty.

export type TodayLead = {
  id: string;
  score: number;
  reason: string;
  name: string;
  place: string;
  signals: SignalType[];
};

export type PipelineCounts = { new: number; contacted: number; meeting: number; won: number; wonCents: number };

const SHOWN_SIGNALS: SignalType[] = ["job", "speed", "grow", "tender"];

export function amsterdamToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date());
}

export async function todaysLeads(db: SupabaseClient, agencyId: string): Promise<TodayLead[]> {
  const { data } = await db
    .from("leads")
    .select("id, score, reason, signal_ids, company:companies(name, municipality, website_domain)")
    .eq("agency_id", agencyId)
    .eq("shortlisted_on", amsterdamToday())
    .order("score", { ascending: false })
    .limit(50);
  const rows = (data ?? []) as unknown as {
    id: string; score: number; reason: string; signal_ids: string[];
    company: { name: string; municipality: string | null; website_domain: string | null } | null;
  }[];
  const ids = [...new Set(rows.flatMap((r) => r.signal_ids))];
  const types = new Map<string, SignalType>();
  if (ids.length) {
    const { data: sig } = await db.from("signals").select("id, type").in("id", ids);
    for (const s of (sig ?? []) as { id: string; type: SignalType }[]) types.set(s.id, s.type);
  }
  return rows
    .filter((r) => r.company)
    .map((r) => ({
      id: r.id,
      score: r.score,
      reason: r.reason,
      name: r.company!.name,
      place: [r.company!.municipality, r.company!.website_domain].filter(Boolean).join(", "),
      signals: [...new Set(r.signal_ids.map((id) => types.get(id)).filter((t): t is SignalType => !!t && SHOWN_SIGNALS.includes(t)))].slice(0, 2),
    }));
}

export async function pipelineCounts(db: SupabaseClient, agencyId: string): Promise<PipelineCounts> {
  const count = async (status: string) => {
    const { count: n } = await db.from("leads").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("status", status);
    return n ?? 0;
  };
  const [n, c, m, w, won] = await Promise.all([
    count("new"), count("contacted"), count("meeting"), count("won"),
    db.from("leads").select("deal_value_cents").eq("agency_id", agencyId).eq("status", "won"),
  ]);
  const wonCents = ((won.data ?? []) as { deal_value_cents: number | null }[]).reduce((sum, r) => sum + (r.deal_value_cents ?? 0), 0);
  return { new: n, contacted: c, meeting: m, won: w, wonCents };
}

export function euros(cents: number) {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);
}
