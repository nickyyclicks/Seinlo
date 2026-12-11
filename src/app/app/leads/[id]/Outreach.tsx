"use client";

import { useState, useTransition } from "react";
import { Check, Copy, PenLine, RotateCcw, TriangleAlert } from "lucide-react";
import type { OutreachDraft, OutreachVersion } from "@/lib/outreach/store";
import { dayText } from "@/lib/leads-shared";
import { generateOutreach, saveOutreachVersion } from "./outreach-actions";

type Texts = Pick<OutreachVersion, "subject" | "body" | "followUp" | "callScript">;
const textsOf = (v: OutreachVersion | null): Texts => ({ subject: v?.subject ?? "", body: v?.body ?? "", followUp: v?.followUp ?? "", callScript: v?.callScript ?? "" });
const rowsFor = (t: string, min = 4) => Math.min(22, Math.max(min, t.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 64)), 0) + 1));

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="sn-btn sn-btn--ghost sn-btn--small"
      disabled={!text.trim()}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Gekopieerd" : "Kopieer"}
      <span className="sn-visually-hidden"> {label}</span>
    </button>
  );
}

export function Outreach({ leadId, initial, defaultFormality, blocked }: {
  leadId: string;
  initial: OutreachDraft | null;
  defaultFormality: "je" | "u";
  blocked: "non_mailing" | "no_signals" | null;
}) {
  const [draft, setDraft] = useState(initial);
  const [form, setForm] = useState<"je" | "u">(defaultFormality);
  const [texts, setTexts] = useState({ je: textsOf(initial?.je ?? null), u: textsOf(initial?.u ?? null) });
  const [saved, setSaved] = useState({ je: textsOf(initial?.je ?? null), u: textsOf(initial?.u ?? null) });
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [writing, startWriting] = useTransition();
  const [saving, startSaving] = useTransition();

  const dirty = (f: "je" | "u") => JSON.stringify(texts[f]) !== JSON.stringify(saved[f]);
  const anyDirty = dirty("je") || dirty("u");
  const t = texts[form];
  const set = (key: keyof Texts) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setStatus(null);
    setTexts((prev) => ({ ...prev, [form]: { ...prev[form], [key]: e.target.value } }));
  };

  const write = () => {
    if (anyDirty && !window.confirm("Je aanpassingen zijn nog niet opgeslagen. Toch nieuwe berichten laten schrijven?")) return;
    setError(null);
    setStatus(null);
    startWriting(async () => {
      const res = await generateOutreach(leadId);
      if (!res.ok) return setError(res.message);
      const fresh = { je: textsOf(res.draft.je), u: textsOf(res.draft.u) };
      setDraft(res.draft);
      setTexts(fresh);
      setSaved(fresh);
    });
  };

  const save = () => {
    setError(null);
    startSaving(async () => {
      for (const f of ["je", "u"] as const) {
        const id = draft?.[f]?.id;
        if (!id || !dirty(f)) continue;
        const res = await saveOutreachVersion(id, texts[f]);
        if (!res.ok) return setError(res.message);
        setSaved((prev) => ({ ...prev, [f]: texts[f] }));
      }
      setStatus("Je aanpassingen zijn opgeslagen.");
    });
  };

  if (blocked) {
    return (
      <section className="sn-stack sn-stack--s" aria-labelledby="h-outreach">
        <div className="sn-section"><h2 id="h-outreach" className="sn-section__title">Eerste contact</h2></div>
        <div className="sn-card">
          <p className="sn-body sn-muted">
            {blocked === "non_mailing"
              ? "Voor dit bedrijf schrijft Seinlo geen berichten, omdat het bij de KVK heeft aangegeven geen ongevraagde reclame te willen."
              : "Zodra er een actueel signaal is, kan Seinlo hier een eerste bericht voor je schrijven."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="sn-stack sn-stack--s" aria-labelledby="h-outreach">
      <div className="sn-section"><h2 id="h-outreach" className="sn-section__title">Eerste contact</h2></div>

      {!draft ? (
        <div className="sn-card sn-stack sn-stack--s">
          <p className="sn-body">
            Seinlo schrijft een eerste bericht, een opvolgbericht en een kort belscript. Alleen op basis van de signalen hierboven, in je eigen schrijfstijl.
          </p>
          {error && <p className="sn-notice sn-notice--error" role="alert">{error}</p>}
          <div>
            <button type="button" className="sn-btn sn-btn--primary" onClick={write} disabled={writing}>
              <PenLine aria-hidden="true" />
              {writing ? "Bezig met schrijven…" : "Schrijf berichten"}
            </button>
          </div>
          <p className="sn-body-s sn-muted" aria-live="polite">
            {writing ? "Dit duurt meestal 20 tot 40 seconden." : "Seinlo verstuurt niets. Je kopieert de tekst en stuurt hem zelf."}
          </p>
        </div>
      ) : (
        <div className="sn-card sn-stack sn-outreach">
          <div className="sn-outreach__head">
            <div className="sn-seg" role="group" aria-label="Aanspreekvorm">
              {(["je", "u"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={form === f} onClick={() => setForm(f)}>{f}</button>
              ))}
            </div>
            <button type="button" className="sn-btn sn-btn--ghost sn-btn--small" onClick={write} disabled={writing || saving}>
              <RotateCcw aria-hidden="true" />
              {writing ? "Bezig met schrijven…" : "Opnieuw schrijven"}
            </button>
          </div>

          {error && <p className="sn-notice sn-notice--error" role="alert">{error}</p>}

          {draft.explanation && (
            <div className="sn-outreach__why">
              <h3 className="sn-outreach__label">Waarom nu</h3>
              <p className="sn-body">{draft.explanation}</p>
            </div>
          )}

          {draft.warnings.length > 0 && (
            <div className="sn-notice sn-notice--warn" role="note">
              <TriangleAlert strokeWidth={2} aria-hidden="true" />
              <div>
                <p>Lees dit even na voordat je het verstuurt:</p>
                <ul className="sn-outreach__warnings">{draft.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            </div>
          )}

          <div className="sn-field">
            <div className="sn-outreach__row">
              <label className="sn-outreach__label" htmlFor="o-subject">Onderwerp</label>
              <CopyButton text={t.subject} label="onderwerp" />
            </div>
            <input id="o-subject" className="sn-input" value={t.subject} onChange={set("subject")} maxLength={200} />
          </div>

          <div className="sn-field">
            <div className="sn-outreach__row">
              <label className="sn-outreach__label" htmlFor="o-body">Eerste bericht</label>
              <CopyButton text={t.body} label="eerste bericht" />
            </div>
            <textarea id="o-body" className="sn-input sn-input--area sn-outreach__text" rows={rowsFor(t.body, 8)} value={t.body} onChange={set("body")} maxLength={4000} />
          </div>

          <div className="sn-field">
            <div className="sn-outreach__row">
              <label className="sn-outreach__label" htmlFor="o-follow">Opvolgbericht</label>
              <CopyButton text={t.followUp} label="opvolgbericht" />
            </div>
            <textarea id="o-follow" className="sn-input sn-input--area sn-outreach__text" rows={rowsFor(t.followUp)} value={t.followUp} onChange={set("followUp")} maxLength={4000} />
            <span className="sn-field__hint">Voor als je na een paar werkdagen nog niets gehoord hebt.</span>
          </div>

          <div className="sn-field">
            <div className="sn-outreach__row">
              <label className="sn-outreach__label" htmlFor="o-call">Belscript</label>
              <CopyButton text={t.callScript} label="belscript" />
            </div>
            <textarea id="o-call" className="sn-input sn-input--area sn-outreach__text" rows={rowsFor(t.callScript, 6)} value={t.callScript} onChange={set("callScript")} maxLength={4000} />
          </div>

          <div className="sn-outreach__save">
            <button type="button" className="sn-btn sn-btn--secondary sn-btn--small" onClick={save} disabled={!anyDirty || saving || writing}>
              {saving ? "Opslaan…" : "Aanpassingen opslaan"}
            </button>
            <p className="sn-body-s sn-muted" aria-live="polite">
              {status ?? (anyDirty ? "Je hebt aanpassingen die nog niet zijn opgeslagen." : `Geschreven ${dayText(draft.createdAt).toLowerCase()}${draft.editedAt ? ", daarna door jou aangepast" : ""}.`)}
            </p>
          </div>

          {draft.facts.length > 0 && (
            <details className="sn-sources">
              <summary>Waar deze berichten op gebaseerd zijn</summary>
              <ul>
                {draft.facts.map((f) => (
                  <li key={f.id}>
                    <span>{f.text}</span>
                    {f.url && (
                      <a className="sn-link sn-sources__meta" href={f.url} target="_blank" rel="noopener noreferrer nofollow">
                        {f.url}<span className="sn-visually-hidden"> (opent in nieuw venster)</span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <p className="sn-body-s sn-muted">Seinlo verstuurt niets. Kopieer de tekst en stuur hem zelf vanuit je eigen mail, LinkedIn of telefoon.</p>
        </div>
      )}
    </section>
  );
}
