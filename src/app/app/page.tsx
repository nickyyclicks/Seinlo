import { redirect } from "next/navigation";
import { PROFILE_COLUMNS, profileFromRow } from "@/lib/agency-profile";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { joinNl } from "@/components/SearchSentence";
import { pipelineCounts, todaysLeads } from "@/lib/dashboard";
import { TodayView } from "./TodayView";


export default async function TodayPage({ searchParams }: { searchParams: Promise<{ welkom?: string }> }) {
  const { fullName, agency } = await getSession();
  const firstName = fullName.includes("@") ? "" : fullName.split(" ")[0];

  // New agencies first tell Seinlo what they offer; lead discovery needs that profile.
  const supabase = await createClient();
  const { data } = agency
    ? await supabase.from("agency_profiles").select(PROFILE_COLUMNS).eq("agency_id", agency.id).maybeSingle()
    : { data: null };
  const profile = profileFromRow(data as Record<string, unknown> | null);
  if (agency && !profile.onboarded_at) redirect("/app/welkom");
  const justOnboarded = (await searchParams).welkom === "1";
  const { greeting, date } = now();

  const [leads, pipeline] = agency
    ? await Promise.all([todaysLeads(supabase, agency.id), pipelineCounts(supabase, agency.id)])
    : [[], { new: 0, contacted: 0, meeting: 0, won: 0, wonCents: 0 }];
  const region = profile.whole_country ? "heel Nederland" : joinNl(profile.provinces);

  return <TodayView {...{ date, greeting, firstName, justOnboarded, leads, pipeline, region, profile }} />;
}

function now() {
  const d = new Date();
  const tz = "Europe/Amsterdam";
  const hour = Number(new Intl.DateTimeFormat("nl-NL", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(d));
  const greeting = hour < 6 ? "Goedenacht" : hour < 12 ? "Goedemorgen" : hour < 18 ? "Goedemiddag" : "Goedenavond";
  const date = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(d);
  return { greeting, date: date.charAt(0).toUpperCase() + date.slice(1) };
}
