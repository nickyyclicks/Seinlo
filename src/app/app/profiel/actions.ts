"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";

export type TeamState = { error?: string };

export async function createInvite(): Promise<TeamState> {
  const { agency, role } = await getSession();
  if (!agency || role !== "owner") return { error: "Alleen de eigenaar kan collega’s uitnodigen." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_agency_invite", { p_agency: agency.id });
  if (error) {
    if (error.message.includes("seat_limit_reached")) return { error: "Alle plekken in je abonnement zijn bezet." };
    return { error: "De uitnodiging kon niet gemaakt worden. Probeer het opnieuw." };
  }
  revalidatePath("/app/profiel");
  return {};
}

export async function revokeInvite(fd: FormData) {
  const supabase = await createClient();
  await supabase.from("agency_invites").delete().eq("id", String(fd.get("id")));
  revalidatePath("/app/profiel");
}

export async function removeMember(fd: FormData) {
  const { agency } = await getSession();
  if (!agency) return;
  const supabase = await createClient();
  await supabase.from("agency_members").delete().eq("agency_id", agency.id).eq("user_id", String(fd.get("user_id")));
  revalidatePath("/app/profiel");
}
