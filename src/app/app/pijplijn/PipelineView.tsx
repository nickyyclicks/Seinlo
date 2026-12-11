import Link from "next/link";
import { Strength } from "@/components/Strength";
import { STATUS_DOTS, STATUS_LABELS, STATUSES, euroText, filterHref, parseFilters, type LeadListItem } from "@/lib/leads-shared";
import { MoveLead } from "./MoveLead";

const PER_COLUMN = 30;

export function PipelineView({ leads }: { leads: LeadListItem[] }) {
  const won = leads.filter((l) => l.status === "won").reduce((s, l) => s + (l.dealValueCents ?? 0), 0);
  return (
    <div className="sn-wide sn-stack">
      <header className="sn-today__head">
        <h1 className="sn-display-l">Pijplijn</h1>
        <p className="sn-body sn-muted">
          {leads.length === 0 ? "Hier volg je je leads van eerste contact tot opdracht." : `${leads.length} ${leads.length === 1 ? "lead" : "leads"}${won > 0 ? `, ${euroText(won)} gewonnen` : ""}. Zet een lead in de volgende stap met het menu op de kaart.`}
        </p>
      </header>

      {leads.length === 0 ? (
        <div className="sn-list"><div className="sn-empty">
          <p className="sn-empty__title">Je pijplijn is nog leeg</p>
          <p className="sn-empty__text">Zodra Seinlo leads voor je vindt, staan ze hier onder Nieuw. Daarna houd je bij wie je hebt benaderd en wat het oplevert.</p>
          <Link href="/app" className="sn-btn sn-btn--secondary sn-btn--small">Naar Vandaag</Link>
        </div></div>
      ) : (
        <div className="sn-board sn-board--5" role="list" aria-label="Pijplijn">
          {STATUSES.map((status) => {
            const col = leads.filter((l) => l.status === status).sort((a, b) => b.statusChangedAt.localeCompare(a.statusChangedAt));
            const value = status === "won" ? col.reduce((s, l) => s + (l.dealValueCents ?? 0), 0) : 0;
            return (
              <section key={status} className="sn-board__col" role="listitem" aria-labelledby={`col-${status}`}>
                <h2 id={`col-${status}`} className="sn-board__head">
                  <span className={STATUS_DOTS[status]} aria-hidden="true" />
                  <span>{STATUS_LABELS[status]}</span>
                  <span>{col.length}</span>
                </h2>
                {value > 0 && <p className="sn-board__meta sn-board__total">{euroText(value)}</p>}
                {col.length === 0 && <p className="sn-board__meta sn-board__empty">Nog niets</p>}
                {col.slice(0, PER_COLUMN).map((l) => (
                  <article key={l.id} className="sn-board__card">
                    <Link href={`/app/leads/${l.id}`} className="sn-board__name sn-board__link">{l.name}</Link>
                    <div className="sn-board__cardtop">
                      <p className="sn-board__meta">{[l.place, status === "won" && l.dealValueCents ? euroText(l.dealValueCents) : null].filter(Boolean).join(", ")}</p>
                      <Strength score={l.score} />
                    </div>
                    <MoveLead leadId={l.id} name={l.name} status={l.status} />
                  </article>
                ))}
                {col.length > PER_COLUMN && (
                  <Link className="sn-link sn-board__meta" href={filterHref("/app/leads", parseFilters({}), { status })}>Nog {col.length - PER_COLUMN} meer</Link>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
