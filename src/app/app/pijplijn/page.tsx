import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { listLeads } from "@/lib/leads";
import { PipelineView } from "./PipelineView";

export const metadata = { title: "Pijplijn | Seinlo" };

export default async function PipelinePage() {
  const { agency } = await getSession();
  if (!agency) redirect("/app");
  return <PipelineView leads={await listLeads(await createClient(), agency.id)} />;
}
