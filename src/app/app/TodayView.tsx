import Link from "next/link";
import type { AgencyProfile } from "@/lib/agency-profile";
import { SearchSentence } from "@/components/SearchSentence";
import { SignalBadge, type SignalType } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import { euros, type PipelineCounts, type TodayLead } from "@/lib/dashboard";
import type { SearchState } from "@/lib/discovery/status";
import { TodayLeads } from "./TodayLeads";
import { SearchControl } from "./SearchControl";

// What each signal means, in the words an agency owner would use.
const SIGNALS: { type: SignalType; text: string }[] = [
  { type: "job", text: "Zoekt een marketeer of social media medewerker. Uitbesteden kan sneller zijn." },
  { type: "speed", text: "Heeft een website die traag is, niet werkt op de telefoon of geen beveiligde verbinding heeft." },
  { type: "seo", text: "Is slecht vindbaar in Google: geen omschrijving, geen hoofdkop of geen sitemap." },
  { type: "grow", text: "Opent een nieuwe vestiging, neemt mensen aan of verhuist." },
  { type: "tender", text: "Een gemeente of instelling die marketingwerk uitbesteedt." },
];


type Props = {
  date: string; greeting: string; firstName: string; justOnboarded: boolean;
  leads: TodayLead[]; pipeline: PipelineCounts; region: string; profile: AgencyProfile;
  search: SearchState; perSearch: number;
};

const foundOn = (iso: string) =>
  new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "Europe/Amsterdam" }).format(new Date(iso));

// The Vandaag screen. All numbers come from the page; with no data it shows zeros and an explanation.
export function TodayView({ date, greeting, firstName, justOnboarded, leads, pipeline, region, profile, search, perSearch }: Props) {
  const top = leads[0];
  return (
    <div className="sn-today">
      <div className="sn-today__main">
        <header className="sn-today__head">
          <p className="sn-body sn-muted">{date}</p>
          <h1 className="sn-display-l">{greeting}{firstName ? `, ${firstName}` : ""}</h1>
        </header>
        {justOnboarded && <p className="sn-notice sn-notice--ok" role="status">Je bureauprofiel is opgeslagen. Druk op de knop hieronder, dan zoekt Seinlo je eerste bedrijven.</p>}

        <section className="sn-pulse sn-today__pulse" aria-label="Nieuwe bedrijven">
          <svg className="sn-today__shapes" viewBox="0 0 132 132" aria-hidden="true">
            <rect className="job" x="6" y="6" width="50" height="50" rx="12" />
            <circle className="seo" cx="66" cy="66" r="12" />
            <path className="grow" d="M126 6 A26 26 0 0 0 126 58 Z" />
            <path className="speed" d="M4 128 L4 76 A52 52 0 0 1 56 128 Z" />
            <path className="tender" d="M76 76 L128 76 A52 52 0 0 1 76 128 Z" />
          </svg>
          <p className="sn-pulse__big">{leads.length}</p>
          <p className="sn-today__pulse-text">
            {leads.length === 1 ? "nieuw bedrijf" : "nieuwe bedrijven"}
            {region ? ` in ${region}` : ""}
            {search.lastFound ? `, gevonden op ${foundOn(search.lastFound.finishedAt)}.` : "."}
          </p>
          <SearchControl state={search} perSearch={perSearch} />
        </section>

        <section className="sn-stack sn-stack--s" aria-labelledby="h-leads">
          <div className="sn-section"><h2 id="h-leads" className="sn-section__title">Bedrijven van deze week</h2><Link href="/app/leads" className="sn-link sn-body-s">Alle leads</Link></div>
          {leads.length > 0 ? (
            <TodayLeads leads={leads} />
          ) : (
            <div className="sn-today__waiting">
              <p className="sn-body sn-muted">Elk bedrijf krijgt een score, een reden in gewone taal en een eerste bericht dat je kunt aanpassen. Seinlo let op deze signalen:</p>
              <ul className="sn-list sn-today__signals">
                {SIGNALS.map((s) => (
                  <li key={s.type} className="sn-row sn-today__signal">
                    <span className="sn-today__badge"><SignalBadge type={s.type} /></span>
                    <span className="sn-body-s">{s.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="sn-stack sn-stack--s" aria-labelledby="h-pipe">
          <div className="sn-section"><h2 id="h-pipe" className="sn-section__title">Je pijplijn</h2><Link href="/app/pijplijn" className="sn-link sn-body-s">Open pijplijn</Link></div>
          <div className="sn-stats">
            <Stat dot="signal" label="Nieuw" value={String(pipeline.new)} />
            <Stat dot="sun" label="Benaderd" value={String(pipeline.contacted)} />
            <Stat dot="rose" label="Gesprek" value={String(pipeline.meeting)} />
            <Stat dot="mint" label="Gewonnen" value={euros(pipeline.wonCents)} note={`${pipeline.won} ${pipeline.won === 1 ? "klant" : "klanten"}`} />
          </div>
        </section>
      </div>

      <aside className="sn-today__rail" aria-label="Je zoekopdracht">
        {top && (
          <article className="sn-lead">
            <div className="sn-lead__top">
              <div>
                <p className="sn-body-s sn-muted">Beste lead van deze week</p>
                <h2 className="sn-lead__name"><Link href={`/app/leads/${top.id}`} className="sn-board__link">{top.name}</Link></h2>
                {top.place && <p className="sn-lead__place">{top.place}</p>}
              </div>
              <Strength score={top.score} hot />
            </div>
            {top.signals.length > 0 && <div className="sn-chips">{top.signals.map((s) => <SignalBadge key={s} type={s} />)}</div>}
            <p className="sn-lead__why">{top.reason}</p>
          </article>
        )}
        <section className="sn-today__search-card" aria-labelledby="h-search">
          <h2 id="h-search" className="sn-section__title">Hier zoekt Seinlo naar</h2>
          <SearchSentence profile={profile} className="sn-today__search" />
          <Link href="/app/welkom" className="sn-btn sn-btn--secondary sn-btn--small">Profiel aanpassen</Link>
        </section>
      </aside>
    </div>
  );
}

function Stat({ dot, label, value, note }: { dot: string; label: string; value: string; note?: string }) {
  return (
    <div className="sn-stat">
      <span className="sn-stat__label"><span className={`sn-dot${dot === "signal" ? "" : ` sn-dot--${dot}`}`} aria-hidden="true" />{label}</span>
      <span className="sn-stat__value">{value}</span>
      {note && <span className="sn-stat__note">{note}</span>}
    </div>
  );
}
