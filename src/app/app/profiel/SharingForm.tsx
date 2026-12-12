"use client";

import { useState, useTransition } from "react";
import { saveSharing } from "./actions";

export function SharingForm({ share }: { share: boolean }) {
  const [on, setOn] = useState(share);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pick = (next: boolean) => {
    if (next === on) return;
    const before = on;
    setOn(next);
    setMsg(null);
    start(async () => {
      const res = await saveSharing(next);
      if (!res.ok) { setOn(before); setMsg("Opslaan lukte niet. Probeer het opnieuw."); }
      else setMsg(next ? "Je bureau telt weer anoniem mee." : "Je bureau telt niet meer mee.");
    });
  };
  return (
    <div className="sn-card sn-stack sn-stack--s">
      <p className="sn-body-s">
        Seinlo telt van alle bureaus anoniem op hoe vaak leads gewonnen worden, per signaal, branche, grootte en score. Je ziet die totalen bij Resultaten.
        Er gaan nooit klantnamen, bedragen, notities of je bureaunaam mee, en een groep wordt pas getoond bij minstens 5 bureaus en 40 leads.
      </p>
      <div className="sn-seg" role="group" aria-label="Anoniem meetellen">
        <button type="button" aria-pressed={on} disabled={pending} onClick={() => pick(true)}>Tel anoniem mee</button>
        <button type="button" aria-pressed={!on} disabled={pending} onClick={() => pick(false)}>Niet meetellen</button>
      </div>
      <p className="sn-field__hint" role="status" aria-live="polite">{msg ?? ""}</p>
    </div>
  );
}
