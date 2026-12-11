import Link from "next/link";
import { redirect } from "next/navigation";
import { PROFILE_COLUMNS, profileFromRow } from "@/lib/agency-profile";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { SearchSentence } from "@/components/SearchSentence";
import { SignalBadge, type SignalType } from "@/components/SignalBadge";

// What each signal means, in the words an agency owner would use.
const SIGNALS: { type: SignalType; text: string }[] = [
  { type: "new", text: "Net ingeschreven bij de KVK en nog zonder goede website of vindbaarheid." },
  { type: "job", text: "Zoekt een marketeer of social media medewerker. Uitbesteden kan sneller zijn." },
  { type: "speed", text: "Heeft een website die traag laadt of slecht werkt op de telefoon." },
  { type: "grow", text: "Opent een nieuwe vestiging, neemt mensen aan of verhuist." },
  { type: "tender", text: "Een gemeente of instelling die marketingwerk uitbesteedt." },
];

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

  return (
    <>
      <header className="sn-today__head">
        <p className="sn-body sn-muted">{date}</p>
        <h1 className="sn-display-l">{greeting}{firstName ? `, ${firstName}` : ""}</h1>
      </header>
      {justOnboarded && <p className="sn-notice sn-notice--ok" role="status">Je bureauprofiel is opgeslagen. Hieronder zie je waar Seinlo voor je naar zoekt.</p>}

      <section className="sn-pulse sn-today__pulse" aria-labelledby="h-search">
        <svg className="sn-today__shapes" viewBox="0 0 132 132" aria-hidden="true">
          <circle className="new" cx="30" cy="30" r="26" />
          <rect className="job" x="74" y="6" width="50" height="50" rx="12" />
          <path className="speed" d="M4 128 L4 76 A52 52 0 0 1 56 128 Z" />
          <path className="grow" d="M100 74 A26 26 0 0 0 100 126 Z" />
          <path className="tender" d="M104 100 L128 100 A24 24 0 0 1 104 124 Z" />
        </svg>
        <h2 id="h-search" className="sn-pulse__kicker">Hier zoekt Seinlo elke ochtend naar</h2>
        <SearchSentence profile={profile} className="sn-today__search" />
        <Link href="/app/welkom" className="sn-btn sn-btn--secondary sn-btn--small sn-today__edit">Profiel aanpassen</Link>
      </section>

      <section className="sn-today__waiting" aria-labelledby="h-leads">
        <div className="sn-stack sn-stack--s">
          <h2 id="h-leads" className="sn-section__title">Nog geen leads</h2>
          <p className="sn-body sn-muted">
            Zodra Seinlo een bedrijf vindt dat bij je past, staat het hier, met de reden erbij en een eerste bericht dat je kunt aanpassen. Seinlo let op deze signalen:
          </p>
        </div>
        <ul className="sn-list sn-today__signals">
          {SIGNALS.map((s) => (
            <li key={s.type} className="sn-row sn-today__signal">
              <span className="sn-today__badge"><SignalBadge type={s.type} /></span>
              <span className="sn-body-s">{s.text}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function now() {
  const d = new Date();
  const tz = "Europe/Amsterdam";
  const hour = Number(new Intl.DateTimeFormat("nl-NL", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(d));
  const greeting = hour < 6 ? "Goedenacht" : hour < 12 ? "Goedemorgen" : hour < 18 ? "Goedemiddag" : "Goedenavond";
  const date = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(d);
  return { greeting, date: date.charAt(0).toUpperCase() + date.slice(1) };
}
