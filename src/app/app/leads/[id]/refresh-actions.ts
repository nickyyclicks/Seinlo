"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PROFILE_COLUMNS, profileFromRow } from "@/lib/agency-profile";
import { getSession, formatDate } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runSignalDetection } from "@/lib/signals/engine";
import { scoreCompanies } from "@/lib/scoring/engine";

// "Controleer opnieuw" on a company page: checks the company's website again for signals and gives the
// lead a new score. At most once a week per company, so websites are not visited more than needed.
const WEEK = 7 * 864e5;

export async function refreshCompany(leadId: string): Promise<{ ok: boolean; message: string }> {
  if (!z.string().uuid().safeParse(leadId).success) return { ok: false, message: "Ongeldige invoer." };
  const { agency } = await getSession();
  if (!agency) return { ok: false, message: "Je account hoort nog niet bij een bureau." };

  const db = await createClient();
  const { data: lead } = await db.from("leads").select("id, company_id, company:companies(do_not_contact, website_domain)").eq("id", leadId).eq("agency_id", agency.id).maybeSingle();
  if (!lead) return { ok: false, message: "Deze lead bestaat niet (meer)." };
  const company = lead.company as unknown as { do_not_contact: boolean; website_domain: string | null } | null;
  if (company?.do_not_contact) return { ok: false, message: "Dit bedrijf wil niet benaderd worden; Seinlo controleert het niet meer." };
  if (!company?.website_domain) return { ok: false, message: "Van dit bedrijf is geen website bekend." };

  const { data: last } = await db.from("company_snapshots").select("last_seen_at").eq("company_id", lead.company_id).eq("kind", "website")
    .not("data->>domain", "is", null).order("last_seen_at", { ascending: false }).limit(1).maybeSingle();
  const lastAt = last?.last_seen_at ? new Date(last.last_seen_at as string).getTime() : 0;
  if (Date.now() - lastAt < WEEK) {
    return { ok: false, message: `De website is op ${formatDate(last!.last_seen_at as string)} gecontroleerd. Vanaf ${formatDate(new Date(lastAt + WEEK).toISOString())} kan het weer.` };
  }

  const { data: row } = await db.from("agency_profiles").select(PROFILE_COLUMNS).eq("agency_id", agency.id).maybeSingle();
  const profile = profileFromRow(row as Record<string, unknown> | null);
  try {
    const report = await runSignalDetection({ companyIds: [lead.company_id as string], force: true, limit: 1 });
    const admin = createAdminClient();
    const [s] = await scoreCompanies(admin, agency.id, profile, [lead.company_id as string]);
    if (s) await admin.from("leads").update({ score: s.score, reason: s.reason, signal_ids: s.signalIds, score_id: s.scoreId }).eq("id", leadId);
    revalidatePath(`/app/leads/${leadId}`);
    const found = report.signalsNew;
    return { ok: true, message: found ? `Gecontroleerd: ${found} ${found === 1 ? "nieuw signaal" : "nieuwe signalen"} gevonden.` : "Gecontroleerd: geen nieuwe signalen." };
  } catch {
    return { ok: false, message: "Controleren lukte niet. Probeer het later opnieuw." };
  }
}
