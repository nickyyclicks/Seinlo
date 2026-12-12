"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { refreshCompany } from "./refresh-actions";

const day = (iso: string) => new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "Europe/Amsterdam" }).format(new Date(iso));

// "Controleer opnieuw": checks the company's website again for signals, at most once a week.
export function RefreshButton({ leadId, checkedAt, blocked }: { leadId: string; checkedAt: string | null; blocked: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const nextAt = checkedAt ? new Date(new Date(checkedAt).getTime() + 7 * 864e5) : null;
  const wait = !!nextAt && nextAt.getTime() > Date.now();
  if (blocked) return null;

  return (
    <div className="sn-refresh">
      {wait ? (
        <p className="sn-body-s sn-muted">Website gecontroleerd op {day(checkedAt!)}. Opnieuw controleren kan vanaf {day(nextAt!.toISOString())}.</p>
      ) : (
        <>
          <button type="button" className="sn-btn sn-btn--secondary sn-btn--small" disabled={pending}
            onClick={() => start(async () => setResult(await refreshCompany(leadId)))}>
            <RefreshCw strokeWidth={2} aria-hidden="true" />
            {pending ? "Bezig met controleren" : "Controleer website opnieuw"}
          </button>
          {checkedAt && !result && <p className="sn-body-s sn-muted">Laatst gecontroleerd op {day(checkedAt)}.</p>}
        </>
      )}
      {result && <p className={`sn-body-s${result.ok ? " sn-muted" : " sn-refresh__error"}`} role="status">{result.message}</p>}
    </div>
  );
}
