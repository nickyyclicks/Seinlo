"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { FEEDBACK_REASONS, type FeedbackReason } from "@/lib/leads-shared";

// Thumbs up or down on a lead. Every click is kept (with the score it was given on) so the scoring
// can learn from it; the lead itself keeps the latest value. Pressing the same thumb again clears it.
const Input = z.object({
  leadId: z.string().uuid(),
  value: z.union([z.literal(1), z.literal(-1), z.null()]),
  reason: z.enum(Object.keys(FEEDBACK_REASONS) as [FeedbackReason, ...FeedbackReason[]]).nullable(),
});

// A thumbs down can carry a reason (too small, wrong sector, ...); sending it again with a reason updates it.
export async function setLeadFeedback(leadId: string, value: 1 | -1 | null, reason: FeedbackReason | null = null): Promise<{ ok: boolean; message?: string }> {
  const parsed = Input.safeParse({ leadId, value, reason });
  if (!parsed.success) return { ok: false, message: "Ongeldige invoer." };
  const { agency } = await getSession();
  if (!agency) return { ok: false, message: "Je account hoort nog niet bij een bureau." };

  const db = await createClient();
  const { data: lead } = await db.from("leads").select("id, score_id").eq("id", leadId).eq("agency_id", agency.id).maybeSingle();
  if (!lead) return { ok: false, message: "Deze lead bestaat niet (meer)." };

  const { error: e1 } = await db.from("lead_feedback").insert({ lead_id: lead.id, agency_id: agency.id, value, reason: value === -1 ? reason : null, score_id: lead.score_id });
  const { error: e2 } = await db.from("leads").update({ feedback: value, feedback_reason: value === -1 ? reason : null }).eq("id", lead.id);
  if (e1 || e2) return { ok: false, message: "Opslaan lukte niet. Probeer het zo nog eens." };
  revalidatePath("/app");
  revalidatePath("/app/resultaten");
  return { ok: true };
}
