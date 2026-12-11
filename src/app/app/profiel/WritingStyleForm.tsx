"use client";

import { useActionState, useState } from "react";
import { saveWritingStyle, type StyleState } from "./actions";

export function WritingStyleForm({ tone, sample, formality }: { tone: string; sample: string; formality: "je" | "u" }) {
  const [state, action, pending] = useActionState<StyleState, FormData>(saveWritingStyle, {});
  const [form, setForm] = useState<"je" | "u">(formality);
  return (
    <form action={action} className="sn-card sn-stack sn-stack--s">
      {state.error && <p className="sn-notice sn-notice--error" role="alert">{state.error}</p>}
      {state.saved && !pending && <p className="sn-notice sn-notice--ok" role="status">Je schrijfstijl is opgeslagen.</p>}
      <div className="sn-field">
        <span className="sn-field__label" id="formality-label">Hoe spreek je bedrijven meestal aan?</span>
        <div className="sn-seg" role="group" aria-labelledby="formality-label">
          {(["je", "u"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={form === f} onClick={() => setForm(f)}>{f}</button>
          ))}
        </div>
        <input type="hidden" name="default_formality" value={form} />
      </div>
      <div className="sn-field">
        <label className="sn-field__label" htmlFor="tone">Je toon in een paar woorden</label>
        <input id="tone" name="tone" className="sn-input" defaultValue={tone} maxLength={500} placeholder="Bijvoorbeeld: nuchter, vriendelijk en direct" />
      </div>
      <div className="sn-field">
        <label className="sn-field__label" htmlFor="writing_sample">Een bericht dat je zelf schreef</label>
        <textarea id="writing_sample" name="writing_sample" className="sn-input sn-input--area" rows={8} defaultValue={sample} maxLength={3000}
          placeholder="Plak hier een mail of LinkedIn-bericht dat je eerder zelf aan een klant stuurde." />
        <span className="sn-field__hint">Seinlo volgt je zinslengte en woordkeus, maar neemt geen inhoud over. Laat namen en gegevens van anderen weg.</span>
      </div>
      <div>
        <button className="sn-btn sn-btn--secondary sn-btn--small" disabled={pending}>{pending ? "Opslaan…" : "Schrijfstijl opslaan"}</button>
      </div>
    </form>
  );
}
