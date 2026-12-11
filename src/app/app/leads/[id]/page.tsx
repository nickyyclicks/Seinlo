import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getLeadDetail } from "@/lib/leads";
import { getLatestDraft } from "@/lib/outreach/store";
import { LeadProfile } from "./LeadProfile";

export const metadata = { title: "Lead | Seinlo" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { user, agency } = await getSession();
  if (!agency) redirect("/app");
  const db = await createClient();
  const [detail, draft, { data: profile }] = await Promise.all([
    getLeadDetail(db, agency.id, id),
    getLatestDraft(db, agency.id, id).catch(() => null),
    db.from("agency_profiles").select("default_formality").eq("agency_id", agency.id).maybeSingle(),
  ]);
  if (!detail) notFound();
  const formality = profile?.default_formality === "u" ? "u" : "je";
  return <LeadProfile d={detail} userId={user?.id ?? null} draft={draft} defaultFormality={formality} />;
}
