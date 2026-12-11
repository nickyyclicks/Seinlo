import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fact } from "./facts";

export type OutreachVersion = { id: string; subject: string; body: string; followUp: string; callScript: string };
export type OutreachDraft = {
  batchId: string;
  createdAt: string;
  editedAt: string | null;
  explanation: string;
  facts: Fact[];
  warnings: string[];
  je: OutreachVersion | null;
  u: OutreachVersion | null;
};

type Row = {
  id: string; batch_id: string | null; formality: "je" | "u"; subject: string | null; body: string; follow_up: string | null; call_script: string | null;
  explanation: string | null; facts: unknown; warnings: unknown; created_at: string; edited_at: string | null;
};

const COLUMNS = "id, batch_id, formality, subject, body, follow_up, call_script, explanation, facts, warnings, created_at, edited_at";

export function draftFromRows(rows: Row[]): OutreachDraft | null {
  if (!rows.length) return null;
  const first = rows[0];
  const version = (f: "je" | "u"): OutreachVersion | null => {
    const r = rows.find((x) => x.formality === f);
    return r ? { id: r.id, subject: r.subject ?? "", body: r.body, followUp: r.follow_up ?? "", callScript: r.call_script ?? "" } : null;
  };
  const edited = rows.map((r) => r.edited_at).filter(Boolean).sort().at(-1) ?? null;
  return {
    batchId: first.batch_id ?? first.id,
    createdAt: first.created_at,
    editedAt: edited,
    explanation: first.explanation ?? "",
    facts: Array.isArray(first.facts) ? (first.facts as Fact[]) : [],
    warnings: Array.isArray(first.warnings) ? (first.warnings as string[]) : [],
    je: version("je"),
    u: version("u"),
  };
}

// The most recent draft for a lead (both the je and the u row of that batch).
export async function getLatestDraft(db: SupabaseClient, agencyId: string, leadId: string): Promise<OutreachDraft | null> {
  const { data: last } = await db
    .from("messages").select("batch_id").eq("agency_id", agencyId).eq("lead_id", leadId).not("batch_id", "is", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!last?.batch_id) return null;
  const { data } = await db.from("messages").select(COLUMNS).eq("agency_id", agencyId).eq("batch_id", last.batch_id);
  return draftFromRows((data ?? []) as Row[]);
}

export { COLUMNS as MESSAGE_COLUMNS };
export type { Row as MessageRow };
