import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SignalBadge, type SignalType } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import { Pricing } from "@/components/Pricing";

const SIGNALS: { type: SignalType; text: string }[] = [
  { type: "new", text: "Net ingeschreven bij de KVK. Ze hebben een logo, een website en klanten nodig." },
  { type: "job", text: "Wie een marketeer zoekt, zoekt vaak ook hulp van buiten." },
  { type: "speed", text: "Trage, kapotte of verouderde websites, elk met een concrete reden om te bellen." },
  { type: "grow", text: "Nieuwe vestigingen, investeringen en uitbreiding in het nieuws." },
  { type: "tender", text: "Marketing-, ontwerp- en webopdrachten op TenderNed." },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="sn-wrap sn-hero">
          <div className="sn-split">
            <div>
              <h1 className="sn-display-xl">Je volgende klant gaf vandaag een signaal.</h1>
              <p className="sn-body sn-muted" style={{ marginTop: "var(--space-5)", fontSize: 19, lineHeight: "29px" }}>
                Seinlo kijkt elke dag naar Nederlandse bedrijven en vertelt je welke nu marketinghulp nodig hebben,
                waarom, en wat je als eerste zegt.
              </p>
              <div className="sn-hero__actions">
                <Link href="/aanmelden" className="sn-btn sn-btn--primary">Probeer 14 dagen gratis</Link>
                <a href="#check" className="sn-btn sn-btn--secondary">Check één website</a>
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
                    <h2 className="sn-lead__name">Fysio Noorderplantsoen</h2>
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

        <section id="signalen" className="sn-wrap sn-site-section">
          <div className="sn-split sn-split--top">
            <div className="sn-stack">
              <h2 className="sn-display-l">Vijf signalen dat een bedrijf je nodig heeft</h2>
              <p className="sn-body sn-muted">
                Seinlo onthoudt hoe bedrijven veranderen. Zo zie je kansen die één losse AI-vraag nooit vindt.
              </p>
            </div>
            <div className="sn-card sn-card--plain-list">
              {SIGNALS.map((s) => (
                <div key={s.type} className="sn-signal-row">
                  <SignalBadge type={s.type} />
                  <p className="sn-body">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="check" className="sn-site-section sn-site-section--sun">
          <div className="sn-wrap sn-split">
            <div className="sn-stack">
              <h2 className="sn-display-l">Stuur een websitecheck in plaats van een verkooppraatje.</h2>
              <p className="sn-body">
                Elke lead krijgt een kort rapport over de eigen website, in jouw logo en kleuren. Je ziet wanneer ze het
                openen, dus je weet wanneer je moet bellen.
              </p>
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

        <section id="prijzen" className="sn-wrap sn-site-section">
          <div className="sn-stack">
            <h2 className="sn-display-l">Eén nieuwe klant betaalt een jaar</h2>
            <p className="sn-body sn-muted">14 dagen gratis. Jaarabonnementen krijgen 2 maanden cadeau.</p>
            <Pricing />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
