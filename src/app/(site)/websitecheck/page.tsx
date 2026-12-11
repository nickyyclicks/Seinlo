import Link from "next/link";
import { Check } from "lucide-react";
import { CtaBlock } from "@/components/CtaBlock";

export const metadata = {
  title: "Websitecheck | Seinlo",
  description: "Stuur een prospect een korte check van de eigen website, in jouw logo en kleuren. Behulpzaam in plaats van een verkooppraatje.",
};

export default function WebsiteCheckPage() {
  return (
    <>
      <div className="sn-wrap">
        <header className="sn-pagehead">
          <p className="sn-kicker">Websitecheck</p>
          <h1 className="sn-display-xl">Stuur een check in plaats van een verkooppraatje.</h1>
          <p className="sn-pagehead__lead">
            “We hebben even naar je website gekeken, dit vonden we.” Een kort rapport over de website van je prospect, in
            jouw logo en kleuren. Behulpzaam eerst, verkopen nooit.
          </p>
        </header>
      </div>

      <section className="sn-site-section sn-site-section--sun">
        <div className="sn-wrap sn-split">
          <div className="sn-stack">
            <h2 className="sn-display-l">Wat er in de check staat</h2>
            <ul className="sn-checks">
              <li><Check aria-hidden="true" />Laadtijd op mobiel en computer</li>
              <li><Check aria-hidden="true" />Hoe de site werkt op een telefoon</li>
              <li><Check aria-hidden="true" />SEO-basis: titels en beschrijvingen per pagina</li>
              <li><Check aria-hidden="true" />Beveiligde verbinding (https)</li>
              <li><Check aria-hidden="true" />Een schermafbeelding en drie snelle verbeteringen</li>
            </ul>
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

      <section className="sn-wrap sn-site-section">
        <div className="sn-features">
          <article className="sn-feature sn-block--signal">
            <h2 className="sn-feature__title">In jouw huisstijl</h2>
            <p className="sn-body sn-muted">Je logo en kleuren bovenaan. De prospect ziet jouw bureau, niet Seinlo.</p>
          </article>
          <article className="sn-feature sn-block--beacon">
            <h2 className="sn-feature__title">Een link, geen bijlage</h2>
            <p className="sn-body sn-muted">Je stuurt één link mee in je eigen bericht. Geen pdf, geen spamfilter.</p>
          </article>
          <article className="sn-feature sn-block--mint">
            <h2 className="sn-feature__title">Je ziet wanneer ze kijken</h2>
            <p className="sn-body sn-muted">Seinlo laat zien of en hoe vaak de check is geopend, zodat je weet wanneer je belt.</p>
          </article>
        </div>
      </section>

      <section className="sn-wrap">
        <div className="sn-block sn-block--sky">
          <div className="sn-split">
            <div className="sn-stack">
              <h2 className="sn-display-l">Gratis één website checken</h2>
              <p className="sn-lead-text">
                Binnenkort kan iedereen hier zonder account één website gratis laten checken. Zo zie je precies wat je
                prospects te zien krijgen.
              </p>
            </div>
            <div className="sn-stack">
              <p className="sn-body">Niet wachten? Met de proefperiode maak je checks in je eigen huisstijl.</p>
              <div><Link href="/aanmelden" className="sn-btn sn-btn--primary">Probeer 14 dagen gratis</Link></div>
            </div>
          </div>
        </div>
      </section>

      <CtaBlock title="Helpen opent meer deuren dan verkopen" />
      <div style={{ height: "var(--space-8)" }} />
    </>
  );
}
