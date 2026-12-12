import { Check, Plus } from "lucide-react";
import { Pricing } from "@/components/Pricing";
import { CtaBlock } from "@/components/CtaBlock";

export const metadata = {
  title: "Prijzen | Seinlo",
  description: "Freelancer € 29 of Bureau € 79 per maand. 14 dagen gratis, zonder creditcard. Betalen met iDEAL of kaart.",
};

const yes = <Check aria-label="Ja" />;
const ROWS: [string, React.ReactNode, React.ReactNode][] = [
  ["Gebruikers", "1", "5"],
  ["Nieuwe bedrijven per week", "10", "15"],
  ["Bedrijven volgen met veranderingen", "50", "500"],
  ["Websitechecks in je huisstijl", "20 per maand", "Onbeperkt (redelijk gebruik)"],
  ["Regio", "1 provincie", "Heel Nederland"],
  ["AI-berichten", "50 per maand", "Onbeperkt (redelijk gebruik)"],
  ["Aanbestedingen (TenderNed)", "—", yes],
  ["Win-inzichten", "Basis", "Volledig"],
  ["Wekelijkse zoekronde met controle op KVK-nummer en adres", yes, yes],
  ["Pijplijn en wintracking", yes, yes],
];

const FAQ = [
  ["Moet ik een creditcard invullen voor de proefperiode?", "Nee. Je probeert Seinlo 14 dagen gratis zonder betaalgegevens. Daarna kies je zelf of je doorgaat."],
  ["Hoe betaal ik?", "Met iDEAL of creditcard, via Mollie. Kies je voor een jaar, dan krijg je 2 maanden cadeau."],
  ["Wat telt als een nieuwe lead?", "Een bedrijf dat Seinlo voor het eerst op je lijst zet, met een score, een reden en een link naar de bron."],
  ["Stuurt Seinlo berichten namens mij?", "Nee. Seinlo schrijft een voorstel, jij past het aan en verstuurt het zelf. Geen massamail en geen LinkedIn-automatisering."],
  ["Waar komen de gegevens vandaan?", "Seinlo zoekt op het web naar bedrijfswebsites en leest daarna de website van het bedrijf zelf: KVK-nummer, adres, diensten en vacatures. Het adres wordt gecontroleerd bij het adressenregister van de overheid (PDOK). Bij elk gegeven staat de bron."],
  ["Wat gebeurt er met mijn gewonnen deals?", "Die gebruikt Seinlo alleen anoniem en gebundeld om de scores te verbeteren. Niemand ziet welk bureau welke klant won."],
  ["Kan ik later van Freelancer naar Bureau?", "Ja, je kunt overstappen wanneer je meer leads, collega’s of heel Nederland nodig hebt."],
];

export default function PricingPage() {
  return (
    <>
      <div className="sn-wrap">
        <header className="sn-pagehead">
          <p className="sn-kicker">Prijzen</p>
          <h1 className="sn-display-xl">Eén nieuwe klant betaalt een jaar.</h1>
          <p className="sn-pagehead__lead">14 dagen gratis, zonder creditcard. Jaarabonnementen krijgen 2 maanden cadeau.</p>
        </header>
        <Pricing />
      </div>

      <section className="sn-wrap sn-site-section">
        <h2 className="sn-display-l" style={{ marginBottom: "var(--space-5)" }}>Alles op een rij</h2>
        <div className="sn-table-wrap">
          <table className="sn-table">
            <thead>
              <tr><th scope="col"><span className="sn-muted">Wat je krijgt</span></th><th scope="col">Freelancer</th><th scope="col">Bureau</th></tr>
            </thead>
            <tbody>
              {ROWS.map(([label, f, b]) => (
                <tr key={label}><th scope="row">{label}</th><td>{f}</td><td>{b}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sn-wrap">
        <div className="sn-split sn-split--top">
          <div className="sn-stack">
            <h2 className="sn-display-l">Vragen</h2>
            <p className="sn-body sn-muted">Staat je vraag er niet bij? Probeer Seinlo gratis en kijk of het bij je past.</p>
          </div>
          <div className="sn-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}<Plus aria-hidden="true" /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <CtaBlock link={{ href: "/hoe-het-werkt", label: "Zo werkt Seinlo" }} />
      <div style={{ height: "var(--space-8)" }} />
    </>
  );
}
