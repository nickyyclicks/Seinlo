"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { SignalBadge, SIGNAL_LABELS, type SignalType } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import type { TodayLead } from "@/lib/dashboard";
import { setLeadFeedback } from "./actions";

const nl = (v: number) => String(v).replace(".", ",");

// Today's leads with filter chips per signal, the reasons behind each score and thumbs up/down.
export function TodayLeads({ leads }: { leads: TodayLead[] }) {
  const [filter, setFilter] = useState<SignalType | "all">("all");
  const counts = new Map<SignalType, number>();
  for (const l of leads) for (const s of l.signals) counts.set(s, (counts.get(s) ?? 0) + 1);
  const shown = filter === "all" ? leads : leads.filter((l) => l.signals.includes(filter));

  return (
    <>
      {counts.size > 1 && (
        <div className="sn-chips" role="group" aria-label="Filter op signaal">
          <button type="button" className="sn-chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            Alles <span className="sn-chip__count">{leads.length}</span>
          </button>
          {[...counts].map(([type, n]) => (
            <button key={type} type="button" className="sn-chip" aria-pressed={filter === type} onClick={() => setFilter(type)}>
              {SIGNAL_LABELS[type]} <span className="sn-chip__count">{n}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="sn-list sn-today__leads">
        {shown.map((l, i) => <LeadRow key={l.id} lead={l} hot={filter === "all" && i === 0} />)}
      </ul>
    </>
  );
}

function LeadRow({ lead, hot }: { lead: TodayLead; hot: boolean }) {
  const [feedback, setFeedback] = useState(lead.feedback);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const vote = (v: 1 | -1) => {
    const next = feedback === v ? null : v;
    const before = feedback;
    setFeedback(next);
    setError("");
    start(async () => {
      const res = await setLeadFeedback(lead.id, next);
      if (!res.ok) { setFeedback(before); setError(res.message ?? "Opslaan lukte niet."); }
    });
  };

  return (
    <li className="sn-today__lead-item">
      <div className="sn-row sn-today__lead">
        <Strength score={lead.score} hot={hot} />
        <div className="sn-row__main">
          <p className="sn-row__title"><Link href={`/app/leads/${lead.id}`} className="sn-board__link">{lead.name}</Link></p>
          <p className="sn-row__sub">{lead.reason}</p>
        </div>
        <span className="sn-today__lead-badges">
          {lead.signals.map((s) => <SignalBadge key={s} type={s} />)}
        </span>
        <span className="sn-today__votes" role="group" aria-label={`Is ${lead.name} een goede lead?`}>
          <button type="button" className="sn-iconbtn" aria-pressed={feedback === 1} aria-label="Goede lead" disabled={pending} onClick={() => vote(1)}>
            <ThumbsUp strokeWidth={2} aria-hidden="true" />
          </button>
          <button type="button" className="sn-iconbtn" aria-pressed={feedback === -1} aria-label="Geen goede lead" disabled={pending} onClick={() => vote(-1)}>
            <ThumbsDown strokeWidth={2} aria-hidden="true" />
          </button>
        </span>
      </div>
      {error && <p className="sn-field__hint sn-today__vote-error" role="alert">{error}</p>}
      {lead.why && (
        <details className="sn-sources sn-today__why">
          <summary>Waarom deze score?</summary>
          <dl className="sn-today__why-list">
            {lead.why.map((p) => (
              <div key={p.label}>
                <dt>{p.label} <span className="sn-muted">{p.max === 5 ? `${p.points > 0 ? "+" : ""}${nl(p.points)}` : `${nl(p.points)} van ${p.max}`}</span></dt>
                {p.lines.map((line) => <dd key={line}>{line}</dd>)}
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  );
}
