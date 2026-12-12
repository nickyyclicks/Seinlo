import { SignalBadge, SIGNAL_LABELS, type SignalType } from "@/components/SignalBadge";
import { CtaBlock } from "@/components/CtaBlock";

export const metadata = {
  title: "Signalen | Seinlo",
  description: "De vijf signalen die Seinlo volgt, en hoe het onthoudt wat er bij bedrijven verandert.",
};

const SIGNALS: { type: SignalType; block: string; why: string; source: string; example: string }[] = [
  { type: "job", block: "mint", why: "Een bedrijf dat een marketeer zoekt, heeft vaak ook hulp van buiten nodig. En als de vacature sluit, verandert de vraag.", source: "Vacatures van bedrijven", example: "Zoekt een marketingmedewerker, site 14 maanden oud" },
  { type: "speed", block: "sun", why: "Trage laadtijd, geen beveiligde verbinding, slecht op mobiel of een verouderde site. Elk probleem wordt een concrete reden om te bellen.", source: "Gemeten op de website zelf", example: "Mobiele weergave kapot sinds vorige week" },
  { type: "seo", block: "beacon", why: "Geen omschrijving voor Google, geen hoofdkop, geen sitemap of een homepage die Google niet mag tonen. Concreet en meteen te verbeteren.", source: "Gemeten op de website zelf", example: "Geen meta-omschrijving en geen sitemap" },
  { type: "grow", block: "rose", why: "Bedrijven die uitbreiden, investeren of een nieuwe vestiging openen, hebben vaak nieuwe marketing nodig.", source: "De eigen website en openbare kaartgegevens", example: "Tweede praktijk geopend, site toont er nog één" },
  { type: "tender", block: "sky", why: "Overheden en instellingen die marketing, communicatie, ontwerp of webwerk uitbesteden. Alleen bij Bureau.", source: "TenderNed", example: "Campagne voor toerisme, sluit 8 januari" },
];

const CHANGES = [
  "De website is al meer dan een jaar niet bijgewerkt",
  "Een marketingvacature ging dicht, of er kwam een nieuwe bij",
  "Er verscheen een nieuwe dienst, een nieuw product of een nieuwe vestiging",
  "De website werd trager of ging kapot op mobiel",
  "Openbare bedrijfsgegevens veranderden: adres, naam of grootte",
];

export default function SignalsPage() {
  return (
    <>
      <div className="sn-wrap">
        <header className="sn-pagehead">
          <p className="sn-kicker">Signalen</p>
          <h1 className="sn-display-xl">Vijf signalen dat een bedrijf je nodig heeft.</h1>
          <p className="sn-pagehead__lead">
            Elk signaal heeft een eigen vorm en kleur, zodat je in één oogopslag ziet waarom een bedrijf op je lijst staat.
            En elk signaal toont waar het vandaan komt.
          </p>
        </header>
      </div>

      <section className="sn-wrap sn-page">
        {SIGNALS.map((s) => (
          <article key={s.type} className={`sn-block sn-block--${s.block}`}>
            <div className="sn-split">
              <div className="sn-stack">
                <div><SignalBadge type={s.type} /></div>
                <h2 className="sn-display-l">{SIGNAL_LABELS[s.type]}</h2>
                <p className="sn-lead-text">{s.why}</p>
                <p className="sn-body-s sn-muted">Bron: {s.source}</p>
              </div>
              <div className="sn-card">
                <p className="sn-label sn-muted">Voorbeeld van een reden</p>
                <p className="sn-lead__why" style={{ marginTop: "var(--space-2)" }}>{s.example}</p>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="sn-wrap">
        <div className="sn-block sn-block--surface">
          <div className="sn-split sn-split--top">
            <div className="sn-stack">
              <p className="sn-kicker">Veranderingen volgen</p>
              <h2 className="sn-display-l">Het onthoudt. Een losse AI-vraag niet.</h2>
              <p className="sn-lead-text sn-muted">
                Elke week bewaart Seinlo een foto van de website en openbare gegevens van elk bedrijf dat je volgt. Verandert
                er iets belangrijks, dan krijg je een seintje. Op de tijdlijn zie je de hele geschiedenis van een bedrijf.
              </p>
            </div>
            <div className="sn-stack">
              <p className="sn-title">Je krijgt een seintje als:</p>
              <ul className="sn-checks">
                {CHANGES.map((c) => (
                  <li key={c}><span className="sn-dot" style={{ marginTop: 6 }} aria-hidden="true" />{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <CtaBlock />
      <div style={{ height: "var(--space-8)" }} />
    </>
  );
}
