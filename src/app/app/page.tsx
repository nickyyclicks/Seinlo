import Link from "next/link";
import { redirect } from "next/navigation";
import { PROFILE_COLUMNS, profileFromRow } from "@/lib/agency-profile";
import { formatDate, getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ welkom?: string }> }) {
  const { fullName, agency } = await getSession();
  const firstName = fullName.split(" ")[0];

  // New agencies first tell Seinlo what they offer; lead discovery needs that profile.
  let regions = "";
  if (agency) {
    const supabase = await createClient();
    const { data } = await supabase.from("agency_profiles").select(PROFILE_COLUMNS).eq("agency_id", agency.id).maybeSingle();
    const profile = profileFromRow(data as Record<string, unknown> | null);
    if (!profile.onboarded_at) redirect("/app/welkom");
    regions = profile.whole_country ? "heel Nederland" : profile.provinces.join(", ");
  }
  const justOnboarded = (await searchParams).welkom === "1";

  return (
    <>
      <h1 className="sn-display-l">Goedemorgen{firstName ? `, ${firstName}` : ""}</h1>
      {justOnboarded && <p className="sn-notice sn-notice--ok" role="status">Je bureauprofiel is opgeslagen.</p>}
      <section className="sn-card sn-empty">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sn-empty__art" src="/brand/empty-waiting.svg" alt="" />
        <h2 className="sn-empty__title">Nog geen leads</h2>
        <p className="sn-empty__text">
          Seinlo weet nu wat je aanbiedt{regions ? ` en zoekt in ${regions}` : ""}. Zodra er bedrijven zijn die nu hulp nodig hebben, staan ze hier elke ochtend klaar.
          {agency?.plan === "trial" && ` Je proefperiode loopt tot ${formatDate(agency.trial_ends_at)}.`}
        </p>
        <Link href="/app/welkom" className="sn-btn sn-btn--secondary">Bekijk je bureauprofiel</Link>
      </section>
    </>
  );
}
