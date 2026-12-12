"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { validLogo } from "@/lib/audit/brand";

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

export type StyleState = { error?: string; saved?: boolean };

// The writing style Seinlo follows when it drafts outreach: a few words about the tone, the
// default je or u, and an optional example of something the user wrote themselves.
export async function saveWritingStyle(_prev: StyleState, fd: FormData): Promise<StyleState> {
  const { agency } = await getSession();
  if (!agency) return { error: "Je account hoort nog niet bij een bureau." };
  const tone = String(fd.get("tone") ?? "").trim();
  const sample = String(fd.get("writing_sample") ?? "").trim();
  const formality = fd.get("default_formality") === "u" ? "u" : "je";
  if (tone.length > 500) return { error: "Houd de omschrijving van je toon onder de 500 tekens." };
  if (sample.length > 3000) return { error: "Het schrijfvoorbeeld mag maximaal 3000 tekens zijn." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("agency_profiles")
    .update({ tone: tone || null, writing_sample: sample || null, default_formality: formality })
    .eq("agency_id", agency.id);
  if (error) return { error: "Opslaan lukte niet. Probeer het opnieuw." };
  revalidatePath("/app/profiel");
  return { saved: true };
}

export type BrandState = { error?: string; saved?: boolean };

// The agency's own house style for website checks: logo, colour and contact details.
export async function saveBranding(_prev: BrandState, fd: FormData): Promise<BrandState> {
  const { agency } = await getSession();
  if (!agency) return { error: "Je account hoort nog niet bij een bureau." };
  const color = String(fd.get("brand_color") ?? "").trim();
  const email = String(fd.get("contact_email") ?? "").trim();
  const phone = String(fd.get("contact_phone") ?? "").trim();
  const website = String(fd.get("website") ?? "").trim();
  const logo = String(fd.get("logo_data") ?? "");
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) return { error: "Kies een geldige kleur." };
  if (email && (email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return { error: "Dat e-mailadres lijkt niet te kloppen." };
  if (phone.length > 40 || (phone && !/^[0-9+()\s-]{6,40}$/.test(phone))) return { error: "Dat telefoonnummer lijkt niet te kloppen." };
  if (website.length > 300) return { error: "Het webadres is te lang." };
  if (logo && logo !== "keep" && !validLogo(logo)) return { error: "Het logo moet een PNG, JPG of WebP van maximaal 300 kB zijn." };
  const update: Record<string, string | null> = { brand_color: color || null, contact_email: email || null, contact_phone: phone || null, website: website || null };
  if (logo !== "keep") update.logo_data = logo || null;
  const supabase = await createClient();
  const { error } = await supabase.from("agency_profiles").update(update).eq("agency_id", agency.id);
  if (error) return { error: "Opslaan lukte niet. Probeer het opnieuw." };
  revalidatePath("/app/profiel");
  return { saved: true };
}

// Whether the agency counts (anonymously) in the shared insights.
export async function saveSharing(share: boolean): Promise<{ ok: boolean }> {
  const { agency } = await getSession();
  if (!agency) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("agency_profiles").update({ share_insights: share === true }).eq("agency_id", agency.id);
  revalidatePath("/app/profiel");
  revalidatePath("/app/resultaten");
  return { ok: !error };
}
