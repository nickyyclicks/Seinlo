import Link from "next/link";
import { ArrowLeft, ExternalLink, TriangleAlert } from "lucide-react";
import { SignalBadge } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import type { LeadDetail } from "@/lib/leads";
import { buildTimeline, dayText, type DetailSignal } from "@/lib/leads-shared";
import type { OutreachDraft } from "@/lib/outreach/store";
import { LeadControls } from "./LeadControls";
import { Outreach } from "./Outreach";
import { LeadAudit } from "./LeadAudit";
import type { AuditListItem } from "@/lib/audit/store";

const nl = (v: number) => String(v).replace(".", ",");
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function LeadProfile({ d, userId, draft, defaultFormality, audits, origin }: {
  d: LeadDetail; userId: string | null; draft: OutreachDraft | null; defaultFormality: "je" | "u"; audits: AuditListItem[]; origin: string;
}) {
  const { lead, company } = d;
  const open = d.signals.filter((s) => !s.resolvedAt);
  const past = d.signals.filter((s) => s.resolvedAt);
  const people = Object.fromEntries(d.team.map((t) => [t.id, t.id === userId ? "jij" : t.name]));
  const timeline = buildTimeline({ leadCreatedAt: lead.createdAt, signals: d.signals, changes: d.changes, events: d.events, people });
  const address = [[company.street, company.houseNumber].filter(Boolean).join(" "), [company.postcode, company.place].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const badges = [...new Set(open.map((s) => s.type))].slice(0, 2);

  return (
    <div className="sn-wide sn-stack">
      <Link href="/app/leads" className="sn-backlink"><ArrowLeft strokeWidth={2} aria-hidden="true" />Alle leads</Link>

      <header className="sn-leadhead">
        <div className="sn-leadhead__text">
          <h1 className="sn-display-l">{company.name}</h1>
          <p className="sn-body sn-muted">{[...new Set([company.place, company.province].filter(Boolean))].join(", ") || "Plaats onbekend"}</p>
          {badges.length > 0 && <div className="sn-chips">{badges.map((s) => <SignalBadge key={s} type={s} />)}</div>}
        </div>
        <Strength score={lead.score} />
      </header>

      {company.nonMailing && (
        <p className="sn-notice sn-notice--warn" role="note">
          <TriangleAlert strokeWidth={2} aria-hidden="true" />
          Dit bedrijf heeft bij de KVK aangegeven geen ongevraagde reclame te willen. Stuur geen ongevraagde berichten.
        </p>
      )}

      <div className="sn-leadpage">
        <div className="sn-stack">
          <section className="sn-card sn-stack sn-stack--s" aria-labelledby="h-why">
            <h2 id="h-why" className="sn-section__title">Waarom dit bedrijf</h2>
            <p className="sn-body">{lead.reason}</p>
            {lead.why && (
              <details className="sn-sources">
                <summary>Hoe de score van {lead.score} is opgebouwd</summary>
                <dl className="sn-today__why-list">
                  {lead.why.map((p) => (
                    <div key={p.label}>
                      <dt>{p.label} <span className="sn-muted">{p.max === 5 ? `${p.points > 0 ? "+" : ""}${nl(p.points)}` : `${nl(p.points)} van ${p.max}`}</span></dt>
                      {p.lines.map((line) => <dd key={line}>{line}</dd>)}
                    </div>
                  ))}
                </dl>
                {lead.scoredAt && <p className="sn-body-s sn-muted">Berekend op {dayText(lead.scoredAt).toLowerCase()}.</p>}
              </details>
            )}
          </section>

          <section className="sn-stack sn-stack--s" aria-labelledby="h-signals">
            <div className="sn-section"><h2 id="h-signals" className="sn-section__title">Signalen</h2></div>
            {open.length === 0 ? (
              <div className="sn-card"><p className="sn-body sn-muted">Er zijn op dit moment geen actuele signalen voor dit bedrijf.</p></div>
            ) : (
              open.map((s) => <SignalCard key={s.id} s={s} />)
            )}
            {past.length > 0 && (
              <details className="sn-sources sn-card">
                <summary>Eerdere signalen ({past.length})</summary>
                <div className="sn-stack sn-stack--s">{past.map((s) => <SignalCard key={s.id} s={s} plain />)}</div>
              </details>
            )}
          </section>

          <Outreach
            leadId={lead.id}
            initial={draft}
            defaultFormality={defaultFormality}
            blocked={company.nonMailing ? "non_mailing" : open.length === 0 ? "no_signals" : null}
          />

          <section className="sn-stack sn-stack--s" aria-labelledby="h-timeline">
            <div className="sn-section"><h2 id="h-timeline" className="sn-section__title">Tijdlijn</h2></div>
            <div className="sn-card">
              <ol className="sn-timeline">
                {timeline.map((t, i) => (
                  <li key={`${t.at}-${i}`} className={`sn-timeline__item${i === 0 ? " sn-timeline__item--now" : t.kind === "change" || t.kind === "crm" ? " sn-timeline__item--change" : ""}`}>
                    <span className="sn-timeline__dot" aria-hidden="true" />
                    <div>
                      <p className="sn-timeline__when"><time dateTime={t.at}>{dayText(t.at)}</time></p>
                      <p className="sn-timeline__what">
                        {t.text}{" "}
                        {t.url && <a className="sn-link" href={t.url} target="_blank" rel="noopener noreferrer nofollow">Bron<span className="sn-visually-hidden"> (opent in nieuw venster)</span></a>}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>

        <aside className="sn-stack sn-leadpage__side" aria-label="Pijplijn en bedrijfsgegevens">
          <LeadControls leadId={lead.id} status={lead.status} feedback={lead.feedback} notes={lead.notes} dealValueCents={lead.dealValueCents}
            lostReason={lead.lostReason} feedbackReason={lead.feedbackReason}
            assignedTo={lead.assignedTo} team={d.team} userId={userId} />
          <LeadAudit leadId={lead.id} audits={audits} origin={origin} hasWebsite={!!company.website} blocked={company.nonMailing} />

          <section className="sn-card sn-stack sn-stack--s" aria-labelledby="h-company">
            <h2 id="h-company" className="sn-section__title">Bedrijfsgegevens</h2>
            <dl className="sn-facts">
              {company.website && <Fact label="Website"><a className="sn-link" href={`https://${company.website}`} target="_blank" rel="noopener noreferrer nofollow">{company.website}</a></Fact>}
              {address && <Fact label="Adres">{address}</Fact>}
              {company.kvkNumber && <Fact label="KVK-nummer">{company.kvkNumber}</Fact>}
              {company.legalForm && <Fact label="Rechtsvorm">{company.legalForm}</Fact>}
              {company.mainSbi && <Fact label="Hoofdactiviteit">SBI {company.mainSbi}</Fact>}
              <Fact label="Medewerkers">{company.employees === null ? "Onbekend" : company.employees}</Fact>
            </dl>
            {company.fromKvk && (
              <p className="sn-body-s sn-muted">
                Gegevens uit het Handelsregister, opgehaald op {dayText(company.fetchedAt).toLowerCase()}. Voor actuele informatie met juridische derdenwerking dient u altijd het Handelsregister te raadplegen.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function SignalCard({ s, plain = false }: { s: DetailSignal; plain?: boolean }) {
  return (
    <article className={plain ? "sn-signal sn-signal--plain" : "sn-card sn-signal"}>
      <div className="sn-signal__top">
        <SignalBadge type={s.type} />
        <span className="sn-body-s sn-muted">
          {s.resolvedAt ? `${dayText(s.detectedAt)} tot ${dayText(s.resolvedAt).toLowerCase()}` : `Gevonden ${dayText(s.detectedAt).toLowerCase()}, laatst gezien ${dayText(s.lastSeenAt).toLowerCase()}`}
        </span>
      </div>
      <p className="sn-body">{s.summary}</p>
      {s.evidence.length > 0 && (
        <ul className="sn-evidence">
          {s.evidence.map((e, i) => (
            <li key={i}>
              {e.url ? <a className="sn-link" href={e.url} target="_blank" rel="noopener noreferrer nofollow">{e.label}<ExternalLink strokeWidth={2} aria-hidden="true" /><span className="sn-visually-hidden"> (opent in nieuw venster)</span></a> : e.label}
            </li>
          ))}
        </ul>
      )}
      <p className="sn-body-s sn-muted">
        Bron: {s.sourceUrl ? <a className="sn-link" href={s.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">{s.sourceName}</a> : s.sourceName}, zekerheid {pct(s.confidence)}
      </p>
    </article>
  );
}
