import Link from "next/link";
import { FEEDBACK_REASONS, LOST_REASONS, euroText } from "@/lib/leads-shared";
import { DIMENSION_LABELS, MIN_OWN, pct, type Dimension, type GroupRow, type MarketResults, type OwnResults } from "@/lib/insights/stats";

type Props = {
  own: OwnResults;
  market: MarketResults;
  feedback: { up: number; down: number; reasons: [string, number][] };
  sharing: boolean;
};

const DIMS = Object.keys(DIMENSION_LABELS) as Dimension[];

function GroupTable({ rows, caption, unit }: { rows: GroupRow[]; caption: string; unit: "won" | "good" }) {
  return (
    <table className="sn-results-table">
      <caption className="sn-visually-hidden">{caption}</caption>
      <thead>
        <tr><th scope="col"><span className="sn-visually-hidden">{caption}</span></th><th scope="col">{unit === "won" ? "Gewonnen" : "Goede lead"}</th><th scope="col">Percentage</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.value}>
            <th scope="row">{r.label}</th>
            <td>{r.positive} van {r.total}</td>
            <td>
              {r.rate == null ? <span className="sn-muted">Te weinig leads</span> : (
                <>
                  <span className="sn-results-table__rate">{pct(r.rate)}</span>
                  {r.compare && <span className={`sn-results-flag sn-results-flag--${r.compare}`}>{r.compare === "higher" ? "Duidelijk vaker" : "Duidelijk minder vaak"}</span>}
                </>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ResultsView({ own, market, feedback, sharing }: Props) {
  const decided = own.won + own.lost;
  const noValue = own.won - own.wonWithValue;
  const ownDims = DIMS.filter((d) => own.groups[d].length);
  const marketDims = DIMS.filter((d) => market.groups[d]?.length);

  return (
    <div className="sn-wide sn-stack sn-results">
      <header className="sn-stack sn-stack--s">
        <h1 className="sn-display-l">Resultaten</h1>
        <p className="sn-body sn-muted">Wat je met Seinlo-leads hebt gewonnen, en welke leads het vaakst iets opleveren.</p>
      </header>

      <section className="sn-stack sn-stack--s" aria-labelledby="h-revenue">
        <h2 id="h-revenue" className="sn-section__title">Opbrengst</h2>
        <div className="sn-stats">
          <div className="sn-stat sn-results-total">
            <span className="sn-stat__label">Opdrachtwaarde van gewonnen Seinlo-leads</span>
            <span className="sn-stat__value">{euroText(own.revenueCents)}</span>
            <span className="sn-stat__note">{own.revenueThisYearCents ? `${euroText(own.revenueThisYearCents)} daarvan dit jaar` : "Nog niets dit jaar"}</span>
          </div>
          <div className="sn-stat">
            <span className="sn-stat__label">Gewonnen leads</span>
            <span className="sn-stat__value">{own.won}</span>
            <span className="sn-stat__note">{own.averageDealCents ? `Gemiddeld ${euroText(own.averageDealCents)} per opdracht` : "Nog geen bedragen ingevuld"}</span>
          </div>
          <div className="sn-stat">
            <span className="sn-stat__label">Gewonnen van afgerond</span>
            <span className="sn-stat__value">{own.winRate == null ? `${own.won} van ${decided}` : pct(own.winRate)}</span>
            <span className="sn-stat__note">{own.winRate == null ? "Percentage vanaf 5 afgeronde leads" : `${own.won} gewonnen, ${own.lost} verloren`}</span>
          </div>
          <div className="sn-stat">
            <span className="sn-stat__label">Tijd tot gewonnen</span>
            <span className="sn-stat__value">{own.medianDays == null ? "–" : `${own.medianDays} ${own.medianDays === 1 ? "dag" : "dagen"}`}</span>
            <span className="sn-stat__note">Middelste waarde, vanaf het moment dat de lead verscheen</span>
          </div>
        </div>
        {noValue > 0 && (
          <p className="sn-body-s sn-muted">
            {noValue === 1 ? "1 gewonnen lead heeft" : `${noValue} gewonnen leads hebben`} nog geen opdrachtwaarde en {noValue === 1 ? "telt" : "tellen"} daarom niet mee in het bedrag.{" "}
            <Link className="sn-link" href="/app/leads?status=won">Vul de bedragen in</Link>
          </p>
        )}
        {decided === 0 && (
          <div className="sn-card"><p className="sn-body sn-muted">Nog geen gewonnen of verloren leads. Zet een lead in je pijplijn op Gewonnen of Verloren, dan verschijnen hier je resultaten.</p></div>
        )}
      </section>

      {own.lostReasons.length > 0 && (
        <section className="sn-stack sn-stack--s" aria-labelledby="h-lost">
          <h2 id="h-lost" className="sn-section__title">Waarom leads verloren gingen</h2>
          <ul className="sn-card sn-results-list">
            {own.lostReasons.map((r) => (
              <li key={r.reason}><span>{r.reason === "unknown" ? "Geen reden ingevuld" : LOST_REASONS[r.reason as keyof typeof LOST_REASONS] ?? r.reason}</span><span>{r.count}</span></li>
            ))}
          </ul>
        </section>
      )}

      {ownDims.length > 0 && (
        <section className="sn-stack sn-stack--s" aria-labelledby="h-own">
          <h2 id="h-own" className="sn-section__title">Welke leads jij wint</h2>
          <p className="sn-body-s sn-muted">
            Een percentage verschijnt pas bij {MIN_OWN} of meer afgeronde leads in een groep. &quot;Duidelijk vaker&quot; staat er alleen als het verschil met je eigen gemiddelde
            groot genoeg is om geen toeval te zijn. Een lead met meer signalen telt bij elk signaal mee.
          </p>
          <div className="sn-results-grid">
            {ownDims.map((d) => (
              <div key={d} className="sn-card sn-stack sn-stack--s">
                <h3 className="sn-results-h3">{DIMENSION_LABELS[d]}</h3>
                <GroupTable rows={own.groups[d]} caption={DIMENSION_LABELS[d]} unit="won" />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="sn-stack sn-stack--s" aria-labelledby="h-feedback">
        <h2 id="h-feedback" className="sn-section__title">Jouw feedback op leads</h2>
        {feedback.up + feedback.down === 0 ? (
          <div className="sn-card"><p className="sn-body sn-muted">Nog geen duimpjes gegeven. Met een duim omhoog of omlaag bij een lead leert Seinlo welke leads bij je passen.</p></div>
        ) : (
          <div className="sn-card sn-stack sn-stack--s">
            <p className="sn-body">{feedback.up} keer een goede lead, {feedback.down} keer geen goede lead.</p>
            {feedback.reasons.length > 0 && (
              <ul className="sn-results-list">
                {feedback.reasons.map(([r, n]) => <li key={r}><span>{FEEDBACK_REASONS[r as keyof typeof FEEDBACK_REASONS] ?? r}</span><span>{n}</span></li>)}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="sn-stack sn-stack--s" aria-labelledby="h-market">
        <h2 id="h-market" className="sn-section__title">Wat werkt bij alle bureaus</h2>
        <p className="sn-body-s sn-muted">
          Anonieme totalen van alle bureaus die meedoen. Er worden nooit klantnamen, bedragen of bureaunamen gedeeld. Een groep verschijnt pas als
          er minstens 5 bureaus en 40 afgeronde leads achter zitten.
        </p>
        {!market.overall && !market.feedback ? (
          <div className="sn-card"><p className="sn-body sn-muted">Er zijn nog niet genoeg afgeronde leads van genoeg bureaus om iets betrouwbaars te laten zien. Seinlo toont hier niets tot dat wel zo is.</p></div>
        ) : (
          <>
            {market.overall && (
              <div className="sn-card">
                <p className="sn-body">Bij alle bureaus samen is {pct(market.overall.rate)} van de afgeronde leads gewonnen ({market.overall.positive} van {market.overall.total}, bij {market.overall.agencies} bureaus).</p>
              </div>
            )}
            {marketDims.length > 0 && (
              <div className="sn-results-grid">
                {marketDims.map((d) => (
                  <div key={d} className="sn-card sn-stack sn-stack--s">
                    <h3 className="sn-results-h3">{DIMENSION_LABELS[d]}</h3>
                    <GroupTable rows={market.groups[d]!} caption={`${DIMENSION_LABELS[d]}, alle bureaus`} unit="won" />
                  </div>
                ))}
              </div>
            )}
            {market.feedbackBySignal.length > 0 && (
              <div className="sn-card sn-stack sn-stack--s">
                <h3 className="sn-results-h3">Goede leads volgens bureaus, per signaal</h3>
                <GroupTable rows={market.feedbackBySignal} caption="Feedback per signaal, alle bureaus" unit="good" />
              </div>
            )}
          </>
        )}
        <p className="sn-body-s sn-muted">
          {sharing ? "Je bureau telt anoniem mee in deze totalen." : "Je bureau telt nu niet mee in deze totalen."}{" "}
          <Link className="sn-link" href="/app/profiel#h-insights">Wijzigen bij Profiel</Link>
        </p>
      </section>
    </div>
  );
}
