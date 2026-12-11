import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getLeadDetail } from "@/lib/leads";
import { listAudits } from "@/lib/audit/store";
import { getLatestDraft } from "@/lib/outreach/store";
import { originFromHeaders } from "@/lib/url";
import { LeadProfile } from "./LeadProfile";

export const metadata = { title: "Lead | Seinlo" };
// Writing messages or running a website check can take up to a minute.
export const maxDuration = 120;

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { user, agency } = await getSession();
  if (!agency) redirect("/app");
  const db = await createClient();
  const [detail, draft, audits, { data: profile }] = await Promise.all([
    getLeadDetail(db, agency.id, id),
    getLatestDraft(db, agency.id, id).catch(() => null),
    listAudits(db, agency.id, { leadId: id, limit: 5 }).catch(() => []),
    db.from("agency_profiles").select("default_formality").eq("agency_id", agency.id).maybeSingle(),
  ]);
  if (!detail) notFound();
  const formality = profile?.default_formality === "u" ? "u" : "je";
  const origin = originFromHeaders(await headers());
  return <LeadProfile d={detail} userId={user?.id ?? null} draft={draft} defaultFormality={formality} audits={audits} origin={origin} />;
}
