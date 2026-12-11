"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { COMPANY_SIZES, PROVINCES, type AgencyProfile, type CompanySize, type Province, type ProfileInput } from "@/lib/agency-profile";
import type { CheckedQuote } from "@/lib/ai/analyse-agency";
import { analyseWebsite, saveProfile, type AnalyseState } from "./actions";

type Done = Extract<AnalyseState, { status: "done" }>;

// Fills the form with what Claude found. Only findings backed by a quote that really appears on the
// website are filled in directly; the rest is offered as a suggestion the user can add.
function applyAnalysis(p: ProfileInput, a: Done): ProfileInput {
  const r = a.result;
  const backed = (q: CheckedQuote[]) => q.some((x) => x.verified);
  const regionsBacked = backed(r.regions.quotes);
  return {
    ...p,
    website: a.website,
    analysis_id: a.analysisId,
    services: r.services.filter((s) => s.quote.verified).map((s) => s.name),
    target_audience: r.target_audience.text,
    positioning: r.positioning.text,
    tone: r.tone_of_voice.text,
    default_formality: r.tone_of_voice.formality,
    ideal_clients: r.ideal_customers.description,
    ideal_sectors: r.ideal_customers.sectors,
    ideal_sizes: r.ideal_customers.sizes,
    provinces: regionsBacked ? (r.regions.provinces as Province[]) : p.provinces,
    whole_country: regionsBacked ? r.regions.whole_country : p.whole_country,
  };
}

