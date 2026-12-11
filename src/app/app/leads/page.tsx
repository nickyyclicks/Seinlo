import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { listLeads } from "@/lib/leads";
import { applyFilters, parseFilters } from "@/lib/leads-shared";
import { LeadsView, PAGE_SIZE } from "./LeadsView";

export const metadata = { title: "Leads | Seinlo" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, agency } = await getSession();
  if (!agency) redirect("/app");
  const params = await searchParams;
  const filters = parseFilters(params);
  const limit = Math.min(2000, Math.max(PAGE_SIZE, Number(params.toon) || PAGE_SIZE));
  const db = await createClient();
  const [all, { count }] = await Promise.all([
    listLeads(db, agency.id),
    db.from("agency_members").select("user_id", { count: "exact", head: true }).eq("agency_id", agency.id),
  ]);
  const shown = applyFilters(all, filters, user?.id ?? null);
  return <LeadsView all={all} shown={shown} filters={filters} limit={limit} team={(count ?? 1) > 1} />;
}
