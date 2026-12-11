"use client";

import { useState } from "react";
import { SignalBadge, SIGNAL_LABELS, type SignalType } from "@/components/SignalBadge";
import { Strength } from "@/components/Strength";
import type { TodayLead } from "@/lib/dashboard";

// Today's leads with filter chips per signal. Only signals that occur today get a chip.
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
        {shown.map((l, i) => (
          <li key={l.id} className="sn-row sn-today__lead">
            <Strength score={l.score} hot={filter === "all" && i === 0} />
            <div className="sn-row__main">
              <p className="sn-row__title">{l.name}</p>
              <p className="sn-row__sub">{l.reason}</p>
            </div>
            <span className="sn-today__lead-badges">
              {l.signals.map((s) => <SignalBadge key={s} type={s} />)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
