"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import type { SearchState } from "@/lib/discovery/status";
import { startSearch } from "./search-actions";

const day = (iso: string) =>
  new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Amsterdam" }).format(new Date(iso));

// The weekly "Zoek nieuwe bedrijven" button with what happens next. While Seinlo searches, the page
// asks the server for news every few seconds and shows the companies as soon as they are there.
export function SearchControl({ state, perSearch }: { state: SearchState; perSearch: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);
  const busy = state.running || (started && !state.lastProblem && !error);

  useEffect(() => {
    if (!state.running && !started) return;
    const t = setInterval(() => router.refresh(), 6000);
    return () => clearInterval(t);
  }, [state.running, started, router]);
  // The search finished: stop asking.
  useEffect(() => { if (started && !state.running && (state.lastFound || state.lastProblem)) setStarted(false); }, [started, state]);

  const search = () => {
    setError("");
    start(async () => {
      const res = await startSearch();
      if (!res.ok) { setError(res.message ?? "Het zoeken kon niet starten."); return; }
      setStarted(true);
      router.refresh();
    });
  };

  if (busy) {
    return (
      <p className="sn-today__search-note" role="status">
        Seinlo zoekt nu naar bedrijven die bij je passen en controleert ze op hun eigen website. Dat duurt een paar minuten; je mag deze pagina sluiten.
      </p>
    );
  }

  return (
    <div className="sn-today__search-action">
      {state.lastProblem && (
        <p className="sn-notice sn-notice--error" role="status">
          {state.lastProblem.status === "empty"
            ? "De vorige zoekronde vond geen bedrijven die door de controle kwamen. Die telt niet als je zoekronde van deze week."
            : state.lastProblem.message ?? "De vorige zoekronde lukte niet. Die telt niet als je zoekronde van deze week."}
        </p>
      )}
      {error && <p className="sn-notice sn-notice--error" role="alert">{error}</p>}
      {state.nextAt ? (
        <p className="sn-today__search-note">Je volgende zoekronde kan vanaf {day(state.nextAt)}.</p>
      ) : state.triesLeft === 0 ? (
        <p className="sn-today__search-note">Je hebt deze week drie keer gezocht zonder resultaat. Kijk of je profiel klopt; volgende week kun je weer zoeken.</p>
      ) : (
        <>
          <button type="button" className="sn-btn sn-btn--primary" onClick={search} disabled={pending}>
            <Search strokeWidth={2} aria-hidden="true" />
            {pending ? "Bezig met starten" : `Zoek ${perSearch} nieuwe bedrijven`}
          </button>
          <p className="sn-today__search-note">Eén keer per week. Seinlo zoekt op het web en controleert elk bedrijf op zijn eigen website: KVK-nummer, adres en geen eenmanszaak.</p>
        </>
      )}
    </div>
  );
}
