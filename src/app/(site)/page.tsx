import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { SignalBadge, SIGNAL_LABELS, type SignalType } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import { CtaBlock } from "@/components/CtaBlock";

const SIGNALS: { type: SignalType; text: string; block: string }[] = [
  { type: "job", text: "Wie een marketeer zoekt, zoekt vaak ook hulp van buiten.", block: "mint" },
  { type: "speed", text: "Trage, kapotte of verouderde websites, elk met een concrete reden om te bellen.", block: "sun" },
  { type: "seo", text: "Websites die Google slecht begrijpt: geen omschrijving, geen hoofdkop, geen sitemap.", block: "beacon" },
  { type: "grow", text: "Nieuwe vestigingen, investeringen en uitbreiding in het nieuws.", block: "rose" },
  { type: "tender", text: "Marketing-, ontwerp- en webopdrachten op TenderNed.", block: "sky" },
];

function More({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="sn-more">
      {children} <ArrowRight aria-hidden="true" />
    </Link>
  );
}

export default function HomePage() {
  return (
    <>
      {/* Hero: unchanged */}
      <section className="sn-wrap sn-hero">
        <div className="sn-split">
          <div>
            <h1 className="sn-display-xl">Je volgende klant gaf vandaag een signaal.</h1>
            <p className="sn-lead-text sn-muted" style={{ marginTop: "var(--space-5)" }}>
              Seinlo zoekt elke week Nederlandse bedrijven en vertelt je welke nu marketinghulp nodig hebben,
              waarom, en wat je als eerste zegt.
            </p>
            <div className="sn-hero__actions">
              <Link href="/aanmelden" className="sn-btn sn-btn--primary">Probeer 14 dagen gratis</Link>
              <Link href="/websitecheck" className="sn-btn sn-btn--secondary">Check één website</Link>
            </div>
            <p className="sn-body-s sn-muted">Geen creditcard nodig. Betalen met iDEAL of kaart.</p>
          </div>
          <div className="sn-hero__art">
            <svg className="sn-hero__shapes" viewBox="0 0 560 460" preserveAspectRatio="xMaxYMid meet" aria-hidden="true">
              <path className="a" d="M490 0 A130 130 0 0 0 490 260 Z" />
              <path className="b" d="M490 170 A110 110 0 0 1 600 280 L600 440 Q600 460 580 460 L490 460 Z" />
              <path className="c" d="M0 280 A60 60 0 0 1 0 400 Z" />
              <path className="d" d="M0 30 L26 30 L0 80 Z" />
              <circle className="e" cx="560" cy="50" r="22" />
            </svg>
            <article className="sn-lead">
              <div className="sn-lead__top">
                <div>
                  <p className="sn-label sn-muted">Voorbeeld</p>
                  <h2 className="sn-lead__name">Fysio Noorder&shy;plantsoen</h2>
                  <p className="sn-lead__place">Groningen, fysiotherapie</p>
                </div>
                <Strength score={87} />
              </div>
              <div><SignalBadge type="grow" /></div>
              <p className="sn-lead__why">Tweede praktijk geopend in Helpman. De website toont er nog maar één.</p>
            </article>
          </div>
        </div>
      </section>

      {/* Three steps, each its own colour block */}
      <section className="sn-wrap sn-site-section" style={{ paddingTop: 0 }}>
        <div className="sn-intro">
          <p className="sn-kicker">Elke week</p>
          <h2 className="sn-display-l">Van signaal naar gesprek in drie stappen</h2>
          <p className="sn-body sn-muted">Geen uren zoeken meer. Seinlo doet het speurwerk, jij voert het gesprek.</p>
        </div>
        <div className="sn-features">
          <article className="sn-feature sn-block--signal">
            <span className="sn-feature__num">1</span>
            <h3 className="sn-feature__title">Seinlo ziet het signaal</h3>
            <p className="sn-body sn-muted">Vacatures, websiteproblemen, slechte vindbaarheid, groei en aanbestedingen in jouw regio.</p>
            <div className="sn-feature__mock" aria-hidden="true">
              <div className="sn-chips">
                <SignalBadge type="job" />
                <SignalBadge type="speed" />
              </div>
              <p className="sn-body-s sn-muted">2 signalen bij Bakkerij Korenschoof</p>
            </div>
          </article>
          <article className="sn-feature sn-block--beacon">
            <span className="sn-feature__num">2</span>
            <h3 className="sn-feature__title">Je ziet waarom</h3>
            <p className="sn-body sn-muted">Een score van 0 tot 100, een reden in gewone taal en een link naar het bewijs.</p>
            <div className="sn-feature__mock" aria-hidden="true">
              <div className="sn-lead__top">
                <p className="sn-title">Bakkerij Korenschoof</p>
                <Strength score={92} hot />
              </div>
              <p className="sn-body-s">Zoekt een marketeer, site laadt 9,1 seconden op mobiel.</p>
            </div>
          </article>
          <article className="sn-feature sn-block--mint">
            <span className="sn-feature__num">3</span>
            <h3 className="sn-feature__title">Jij begint het gesprek</h3>
            <p className="sn-body sn-muted">Een persoonlijk eerste bericht in het Nederlands, met je of u. Jij verstuurt het zelf.</p>
            <div className="sn-feature__mock" aria-hidden="true">
              <p className="sn-body-s">Hoi Anouk, ik zag dat Korenschoof een marketeer zoekt. Jullie site laadt op mobiel in zo’n 9 seconden…</p>
            </div>
          </article>
        </div>
        <p style={{ textAlign: "center", marginTop: "var(--space-4)" }}>
          <More href="/hoe-het-werkt">Zo werkt Seinlo</More>
        </p>
      </section>

      {/* Memory: the big brand moment */}
      <section className="sn-wrap">
        <div className="sn-block sn-block--surface">
          <div className="sn-split">
            <div className="sn-stack">
              <p className="sn-kicker">Het verschil met een chatbot</p>
              <p className="sn-statement">Seinlo onthoudt hoe bedrijven veranderen.</p>
              <p className="sn-lead-text sn-muted">
                Eén AI-vraag geeft een momentopname. Seinlo bewaart elke week een foto van websites en bedrijfsgegevens, en
                ziet zo kansen die je anders mist.
              </p>
              <More href="/signalen">Bekijk alle signalen</More>
            </div>
            <div className="sn-block sn-block--signal" style={{ padding: "var(--space-5)" }}>
              <p className="sn-label sn-muted" style={{ marginBottom: "var(--space-3)" }}>Voorbeeld: tijdlijn van een bedrijf</p>
              <ol className="sn-timeline">
                <li className="sn-timeline__item">
                  <span className="sn-timeline__dot" />
                  <div><span className="sn-timeline__when">Maart</span><p className="sn-timeline__what">Eerste vestiging geopend</p></div>
                </li>
                <li className="sn-timeline__item sn-timeline__item--change">
                  <span className="sn-timeline__dot" />
                  <div><span className="sn-timeline__when">September</span><p className="sn-timeline__what">Tweede vestiging verschijnt op de website</p></div>
                </li>
                <li className="sn-timeline__item sn-timeline__item--now">
                  <span className="sn-timeline__dot" />
                  <div><span className="sn-timeline__when">Vandaag</span><p className="sn-timeline__what">Website toont nog steeds één vestiging</p></div>
                </li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* Five signals */}
      <section className="sn-wrap sn-site-section">
        <div className="sn-intro">
          <p className="sn-kicker">Wat Seinlo volgt</p>
          <h2 className="sn-display-l">Vijf signalen dat een bedrijf je nodig heeft</h2>
        </div>
        <div className="sn-features">
          {SIGNALS.map((s) => (
            <article key={s.type} className={`sn-feature sn-block--${s.block}`}>
              <div><SignalBadge type={s.type} /></div>
              <h3 className="sn-feature__title">{SIGNAL_LABELS[s.type]}</h3>
              <p className="sn-body sn-muted">{s.text}</p>
            </article>
          ))}
          <article className="sn-feature sn-block--surface">
            <h3 className="sn-feature__title">Elk signaal met bron</h3>
            <p className="sn-body sn-muted">Je ziet altijd waar een signaal vandaan komt: de website zelf, een vacature, een aanbesteding of het adressenregister van de overheid.</p>
            <More href="/signalen">Meer over signalen</More>
          </article>
        </div>
      </section>

      {/* Website check band */}
      <section id="check" className="sn-site-section sn-site-section--sun">
        <div className="sn-wrap sn-split">
          <div className="sn-stack">
            <h2 className="sn-display-l">Stuur een websitecheck in plaats van een verkooppraatje.</h2>
            <p className="sn-body">
              Elke lead krijgt een kort rapport over de eigen website, in jouw logo en kleuren. Je ziet wanneer ze het
              openen, dus je weet wanneer je moet bellen.
            </p>
            <div><Link href="/websitecheck" className="sn-btn sn-btn--secondary">Zo werkt de websitecheck</Link></div>
          </div>
          <div className="sn-card">
            <p className="sn-body-s sn-muted">Voorbeeld: korenschoof.nl, vandaag gecheckt</p>
            <div className="sn-kv"><span>Laadtijd op mobiel</span><span className="sn-kv__bad">9,1 sec</span></div>
            <div className="sn-kv"><span>Pagina’s met SEO-titel</span><span className="sn-kv__bad">0 van 8</span></div>
            <div className="sn-kv"><span>Beveiligde verbinding</span><span className="sn-kv__good">In orde</span></div>
            <div className="sn-kv"><span>Geopend door de klant</span><span className="sn-kv__info">2 keer</span></div>
          </div>
        </div>
      </section>

      {/* Learns from everyone + responsible */}
      <section className="sn-wrap sn-site-section">
        <div className="sn-features sn-features--2">
          <article className="sn-feature sn-block--rose" style={{ padding: "var(--space-6)" }}>
            <p className="sn-kicker" style={{ color: "var(--rose-ink)" }}>Win-inzichten</p>
            <h2 className="sn-heading">Slimmer met elk bureau dat meedoet</h2>
            <p className="sn-body sn-muted">
              Markeer leads als gewonnen of verloren. Seinlo leert welke signalen echt klanten opleveren, anoniem en
              gebundeld over alle bureaus, en scoort je leads daarop.
            </p>
          </article>
          <article className="sn-feature sn-block--mint" style={{ padding: "var(--space-6)" }}>
            <p className="sn-kicker" style={{ color: "var(--mint-ink)" }}>Verantwoord</p>
            <h2 className="sn-heading">Behulpzaam, nooit spam</h2>
            <ul className="sn-checks">
              <li><Check aria-hidden="true" />Alleen openbare bedrijfsgegevens, geen persoonsprofielen</li>
              <li><Check aria-hidden="true" />Geen massamail en geen LinkedIn-automatisering</li>
              <li><Check aria-hidden="true" />Gehost in de EU, elk gegeven met bron</li>
            </ul>
            <More href="/verantwoord">Hoe we met data omgaan</More>
          </article>
        </div>
      </section>

      <CtaBlock />
      <div style={{ height: "var(--space-8)" }} />
    </>
  );
}