export function Onboarding({ agencyName, initial, aiAvailable }: { agencyName: string; initial: AgencyProfile; aiAvailable: boolean }) {
  const editing = Boolean(initial.onboarded_at);
  const start: ProfileInput = { ...initial };
  delete (start as Partial<AgencyProfile>).onboarded_at;
  const [step, setStep] = useState<"website" | "review">(editing ? "review" : "website");
  const [profile, setProfile] = useState<ProfileInput>(start);
  const [analysis, setAnalysis] = useState<Done | null>(null);
  const [state, analyse, analysing] = useActionState(analyseWebsite, { status: "idle" } as AnalyseState);

  useEffect(() => {
    if (state.status !== "done") return;
    setAnalysis(state);
    setProfile((p) => applyAnalysis(p, state));
    setStep("review");
    window.scrollTo({ top: 0 });
  }, [state]);

  if (step === "website") {
    const website = state.status === "error" ? state.website : profile.website;
    return (
      <div className="sn-ob">
        <Progress step={1} />
        <header className="sn-ob__head">
          <h1 className="sn-display-l">Wat doet {agencyName}?</h1>
          <p className="sn-lead-text sn-muted">
            Seinlo zoekt elke dag bedrijven die nu hulp nodig hebben. Om de juiste te vinden, moet het eerst weten wat je aanbiedt, voor wie en waar.
          </p>
        </header>

        {aiAvailable ? (
          <form action={analyse} className="sn-block sn-block--signal sn-ob-start" aria-busy={analysing}>
            {analysing ? (
              <Reading />
            ) : (
              <>
                <div className="sn-field">
                  <label className="sn-field__label" htmlFor="website">Het adres van je website</label>
                  <div className="sn-ob-start__row">
                    <input id="website" name="website" className="sn-input sn-ob-start__input" defaultValue={website}
                      placeholder="jouwbureau.nl" inputMode="url" autoComplete="url" required />
                    <button type="submit" className="sn-btn sn-btn--primary">Lees mijn website</button>
                  </div>
                </div>
                {state.status === "error" && <p className="sn-notice sn-notice--error" role="alert">{state.message}</p>}
              </>
            )}
          </form>
        ) : (
          <div className="sn-block sn-block--signal sn-ob-start">
            <p className="sn-body">De automatische analyse staat nog niet aan. Je vult je profiel nu zelf in, dat duurt een paar minuten.</p>
            <div><button type="button" className="sn-btn sn-btn--primary" onClick={() => setStep("review")}>Profiel invullen</button></div>
          </div>
        )}

        {aiAvailable && (
          <>
            <ol className="sn-ob-how" aria-label="Zo werkt het">
              <li><span className="sn-ob-how__num">1</span><span>We lezen je homepage en tot vier pagina&apos;s over je diensten, je werkwijze en contact.</span></li>
              <li><span className="sn-ob-how__num">2</span><span>Claude stelt je profiel voor en laat bij alles zien op welke zin van je site het steunt.</span></li>
              <li><span className="sn-ob-how__num">3</span><span>Jij past aan wat niet klopt. Pas na jouw akkoord gebruikt Seinlo het.</span></li>
            </ol>
            <p className="sn-body-s">
              <button type="button" className="sn-ob-link" disabled={analysing} onClick={() => setStep("review")}>Liever zelf invullen</button>
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <Review
      profile={profile}
      setProfile={setProfile}
      analysis={analysis}
      editing={editing}
      onReanalyse={aiAvailable ? () => setStep("website") : undefined}
    />
  );
}

function Review({ profile, setProfile, analysis, editing, onReanalyse }: {
  profile: ProfileInput;
  setProfile: React.Dispatch<React.SetStateAction<ProfileInput>>;
  analysis: Done | null;
  editing: boolean;
  onReanalyse?: () => void;
}) {
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const set = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => setProfile((p) => ({ ...p, [key]: value }));
  const r = analysis?.result;
  const extraServices = r?.services.filter((s) => !s.quote.verified && !profile.services.some((x) => x.toLowerCase() === s.name.toLowerCase())) ?? [];

  const save = () => {
    setError(null);
    startSaving(async () => {
      const res = await saveProfile(profile);
      if (res.status === "error") setError(res);
    });
  };
  const fieldError = (f: string) => (error?.field === f ? error.message : null);

  const services = <TagList label="Diensten" values={profile.services} onChange={(v) => set("services", v)} placeholder="Bijvoorbeeld: SEO" max={20}
    error={fieldError("services")} />;

  return (
    <div className="sn-ob">
      {!editing && <Progress step={2} />}
      <header className="sn-ob__head">
        <h1 className="sn-display-l">{editing ? "Wat Seinlo over je weet" : "Klopt dit?"}</h1>
        <p className="sn-lead-text sn-muted">
          {analysis
            ? `Claude las ${analysis.pages.length} pagina${analysis.pages.length === 1 ? "" : "'s"} van ${hostOf(analysis.website)}. Pas aan wat niet klopt, daarna zoekt Seinlo op basis van dit profiel.`
            : "Seinlo zoekt en beoordeelt leads op basis van dit profiel. Hoe preciezer je bent, hoe beter de leads passen."}
        </p>
      </header>

      <div className="sn-ob-review">
        <div className="sn-card sn-ob-form">
          {analysis && r && r.not_found.length > 0 && (
            <p className="sn-notice">Niet gevonden op je website: {r.not_found.join(", ").toLowerCase()}. Vul dit zelf aan.</p>
          )}

          <section className="sn-ob-part" aria-labelledby="h-services">
            <h2 id="h-services" className="sn-section__title">Wat je aanbiedt</h2>
            {services}
            {extraServices.length > 0 && (
              <div className="sn-stack sn-stack--s">
                <p className="sn-body-s sn-muted">Claude noemde ook deze diensten, maar ze staan niet letterlijk op je site. Voeg ze toe als ze kloppen.</p>
                <div className="sn-chips">
                  {extraServices.map((s) => (
                    <button key={s.name} type="button" className="sn-chip" onClick={() => set("services", [...profile.services, s.name])}>
                      <Plus size={18} strokeWidth={2} aria-hidden="true" />{s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {r && <Sources quotes={r.services.filter((s) => s.quote.verified).map((s) => s.quote)} />}
          </section>

          <section className="sn-ob-part" aria-labelledby="h-ideal">
            <h2 id="h-ideal" className="sn-section__title">Wie je wilt bereiken</h2>
            {r && <p className="sn-body-s sn-muted">Voorstel van Claude. {r.ideal_customers.reasoning}</p>}
            <TagList label="Sectoren" values={profile.ideal_sectors} onChange={(v) => set("ideal_sectors", v)} placeholder="Bijvoorbeeld: horeca" max={20} />
            <div className="sn-field">
              <span className="sn-field__label" id="sizes-label">Bedrijfsgrootte</span>
              <div className="sn-chips" role="group" aria-labelledby="sizes-label">
                {COMPANY_SIZES.map((s) => (
                  <button key={s.id} type="button" className="sn-chip" aria-pressed={profile.ideal_sizes.includes(s.id)}
                    onClick={() => set("ideal_sizes", toggle(profile.ideal_sizes, s.id as CompanySize))}>
                    {s.label}<span className="sn-chip__count">{s.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <Area id="ideal_clients" label="In je eigen woorden" value={profile.ideal_clients} onChange={(v) => set("ideal_clients", v)} max={2000}
              hint="Met welke klanten werk je het liefst, en waarom?" />
          </section>

          <section className="sn-ob-part" aria-labelledby="h-region">
            <h2 id="h-region" className="sn-section__title">Waar je werkt</h2>
            <div className="sn-chips" role="group" aria-labelledby="h-region">
              <button type="button" className="sn-chip" aria-pressed={profile.whole_country} onClick={() => set("whole_country", !profile.whole_country)}>
                Heel Nederland
              </button>
              {PROVINCES.map((p) => (
                <button key={p} type="button" className="sn-chip" aria-pressed={!profile.whole_country && profile.provinces.includes(p)}
                  disabled={profile.whole_country} onClick={() => set("provinces", toggle(profile.provinces, p))}>
                  {p}
                </button>
              ))}
            </div>
            {fieldError("provinces") && <p className="sn-field__hint sn-ob-error" role="alert">{fieldError("provinces")}</p>}
            {r && <Sources quotes={r.regions.quotes} />}
          </section>

          <section className="sn-ob-part" aria-labelledby="h-audience">
            <h2 id="h-audience" className="sn-section__title">Hoe je jezelf neerzet</h2>
            <Area id="target_audience" label="Voor wie je nu werkt" value={profile.target_audience} onChange={(v) => set("target_audience", v)} max={2000}
              error={fieldError("target_audience")} />
            {r && <Sources quotes={r.target_audience.quotes} />}
            <Area id="positioning" label="Waarom klanten voor jou kiezen" value={profile.positioning} onChange={(v) => set("positioning", v)} max={2000} />
            {r && <Sources quotes={r.positioning.quotes} />}
          </section>

          <section className="sn-ob-part" aria-labelledby="h-tone">
            <h2 id="h-tone" className="sn-section__title">Hoe je klinkt</h2>
            <div className="sn-field">
              <label className="sn-field__label" htmlFor="tone">Schrijfstijl</label>
              <input id="tone" className="sn-input" value={profile.tone} maxLength={500} placeholder="Bijvoorbeeld: nuchter, warm en direct"
                onChange={(e) => set("tone", e.target.value)} />
              <p className="sn-field__hint">Seinlo schrijft je eerste berichten aan leads in deze stijl.</p>
            </div>
            <div className="sn-field">
              <span className="sn-field__label" id="formality-label">Nieuwe klanten spreek je aan met</span>
              <div className="sn-seg" role="group" aria-labelledby="formality-label">
                {(["je", "u"] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={profile.default_formality === f} onClick={() => set("default_formality", f)}>{f}</button>
                ))}
              </div>
            </div>
            {r && <Sources quotes={r.tone_of_voice.quotes} />}
            <div className="sn-field">
              <label className="sn-field__label" htmlFor="website-review">Website</label>
              <input id="website-review" className="sn-input" value={profile.website} maxLength={300} placeholder="jouwbureau.nl"
                onChange={(e) => set("website", e.target.value)} />
            </div>
          </section>
        </div>

        <div className="sn-ob-side">
          <SearchSentence profile={profile} />
          <div className="sn-ob-actions">
            {error && <p className="sn-notice sn-notice--error" role="alert">{error.message}</p>}
            <button type="button" className="sn-btn sn-btn--primary sn-btn--block" onClick={save} disabled={saving}>
              {saving ? "Bezig met opslaan" : editing ? "Wijzigingen opslaan" : "Profiel opslaan"}
            </button>
            {onReanalyse && (
              <button type="button" className="sn-btn sn-btn--ghost sn-btn--block" onClick={onReanalyse} disabled={saving}>
                {analysis || editing ? "Website opnieuw laten lezen" : "Terug"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// The memorable part of the screen: the search Seinlo will run, written out as one sentence
// that changes while the profile is edited.
function SearchSentence({ profile }: { profile: ProfileInput }) {
  const sizes = COMPANY_SIZES.filter((s) => profile.ideal_sizes.includes(s.id)).map((s) => s.label.toLowerCase());
  const region = profile.whole_country ? ["heel Nederland"] : profile.provinces;
  const slot = (items: string[], empty: string) =>
    items.length ? <mark className="sn-ob-q">{joinNl(items)}</mark> : <mark className="sn-ob-q sn-ob-q--empty">{empty}</mark>;
  return (
    <section className="sn-block sn-block--signal sn-ob-sentence" aria-labelledby="h-search" aria-live="polite">
      <h2 id="h-search" className="sn-body-s sn-ob-sentence__label">Zo zoekt Seinlo straks voor je</h2>
      <p className="sn-ob-sentence__text">
        {sizes.length ? slot([capitalize(joinNl(sizes))], "") : "Bedrijven"}{" "}
        {profile.ideal_sectors.length > 0 && <>in {slot(profile.ideal_sectors, "")} </>}
        in {slot(region, "welke regio?")} die nu hulp kunnen gebruiken bij {slot(profile.services, "welke diensten?")}.
      </p>
    </section>
  );
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function joinNl(items: string[]) {
  if (items.length <= 1) return items.join("");
  if (items.length > 4) return `${items.slice(0, 3).join(", ")} en nog ${items.length - 3}`;
  return `${items.slice(0, -1).join(", ")} en ${items[items.length - 1]}`;
}

function Progress({ step }: { step: 1 | 2 }) {
  return (
    <ol className="sn-ob-progress" aria-label="Voortgang">
      {["Je website", "Controleren"].map((label, i) => (
        <li key={label} aria-current={step === i + 1 ? "step" : undefined} data-done={step > i + 1 || undefined}>{label}</li>
      ))}
    </ol>
  );
}

// Shown while the website is read. Counts the real seconds; it does not pretend to know the progress.
function Reading() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="sn-ob-reading" role="status" aria-live="polite">
      <span className="sn-ob-reading__dots" aria-hidden="true"><i /><i /><i /></span>
      <div>
        <p className="sn-title">Claude leest je website</p>
        <p className="sn-body-s sn-muted">Meestal duurt dit 20 tot 60 seconden. Je kunt deze pagina open laten. ({seconds} s)</p>
      </div>
    </div>
  );
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

function Area({ id, label, value, onChange, max, hint, error }: {
  id: string; label: string; value: string; onChange: (v: string) => void; max: number; hint?: string; error?: string | null;
}) {
  return (
    <div className={`sn-field${error ? " sn-field--error" : ""}`}>
      <label className="sn-field__label" htmlFor={id}>{label}</label>
      <textarea id={id} className="sn-input sn-input--area" rows={3} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />
      {(error || hint) && <p className="sn-field__hint">{error ?? hint}</p>}
    </div>
  );
}

function TagList({ label, values, onChange, placeholder, max, error }: {
  label: string; values: string[]; onChange: (v: string[]) => void; placeholder: string; max: number; error?: string | null;
}) {
  const [draft, setDraft] = useState("");
  const id = `add-${label.toLowerCase()}`;
  const add = () => {
    const v = draft.trim().slice(0, 80);
    if (!v || values.length >= max || values.some((x) => x.toLowerCase() === v.toLowerCase())) return setDraft("");
    onChange([...values, v]);
    setDraft("");
  };
  return (
    <div className={`sn-field${error ? " sn-field--error" : ""}`}>
      <label className="sn-field__label" htmlFor={id}>{label}</label>
      {values.length > 0 && (
        <ul className="sn-chips sn-taglist" aria-label={label}>
          {values.map((v) => (
            <li key={v}>
              <button type="button" className="sn-chip" aria-pressed="true" aria-label={`${v} verwijderen`} onClick={() => onChange(values.filter((x) => x !== v))}>
                {v}<X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="sn-taglist__add">
        <input id={id} className="sn-input" value={draft} placeholder={placeholder} maxLength={80}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className="sn-btn sn-btn--secondary" onClick={add} disabled={!draft.trim()}>Toevoegen</button>
      </div>
      {error && <p className="sn-field__hint">{error}</p>}
    </div>
  );
}

// Shows where on the website each finding came from, so every suggestion can be checked.
function Sources({ quotes }: { quotes: CheckedQuote[] }) {
  if (quotes.length === 0) return <p className="sn-body-s sn-muted">Hier vond Claude niets over op je website.</p>;
  const verified = quotes.filter((q) => q.verified).length;
  return (
    <details className="sn-sources">
      <summary>Waar Claude dit vond ({verified} van {quotes.length} letterlijk op je site)</summary>
      <ul>
        {quotes.map((q, i) => (
          <li key={i}>
            <q>{q.quote}</q>
            <span className="sn-sources__meta">
              <a href={q.source_url} target="_blank" rel="noopener noreferrer">{pathOf(q.source_url)}</a>
              {!q.verified && <span className="sn-sources__warn">Niet letterlijk gevonden op je site. Controleer dit.</span>}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function pathOf(url: string) {
  try { const u = new URL(url); return u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname); } catch { return url; }
}

