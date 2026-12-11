import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getLeadDetail } from "@/lib/leads";
import { LeadProfile } from "./LeadProfile";

export const metadata = { title: "Lead | Seinlo" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { user, agency } = await getSession();
  if (!agency) redirect("/app");
  const detail = await getLeadDetail(await createClient(), agency.id, id);
  if (!detail) notFound();
  return <LeadProfile d={detail} userId={user?.id ?? null} />;
}
