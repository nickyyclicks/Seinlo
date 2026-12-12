import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SignalBadge, SIGNAL_LABELS, type SignalType } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import { STATUS_DOTS, STATUS_LABELS, dayText, filterHref, type LeadFilters, type LeadListItem } from "@/lib/leads-shared";
import { LeadsToolbar } from "./LeadsToolbar";

const SIGNALS: SignalType[] = ["job", "speed", "seo", "grow", "tender"];
export const PAGE_SIZE = 50;

type Props = { all: LeadListItem[]; shown: LeadListItem[]; filters: LeadFilters; limit: number; team: boolean };

export function LeadsView({ all, shown, filters, limit, team }: Props) {
  const counts = new Map<SignalType, number>();
  for (const l of all) for (const s of l.signals) counts.set(s, (counts.get(s) ?? 0) + 1);
  const filtered = filters.q || filters.status !== "open" || filters.signal !== "all" || filters.mine;
  const visible = shown.slice(0, limit);

  return (
    <div className="sn-wide sn-stack">
      <header className="sn-today__head">
        <h1 className="sn-display-l">Leads</h1>
        <p className="sn-body sn-muted">
          {all.length === 0 ? "Nog geen leads." : `${shown.length} van ${all.length} ${all.length === 1 ? "lead" : "leads"}`}
        </p>
      </header>

      {all.length > 0 && (
        <>
          <LeadsToolbar filters={filters} />
          <nav className="sn-chips" aria-label="Filter op signaal">
            <Link className="sn-chip" aria-pressed={filters.signal === "all" && !filters.mine} href={filterHref("/app/leads", filters, { signal: "all", mine: false })}>Alle signalen</Link>
            {SIGNALS.filter((s) => counts.has(s)).map((s) => (
              <Link key={s} className="sn-chip" aria-pressed={filters.signal === s} href={filterHref("/app/leads", filters, { signal: filters.signal === s ? "all" : s })}>
                {SIGNAL_LABELS[s]} <span className="sn-chip__count">{counts.get(s)}</span>
              </Link>
            ))}
            {team && <Link className="sn-chip" aria-pressed={filters.mine} href={filterHref("/app/leads", filters, { mine: !filters.mine })}>Opgepakt door mij</Link>}
          </nav>
        </>
      )}

      {all.length === 0 ? (
        <div className="sn-list"><div className="sn-empty">
          <p className="sn-empty__title">Je eerste leads komen eraan</p>
          <p className="sn-empty__text">Met de knop op Vandaag zoekt Seinlo elke week nieuwe bedrijven. Hier zie je ze daarna allemaal terug, ook die van eerdere weken.</p>
          <Link href="/app" className="sn-btn sn-btn--secondary sn-btn--small">Naar Vandaag</Link>
        </div></div>
      ) : shown.length === 0 ? (
        <div className="sn-list"><div className="sn-empty">
          <p className="sn-empty__title">Geen leads gevonden</p>
          <p className="sn-empty__text">Niets past bij deze zoekopdracht. Probeer een ander woord of minder filters.</p>
          {filtered && <Link href="/app/leads" className="sn-btn sn-btn--secondary sn-btn--small">Filters wissen</Link>}
        </div></div>
      ) : (
        <ul className="sn-list sn-leads">
          {visible.map((l) => (
            <li key={l.id}>
              <Link href={`/app/leads/${l.id}`} className="sn-row sn-leads__row">
                <Strength score={l.score} />
                <span className="sn-row__main">
                  <span className="sn-row__title">{l.name}{l.place && <span className="sn-leads__place">{l.place}</span>}</span>
                  <span className="sn-row__sub">{l.reason}</span>
                </span>
                <span className="sn-leads__badges">{l.signals.slice(0, 2).map((s) => <SignalBadge key={s} type={s} />)}</span>
                <span className="sn-leads__meta">
                  <span className="sn-status"><span className={STATUS_DOTS[l.status]} aria-hidden="true" />{STATUS_LABELS[l.status]}</span>
                  <span className="sn-body-s sn-muted">{dayText(l.shortlistedOn, new Date(), true)}</span>
                </span>
                <ChevronRight className="sn-row__chev" strokeWidth={2} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <Link className="sn-btn sn-btn--secondary sn-leads__more" href={moreHref(filters, limit + PAGE_SIZE)} scroll={false}>
          Toon meer ({shown.length - limit} over)
        </Link>
      )}
    </div>
  );
}

function moreHref(filters: LeadFilters, n: number) {
  const href = filterHref("/app/leads", filters);
  return `${href}${href.includes("?") ? "&" : "?"}toon=${n}`;
}
