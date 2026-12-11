import { PROFILE_COLUMNS, profileFromRow } from "@/lib/agency-profile";
import { hasEnv } from "@/lib/env.server";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Onboarding } from "./Onboarding";

export const metadata = { title: "Je bureauprofiel | Seinlo" };

export default async function WelcomePage() {
  const { agency } = await getSession();
  if (!agency) {
    return <p className="sn-notice sn-notice--error">Je account hoort nog niet bij een bureau. Neem contact met ons op.</p>;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("agency_profiles").select(PROFILE_COLUMNS).eq("agency_id", agency.id).maybeSingle();
  if (error) throw new Error("Je profiel kon niet geladen worden.");
  const profile = profileFromRow(data as Record<string, unknown> | null);

  return <Onboarding agencyName={agency.name} initial={profile} aiAvailable={hasEnv("ANTHROPIC_API_KEY")} />;
}
