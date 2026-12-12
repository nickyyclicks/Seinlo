"use client";

import { useState, useTransition } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { FEEDBACK_REASONS, LOST_REASONS, STATUS_DOTS, STATUS_LABELS, STATUSES, euroText, type FeedbackReason, type LeadStatus, type LostReason } from "@/lib/leads-shared";
import { setLeadFeedback } from "../../actions";
import { assignLead, saveDealValue, saveLeadNotes, saveLostReason, setLeadStatus, type ActionResult } from "../actions";

type Props = {
  leadId: string;
  status: LeadStatus;
  feedback: 1 | -1 | null;
  notes: string;
  dealValueCents: number | null;
  lostReason: LostReason | null;
  feedbackReason: FeedbackReason | null;
  assignedTo: string | null;
  team: { id: string; name: string }[];
  userId: string | null;
};

// The pipeline card on a lead: status, who picks it up, deal value, notes and thumbs up/down.
export function LeadControls(p: Props) {
  const [status, setStatus] = useState(p.status);
  const [assigned, setAssigned] = useState(p.assignedTo ?? "");
  const [feedback, setFeedback] = useState(p.feedback);
  const [lostReason, setLostReason] = useState(p.lostReason);
  const [feedbackReason, setFeedbackReason] = useState(p.feedbackReason);
  const [notes, setNotes] = useState(p.notes);
  const [savedNotes, setSavedNotes] = useState(p.notes);
  const [deal, setDeal] = useState(p.dealValueCents === null ? "" : String(p.dealValueCents / 100).replace(".", ","));
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();

  // Runs a save; on failure puts the previous value back and says what went wrong.
  const run = (action: () => Promise<ActionResult>, done: string, undo?: () => void) => {
    setMessage(null);
    start(async () => {
      const res = await action();
      if (res.ok) setMessage({ text: done, error: false });
      else { undo?.(); setMessage({ text: res.message, error: true }); }
    });
  };

  const changeStatus = (s: LeadStatus) => {
    if (s === status) return;
    const before = status;
    setStatus(s);
    run(() => setLeadStatus(p.leadId, s), `Verplaatst naar ${STATUS_LABELS[s]}.`, () => setStatus(before));
  };

  return (
    <section className="sn-card sn-stack sn-stack--s sn-lead-controls" aria-labelledby="h-pipeline">
      <h2 id="h-pipeline" className="sn-section__title">Je pijplijn</h2>

      <div className="sn-chips" role="group" aria-label="Status van deze lead">
        {STATUSES.map((s) => (
          <button key={s} type="button" className="sn-chip" aria-pressed={status === s} disabled={pending} onClick={() => changeStatus(s)}>
            <span className={STATUS_DOTS[s]} aria-hidden="true" />{STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {status === "won" && (
        <form className="sn-field" onSubmit={(e) => { e.preventDefault(); run(() => saveDealValue(p.leadId, deal), deal.trim() ? "Opdrachtwaarde opgeslagen." : "Opdrachtwaarde verwijderd."); }}>
          <label className="sn-field__label" htmlFor="deal">Opdrachtwaarde in euro</label>
          <div className="sn-inline">
            <input id="deal" className="sn-input" inputMode="decimal" value={deal} onChange={(e) => setDeal(e.target.value)} placeholder="Bijvoorbeeld 2.500" maxLength={16} />
            <button className="sn-btn sn-btn--secondary sn-btn--small" type="submit" disabled={pending}>Bewaar</button>
          </div>
          <p className="sn-field__hint">Telt mee in &quot;Verdiend met Seinlo&quot;.{p.dealValueCents ? ` Nu: ${euroText(p.dealValueCents)}.` : ""}</p>
        </form>
      )}

      {status === "lost" && (
        <div className="sn-field">
          <span className="sn-field__label" id="lost-label">Waarom verloren?</span>
          <div className="sn-chips sn-chips--small" role="group" aria-labelledby="lost-label">
            {(Object.keys(LOST_REASONS) as LostReason[]).map((r) => (
              <button key={r} type="button" className="sn-chip" aria-pressed={lostReason === r} disabled={pending} onClick={() => {
                const before = lostReason; const next = lostReason === r ? null : r; setLostReason(next);
                run(() => saveLostReason(p.leadId, next), next ? "Reden opgeslagen." : "Reden verwijderd.", () => setLostReason(before));
              }}>{LOST_REASONS[r]}</button>
            ))}
          </div>
          <p className="sn-field__hint">Zo zie je bij Resultaten waar leads op afketsen.</p>
        </div>
      )}

      {p.team.length > 1 && (
        <div className="sn-field">
          <label className="sn-field__label" htmlFor="assigned">Wie pakt dit op?</label>
          <select id="assigned" className="sn-input" value={assigned} disabled={pending} onChange={(e) => {
            const before = assigned;
            const next = e.target.value;
            setAssigned(next);
            run(() => assignLead(p.leadId, next || null), next ? `Opgepakt door ${p.team.find((t) => t.id === next)?.name ?? "collega"}.` : "Niemand toegewezen.", () => setAssigned(before));
          }}>
            <option value="">Nog niemand</option>
            {p.team.map((t) => <option key={t.id} value={t.id}>{t.id === p.userId ? `${t.name} (jij)` : t.name}</option>)}
          </select>
        </div>
      )}

      <form className="sn-field" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await saveLeadNotes(p.leadId, notes); if (r.ok) setSavedNotes(notes); return r; }, "Notitie opgeslagen."); }}>
        <label className="sn-field__label" htmlFor="notes">Notities</label>
        <textarea id="notes" className="sn-input sn-input--area" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} placeholder="Wat is er besproken, wat is de volgende stap?" />
        {notes !== savedNotes && <button className="sn-btn sn-btn--secondary sn-btn--small sn-lead-controls__save" type="submit" disabled={pending}>Notitie opslaan</button>}
      </form>

      <div className="sn-lead-controls__votes">
        <span className="sn-body-s sn-muted">Goede lead?</span>
        <span className="sn-today__votes" role="group" aria-label="Is dit een goede lead?">
          {([1, -1] as const).map((v) => (
            <button key={v} type="button" className="sn-iconbtn" aria-pressed={feedback === v} aria-label={v === 1 ? "Goede lead" : "Geen goede lead"} disabled={pending}
              onClick={() => { const before = feedback; const next = feedback === v ? null : v; setFeedback(next); setFeedbackReason(null); run(async () => { const r = await setLeadFeedback(p.leadId, next); return r.ok ? { ok: true } : { ok: false, message: r.message ?? "Opslaan lukte niet." }; }, "Bedankt, Seinlo leert hiervan.", () => setFeedback(before)); }}>
              {v === 1 ? <ThumbsUp strokeWidth={2} aria-hidden="true" /> : <ThumbsDown strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
        </span>
      </div>

      {feedback === -1 && (
        <div className="sn-chips sn-chips--small" role="group" aria-label="Waarom geen goede lead?">
          {(Object.keys(FEEDBACK_REASONS) as FeedbackReason[]).map((r) => (
            <button key={r} type="button" className="sn-chip" aria-pressed={feedbackReason === r} disabled={pending} onClick={() => {
              const before = feedbackReason; const next = feedbackReason === r ? null : r; setFeedbackReason(next);
              run(async () => { const res = await setLeadFeedback(p.leadId, -1, next); return res.ok ? { ok: true } : { ok: false, message: res.message ?? "Opslaan lukte niet." }; }, "Bedankt, Seinlo leert hiervan.", () => setFeedbackReason(before));
            }}>{FEEDBACK_REASONS[r]}</button>
          ))}
        </div>
      )}

      <p className={`sn-field__hint${message?.error ? " sn-lead-controls__error" : ""}`} role="status" aria-live="polite">{message?.text ?? ""}</p>
    </section>
  );
}
