import { CtaBlock } from "@/components/CtaBlock";

export const metadata = {
  title: "Verantwoord | Seinlo",
  description: "Seinlo werkt alleen met openbare bedrijfsgegevens, stuurt geen spam en draait in de EU.",
};

const POINTS = [
  { block: "signal", title: "Alleen bedrijfsgegevens", text: "Seinlo werkt met openbare zakelijke informatie: de eigen websites van bedrijven, het adressenregister van de overheid (PDOK), aanbestedingen en vacatures. Eenmanszaken slaat Seinlo over. Geen persoonsprofielen." },
  { block: "beacon", title: "Geen spam", text: "Geen massamail en geen LinkedIn-automatisering. Jij verstuurt elk bericht zelf, zodat het persoonlijk blijft en je accounts veilig zijn." },
  { block: "mint", title: "Anonieme inzichten", text: "Gewonnen en verloren leads gebruikt Seinlo alleen gebundeld en anoniem. Niemand ziet welk bureau welke klant won." },
  { block: "sky", title: "In de EU, met bron", text: "Seinlo draait op servers in de Europese Unie. Bij elk gegeven en elk signaal zie je waar het vandaan komt." },
  { block: "rose", title: "Jouw gegevens zijn van jou", text: "De leads, berichten en checks van je bureau zijn alleen zichtbaar voor jou en je collega’s. Dat is in de database zelf afgedwongen." },
  { block: "sun", title: "AI met bewijs", text: "Een score of bericht van Seinlo is altijd gebaseerd op echte signalen. Seinlo verzint geen feiten over bedrijven." },
];

export default function ResponsiblePage() {
  return (
    <>
      <div className="sn-wrap">
        <header className="sn-pagehead">
          <p className="sn-kicker">Verantwoord</p>
          <h1 className="sn-display-xl">Behulpzaam, nooit opdringerig.</h1>
          <p className="sn-pagehead__lead">
            Goede klanten win je niet met spam. Daarom is Seinlo gebouwd om je te helpen een eerlijk, persoonlijk gesprek te
            beginnen.
          </p>
        </header>
      </div>
      <section className="sn-wrap">
        <div className="sn-features">
          {POINTS.map((p) => (
            <article key={p.title} className={`sn-feature sn-block--${p.block}`} style={{ padding: "var(--space-6)" }}>
              <h2 className="sn-feature__title">{p.title}</h2>
              <p className="sn-body sn-muted">{p.text}</p>
            </article>
          ))}
        </div>
      </section>
      <CtaBlock />
      <div style={{ height: "var(--space-8)" }} />
    </>
  );
}
