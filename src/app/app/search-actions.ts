"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { claimSearch, runSearch } from "@/lib/discovery/run";

// "Zoek nieuwe bedrijven". The search takes a few minutes, so it runs on the server after this answer
// is sent; the Vandaag screen checks every few seconds until the new companies are there.
export async function startSearch(): Promise<{ ok: boolean; message?: string }> {
  const { user, agency } = await getSession();
  if (!agency) return { ok: false, message: "Je account hoort nog niet bij een bureau." };
  const db = await createClient();
  const { data: profile } = await db.from("agency_profiles").select("onboarded_at").eq("agency_id", agency.id).maybeSingle();
  if (!profile?.onboarded_at) return { ok: false, message: "Vul eerst je bureauprofiel in, dan weet Seinlo waar het naar moet zoeken." };

  const claimed = await claimSearch(agency.id, user.id);
  if (!claimed.ok) return { ok: false, message: claimed.message };
  after(() => runSearch(claimed.runId, agency.id));
  revalidatePath("/app");
  return { ok: true };
}
