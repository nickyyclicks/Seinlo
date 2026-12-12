/* eslint-disable @next/next/no-img-element */
import { SignalBadge } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import { CtaBlock } from "@/components/CtaBlock";

export const metadata = {
  title: "Hoe Seinlo werkt",
  description: "Van je eigen website tot een gewonnen klant: zo vindt Seinlo elke week bedrijven die nu marketinghulp nodig hebben.",
};

export default function HowItWorksPage() {
  return (
    <>
      <div className="sn-wrap">
        <header className="sn-pagehead">
          <p className="sn-kicker">Hoe het werkt</p>
          <h1 className="sn-display-xl">Elke week weten wie je belt, en waarom.</h1>
          <p className="sn-pagehead__lead">
            Seinlo doet het speurwerk dat je nu uren kost. Zes stappen, van je eigen website tot een gewonnen klant.
          </p>
        </header>
      </div>

      <section className="sn-wrap">
        <ol className="sn-steps">
          <li className="sn-step">
            <div className="sn-step__body">
              <span className="sn-step__num">1</span>
              <h2 className="sn-heading">Vertel wat je aanbiedt</h2>
              <p className="sn-body sn-muted">
                Vul je website in. Seinlo leest hem en maakt je profiel: je diensten, je ideale klanten, je regio en je
                schrijfstijl. Je past het aan waar nodig.
              </p>
            </div>
            <div className="sn-step__art sn-block--signal" aria-hidden="true">
              <div className="sn-field">
                <span className="sn-field__label">Je website</span>
                <span className="sn-input" style={{ display: "flex", alignItems: "center" }}>jouwbureau.nl</span>
              </div>
              <div className="sn-chips">
                <span className="sn-badge">Webdesign</span>
                <span className="sn-badge">Branding</span>
                <span className="sn-badge">Groningen</span>
              </div>
            </div>
          </li>
          <li className="sn-step">
            <div className="sn-step__body">
              <span className="sn-step__num">2</span>
              <h2 className="sn-heading">Seinlo zoekt bedrijven die bij je passen</h2>
              <p className="sn-body sn-muted">
                Eén klik per week: Seinlo zoekt op het web en controleert elk bedrijf op zijn eigen website, met KVK-nummer en adres. Dan kijkt het naar marketingvacatures, trage websites en groei. Alleen in jouw regio en voor jouw diensten.
              </p>
            </div>
            <div className="sn-step__art sn-block--sun" aria-hidden="true">
              <img className="sn-art" src="/brand/crowd.svg" alt="" width={800} height={450} />
            </div>
          </li>
          <li className="sn-step">
            <div className="sn-step__body">
              <span className="sn-step__num">3</span>
              <h2 className="sn-heading">Het onthoudt wat er verandert</h2>
              <p className="sn-body sn-muted">
                Elke week bewaart Seinlo een foto van websites en openbare gegevens. Zo ziet het dat een bedrijf een tweede
                vestiging opende terwijl de website er nog maar één toont.
              </p>
            </div>
            <div className="sn-step__art sn-block--surface" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }} aria-hidden="true">
              <ol className="sn-timeline">
                <li className="sn-timeline__item"><span className="sn-timeline__dot" /><div><span className="sn-timeline__when">Augustus</span><p className="sn-timeline__what">Vacature voor een marketeer geplaatst</p></div></li>
                <li className="sn-timeline__item sn-timeline__item--change"><span className="sn-timeline__dot" /><div><span className="sn-timeline__when">Oktober</span><p className="sn-timeline__what">Website live, 8 pagina’s</p></div></li>
                <li className="sn-timeline__item sn-timeline__item--now"><span className="sn-timeline__dot" /><div><span className="sn-timeline__when">Vandaag</span><p className="sn-timeline__what">9,1 seconden laadtijd op mobiel</p></div></li>
              </ol>
            </div>
          </li>
          <li className="sn-step">
            <div className="sn-step__body">
              <span className="sn-step__num">4</span>
              <h2 className="sn-heading">Je krijgt een korte lijst met de beste leads</h2>
              <p className="sn-body sn-muted">
                Elke lead krijgt een score van 0 tot 100, een reden in gewone taal en links naar het bewijs. Elke week
                10 of 15 nieuwe bedrijven, afhankelijk van je abonnement.
              </p>
            </div>
            <div className="sn-step__art sn-block--beacon" aria-hidden="true">
              <article className="sn-lead">
                <div className="sn-lead__top">
                  <div>
                    <p className="sn-lead__name">Bakkerij Korenschoof</p>
                    <p className="sn-lead__place">Groningen, korenschoof.nl</p>
                  </div>
                  <Strength score={92} hot />
                </div>
                <div className="sn-chips"><SignalBadge type="job" /><SignalBadge type="speed" /></div>
              </article>
            </div>
          </li>
          <li className="sn-step">
            <div className="sn-step__body">
              <span className="sn-step__num">5</span>
              <h2 className="sn-heading">Jij begint het gesprek</h2>
              <p className="sn-body sn-muted">
                Een persoonlijk eerste bericht in het Nederlands, gebaseerd op het echte signaal, met je of u en een kort
                belscript. Of stuur een websitecheck in je eigen logo. Jij verstuurt alles zelf.
              </p>
            </div>
            <div className="sn-step__art sn-block--mint" aria-hidden="true">
              <div className="sn-seg"><button type="button" aria-pressed="true" tabIndex={-1}>je</button><button type="button" aria-pressed="false" tabIndex={-1}>u</button></div>
              <p className="sn-message" style={{ background: "var(--surface)" }}>
                Hoi Anouk, ik zag dat Korenschoof een marketeer zoekt. Jullie site laadt op mobiel in zo’n 9 seconden, en dan haken
                mensen af. Ik heb een korte check gemaakt met drie snelle verbeteringen. Zal ik hem sturen?
              </p>
            </div>
          </li>
          <li className="sn-step">
            <div className="sn-step__body">
              <span className="sn-step__num">6</span>
              <h2 className="sn-heading">Je houdt bij wat je wint</h2>
              <p className="sn-body sn-muted">
                Zet leads door van nieuw naar benaderd, gesprek en gewonnen. Vul de opdrachtwaarde in en zie altijd wat
                Seinlo je heeft opgeleverd. Duim omhoog of omlaag maakt je volgende lijst beter.
              </p>
            </div>
            <div className="sn-step__art sn-block--rose" aria-hidden="true">
              <div className="sn-win">
                <span className="sn-body-s">Verdiend met Seinlo<br />(voorbeeld)</span>
                <span className="sn-win__amount">€ 4.800</span>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <CtaBlock />
      <div style={{ height: "var(--space-8)" }} />
    </>
  );
}
