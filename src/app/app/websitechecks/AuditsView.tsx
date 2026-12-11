"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Copy, ExternalLink, Gauge, Trash2 } from "lucide-react";
import { dayText } from "@/lib/leads-shared";
import type { AuditListItem } from "@/lib/audit/store";
import { createAudit, deleteAudit } from "./actions";

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

export function CopyAuditLink({ url, small = true }: { url: string; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={`sn-btn sn-btn--ghost${small ? " sn-btn--small" : ""}`}
      onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Gekopieerd" : "Kopieer link"}
    </button>
  );
}

export function viewsText(a: Pick<AuditListItem, "views" | "lastViewedAt">) {
  if (!a.views) return "Nog niet bekeken";
  return `${a.views} keer bekeken, laatst ${dayText(a.lastViewedAt!).toLowerCase()}`;
}

export function AuditsView({ audits, origin, brandingDone }: { audits: AuditListItem[]; origin: string; brandingDone: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [running, start] = useTransition();
  const [, startDelete] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreated(null);
    start(async () => {
      const res = await createAudit({ url });
      if (!res.ok) return setError(res.message);
      setUrl("");
      setCreated(`${origin}/check/${res.token}`);
      router.refresh();
    });
  };

  return (
    <div className="sn-wide sn-stack">
      <header className="sn-stack sn-stack--s">
        <h1 className="sn-display-l">Websitechecks</h1>
        <p className="sn-body sn-muted">Een rapport over de website van een prospect, met echte metingen van Google en Seinlo, in je eigen huisstijl. Je stuurt de link zelf.</p>
      </header>

      <form className="sn-card sn-stack sn-stack--s" onSubmit={submit}>
        <div className="sn-field">
          <label className="sn-field__label" htmlFor="audit-url">Webadres</label>
          <div className="sn-auditform">
            <input id="audit-url" className="sn-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="bijvoorbeeld bakkerijjansen.nl" maxLength={300} required disabled={running} />
            <button className="sn-btn sn-btn--primary" disabled={running || !url.trim()}>
              <Gauge aria-hidden="true" />
              {running ? "Bezig met meten…" : "Maak websitecheck"}
            </button>
          </div>
          <span className="sn-field__hint" aria-live="polite">
            {running ? "Google meet de site op een telefoon en een computer. Dat duurt meestal 20 tot 60 seconden." : "Seinlo meet snelheid, mobiel gebruik en vindbaarheid, en maakt schermafbeeldingen."}
          </span>
        </div>
        {error && <p className="sn-notice sn-notice--error" role="alert">{error}</p>}
        {created && (
          <div className="sn-notice sn-notice--ok sn-auditdone" role="status">
            <span>De websitecheck staat klaar.</span>
            <span className="sn-auditdone__actions">
              <a className="sn-btn sn-btn--ghost sn-btn--small" href={created} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />Bekijk</a>
              <CopyAuditLink url={created} />
            </span>
          </div>
        )}
        {!brandingDone && (
          <p className="sn-body-s sn-muted">Tip: zet eerst je logo, kleur en contactgegevens bij <Link className="sn-link" href="/app/profiel#h-brand">Profiel</Link>.</p>
        )}
      </form>

      <section className="sn-stack sn-stack--s" aria-labelledby="h-audits">
        <div className="sn-section"><h2 id="h-audits" className="sn-section__title">Gemaakte checks</h2></div>
        {audits.length === 0 ? (
          <div className="sn-card"><p className="sn-body sn-muted">Nog geen websitechecks. Vul hierboven een webadres in, of maak er een vanaf de pagina van een lead.</p></div>
        ) : (
          <ul className="sn-list sn-audits">
            {audits.map((a) => {
              const link = `${origin}/check/${a.token}`;
              return (
                <li key={a.id} className="sn-row sn-audits__row">
                  <div className="sn-row__main">
                    <p className="sn-row__title">
                      {a.leadId ? <Link className="sn-link" href={`/app/leads/${a.leadId}`}>{a.companyName ?? host(a.url)}</Link> : (a.companyName ?? host(a.url))}
                    </p>
                    <p className="sn-row__sub">
                      {[a.companyName ? host(a.url) : null, `gemaakt ${dayText(a.createdAt).toLowerCase()}`, a.mobileScore != null ? `snelheid mobiel ${a.mobileScore}` : null].filter(Boolean).join(", ")}
                    </p>
                    <p className={`sn-row__sub${a.views ? " sn-audits__seen" : ""}`}>{viewsText(a)}</p>
                  </div>
                  <div className="sn-audits__actions">
                    <a className="sn-btn sn-btn--ghost sn-btn--small" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />Bekijk</a>
                    <CopyAuditLink url={link} />
                    <button type="button" className="sn-btn sn-btn--ghost sn-btn--small" aria-label={`Verwijder de check van ${a.companyName ?? host(a.url)}`}
                      onClick={() => {
                        if (!window.confirm("Deze websitecheck verwijderen? De link werkt daarna niet meer.")) return;
                        startDelete(async () => { await deleteAudit(a.id); router.refresh(); });
                      }}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
