"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuditError, runAudit } from "@/lib/audit/run";
import { getLeadDetail } from "@/lib/leads";
import { PLANS } from "@/lib/plans";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type CreateResult = { ok: true; id: string; token: string } | { ok: false; message: string };

const Id = z.string().uuid();
const PER_USER_PER_DAY = 30;

// Runs a real website check and saves it. Either for a typed address, or for a lead (then the
// company's own website is used and the check is linked to the lead).
export async function createAudit(input: { url?: string; leadId?: string }): Promise<CreateResult> {
  const fail = (message: string): CreateResult => ({ ok: false, message });
  const { user, agency } = await getSession();
  if (!agency) return fail("Je account hoort nog niet bij een bureau.");
  const db = await createClient();

  let url = (input.url ?? "").trim();
  let companyName: string | null = null;
  let leadId: string | null = null;
  if (input.leadId) {
    if (!Id.safeParse(input.leadId).success) return fail("Deze lead bestaat niet.");
    const detail = await getLeadDetail(db, agency.id, input.leadId);
    if (!detail) return fail("Deze lead bestaat niet.");
    if (detail.company.nonMailing) return fail("Dit bedrijf wil geen ongevraagde reclame. Seinlo maakt hier geen websitecheck voor.");
    if (!detail.company.website) return fail("Van dit bedrijf is geen website bekend.");
    url = detail.company.website;
    companyName = detail.company.name;
    leadId = detail.lead.id;
  }
  if (!url) return fail("Vul het webadres in dat je wilt laten controleren.");
  if (url.length > 300) return fail("Dat webadres is te lang.");

  // Limits: the plan's monthly number of checks for the agency, and a daily cap per person.
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const dayStart = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const plan = agency.plan === "agency" ? "agency" : "freelancer"; // a trial gets freelancer limits
  const monthly = PLANS.find((p) => p.id === plan)?.limits.auditsPerMonth ?? null;
  const [{ count: thisMonth }, { count: today }] = await Promise.all([
    db.from("audits").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).gte("created_at", monthStart),
    db.from("audits").select("id", { count: "exact", head: true }).eq("agency_id", agency.id).eq("created_by", user.id).gte("created_at", dayStart),
  ]);
  if (monthly != null && (thisMonth ?? 0) >= monthly) return fail(`Je hebt deze maand al ${monthly} websitechecks gemaakt, het maximum van je abonnement.`);
  if ((today ?? 0) >= PER_USER_PER_DAY) return fail("Je hebt vandaag al veel websitechecks gemaakt. Probeer het morgen opnieuw.");

  let run;
  try {
    run = await runAudit(url);
  } catch (e) {
    if (e instanceof AuditError) return fail(e.message);
    console.error("audit failed", e);
    return fail("De websitecheck lukte niet. Probeer het zo nog eens.");
  }

  const { data, error } = await db
    .from("audits")
    .insert({
      agency_id: agency.id,
      lead_id: leadId,
      url: run.result.finalUrl.slice(0, 500),
      company_name: companyName,
      results: run.result,
      quick_wins: run.result.recommendations,
      screenshots: run.screenshots,
      created_by: user.id,
    })
    .select("id, public_token")
    .single();
  if (error || !data) {
    console.error("audit insert failed", error);
    return fail("De websitecheck kon niet bewaard worden. Probeer het opnieuw.");
  }
  revalidatePath("/app/websitechecks");
  if (leadId) revalidatePath(`/app/leads/${leadId}`);
  return { ok: true, id: data.id as string, token: data.public_token as string };
}

export async function deleteAudit(id: string): Promise<{ ok: boolean }> {
  if (!Id.safeParse(id).success) return { ok: false };
  const { agency } = await getSession();
  if (!agency) return { ok: false };
  const db = await createClient();
  const { data } = await db.from("audits").delete().eq("id", id).eq("agency_id", agency.id).select("lead_id").maybeSingle();
  revalidatePath("/app/websitechecks");
  if (data?.lead_id) revalidatePath(`/app/leads/${data.lead_id}`);
  return { ok: !!data };
}
