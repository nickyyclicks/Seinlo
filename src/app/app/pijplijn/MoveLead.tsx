"use client";

import { useState, useTransition } from "react";
import { STATUS_LABELS, STATUSES, type LeadStatus } from "@/lib/leads-shared";
import { setLeadStatus } from "../leads/actions";

// A small "move to" menu on each pipeline card. A native select works with keyboard, screen
// readers and touch alike; dragging cards would not.
export function MoveLead({ leadId, name, status }: { leadId: string; name: string; status: LeadStatus }) {
  const [value, setValue] = useState(status);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <label className="sn-visually-hidden" htmlFor={`move-${leadId}`}>Status van {name}</label>
      <select id={`move-${leadId}`} className="sn-input sn-board__move" value={value} disabled={pending} onChange={(e) => {
        const next = e.target.value as LeadStatus;
        const before = value;
        setValue(next);
        setError("");
        start(async () => {
          const r = await setLeadStatus(leadId, next);
          if (!r.ok) { setValue(before); setError(r.message); }
        });
      }}>
        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
      </select>
      {error && <p className="sn-field__hint sn-lead-controls__error" role="alert">{error}</p>}
    </>
  );
}
