import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { marketResults, ownResults, type MarketRow, type Outcome } from "@/lib/insights/stats";
import { ResultsView } from "./ResultsView";

export const metadata = { title: "Resultaten | Seinlo" };

export default async function ResultsPage() {
  const { agency } = await getSession();
  if (!agency) redirect("/app");
  const db = await createClient();
  const [{ data: outcomes }, { data: market }, { data: votes }, { data: profile }] = await Promise.all([
    db.from("lead_outcomes")
      .select("outcome, decided_at, deal_value_cents, lost_reason, signal_types, sector, size_band, score_band, had_audit, audit_viewed, days_to_decision")
      .eq("agency_id", agency.id).limit(20000),
    db.rpc("market_insights"),
    db.from("leads").select("feedback, feedback_reason").eq("agency_id", agency.id).not("feedback", "is", null).limit(20000),
    db.from("agency_profiles").select("share_insights").eq("agency_id", agency.id).maybeSingle(),
  ]);
  const fb = (votes ?? []) as { feedback: 1 | -1; feedback_reason: string | null }[];
  const reasons = new Map<string, number>();
  for (const v of fb) if (v.feedback === -1 && v.feedback_reason) reasons.set(v.feedback_reason, (reasons.get(v.feedback_reason) ?? 0) + 1);
  return (
    <ResultsView
      own={ownResults((outcomes ?? []) as Outcome[])}
      market={marketResults((market ?? []) as MarketRow[])}
      feedback={{ up: fb.filter((v) => v.feedback === 1).length, down: fb.filter((v) => v.feedback === -1).length, reasons: [...reasons].sort((a, b) => b[1] - a[1]) }}
      sharing={profile?.share_insights !== false}
    />
  );
}
