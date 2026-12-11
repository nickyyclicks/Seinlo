import Link from "next/link";
import { CircleCheck, CircleHelp, CircleX, Globe, Mail, Phone, TriangleAlert } from "lucide-react";
import { GROUP_LABELS, summary, type Check, type Group, type Status } from "@/lib/audit/build";
import { brandColor, brandTextColor, textOn } from "@/lib/audit/brand";
import type { PublicAudit } from "@/lib/audit/public";

// The website check as the recipient sees it. Only shows what was measured.

export const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const longDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const webHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);

const STATUS: Record<Status, { word: string; Icon: typeof CircleCheck }> = {
  good: { word: "Goed", Icon: CircleCheck },
  warn: { word: "Kan beter", Icon: TriangleAlert },
  bad: { word: "Aandacht nodig", Icon: CircleX },
  unknown: { word: "Niet gemeten", Icon: CircleHelp },
};

function Pill({ status }: { status: Status }) {
  const { word, Icon } = STATUS[status];
  return <span className={`sn-ac-pill sn-ac-pill--${status}`}><Icon strokeWidth={2} aria-hidden="true" />{word}</span>;
}

function Score({ label, value, note }: { label: string; value: number | null; note: string }) {
  const status: Status = value == null ? "unknown" : value >= 90 ? "good" : value >= 50 ? "warn" : "bad";
  const r = 34;
  const length = 2 * Math.PI * r;
  return (
    <div className="sn-ac-score">
      <div className={`sn-ac-score__ring sn-ac-score__ring--${status}`}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r={r} className="sn-ac-score__track" />
          {value != null && <circle cx="40" cy="40" r={r} className="sn-ac-score__arc" strokeDasharray={`${(value / 100) * length} ${length}`} />}
        </svg>
        <span className="sn-ac-score__value">{value ?? "–"}</span>
      </div>
      <div>
        <p className="sn-ac-score__label">{label}</p>
        <p className="sn-ac-score__note">{value == null ? "Niet gemeten" : `${STATUS[status].word} (90 of hoger is goed)`}</p>
        <p className="sn-ac-score__note">{note}</p>
      </div>
    </div>
  );
}

function CheckRow({ c }: { c: Check }) {
  return (
    <li className="sn-ac-check">
      <span className="sn-ac-check__label">{c.label}</span>
      <span className="sn-ac-check__value">{c.value}</span>
      <Pill status={c.status} />
    </li>
  );
}

export function AuditReport({ audit, member }: { audit: PublicAudit; member: boolean }) {
  const { result, agency, screenshots } = audit;
  const brand = brandColor(agency.color);
  const style = { "--brand": brand, "--on-brand": textOn(brand), "--brand-text": brandTextColor(brand) } as React.CSSProperties;
  const host = hostOf(result.finalUrl);
  const subject = audit.companyName ?? host;
  const totals = summary(result.checks);
  const groups: Group[] = ["speed", "mobile", "seo"];
  const hasContact = agency.email || agency.phone || agency.website;

  return (
    <div className="sn-ac" style={style}>
      {member && (
        <p className="sn-ac-preview" role="note">
          Zo ziet de ontvanger deze websitecheck. Jouw eigen bezoeken tellen niet mee. <Link href="/app/websitechecks">Terug naar Seinlo</Link>
        </p>
      )}

      <header className="sn-ac-top">
        <div className="sn-ac-wrap sn-ac-top__inner">
          {agency.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="sn-ac-top__logo" src={agency.logo} alt={agency.name} />
          ) : (
            <span className="sn-ac-top__name">{agency.name}</span>
          )}
          <span className="sn-ac-top__meta">Websitecheck, {longDate(result.measuredAt)}</span>
        </div>
      </header>

      <main className="sn-ac-wrap sn-ac-main">
        <section className="sn-ac-hero" aria-labelledby="ac-title">
          <div className="sn-ac-hero__text">
            <h1 id="ac-title" className="sn-ac-hero__title">Websitecheck voor {subject}</h1>
            <p className="sn-ac-hero__lead">
              {agency.name ? `${agency.name} heeft` : "We hebben"} de homepage van{" "}
              <a href={result.finalUrl} target="_blank" rel="noopener noreferrer nofollow">{host}</a>{" "}
              gemeten op snelheid, gebruik op een telefoon en vindbaarheid in Google. Alle resultaten hieronder zijn echte metingen van {longDate(result.measuredAt)}.
            </p>
            <p className="sn-ac-hero__total"><strong>{totals.good} van de {totals.total}</strong> controles zijn in orde.</p>
          </div>
          {(screenshots.desktop || screenshots.mobile) && (
            <figure className="sn-ac-shots">
              <div className="sn-ac-shots__stage">
              {screenshots.desktop && (
                <div className="sn-ac-shots__desktop">
                  <span className="sn-ac-shots__bar" aria-hidden="true"><i /><i /><i /></span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={screenshots.desktop} alt={`De homepage van ${host} op een computer`} />
                </div>
              )}
              {screenshots.mobile && (
                <div className="sn-ac-shots__mobile">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={screenshots.mobile} alt={`De homepage van ${host} op een telefoon`} />
                </div>
              )}
              </div>
              <figcaption className="sn-ac-shots__caption">Schermafbeeldingen gemaakt tijdens de meting door Google Lighthouse.</figcaption>
            </figure>
          )}
        </section>

        <section className="sn-ac-scores" aria-label="Scores">
          <Score label="Snelheid op mobiel" value={result.scores.mobile} note="Google Lighthouse, telefoon" />
          <Score label="Snelheid op een computer" value={result.scores.desktop} note="Google Lighthouse, computer" />
          <Score label="Vindbaarheid" value={result.scores.seo} note="Google Lighthouse, basis-SEO" />
        </section>

        {result.recommendations.length > 0 && (
          <section className="sn-ac-section" aria-labelledby="ac-recs">
            <h2 id="ac-recs" className="sn-ac-h2">{result.recommendations.length === 3 ? "De drie belangrijkste verbeterpunten" : "De belangrijkste verbeterpunten"}</h2>
            <p className="sn-ac-intro">Op volgorde van wat het meeste verschil maakt voor bezoekers en voor Google.</p>
            <ol className="sn-ac-recs">
              {result.recommendations.map((r, i) => (
                <li key={r.checkId} className="sn-ac-rec">
                  <span className="sn-ac-rec__nr" aria-hidden="true">{i + 1}</span>
                  <div className="sn-ac-rec__body">
                    <h3 className="sn-ac-rec__title">{r.title}</h3>
                    <p>{r.why}</p>
                    <p><strong>Wat helpt:</strong> {r.action}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="sn-ac-section" aria-labelledby="ac-all">
          <h2 id="ac-all" className="sn-ac-h2">Alle resultaten</h2>
          <div className="sn-ac-groups">
            {groups.map((g) => {
              const list = result.checks.filter((c) => c.group === g);
              if (!list.length) return null;
              return (
                <div key={g} className="sn-ac-group">
                  <h3 className="sn-ac-group__title">{GROUP_LABELS[g]}</h3>
                  <ul className="sn-ac-checks">{list.map((c) => <CheckRow key={c.id} c={c} />)}</ul>
                </div>
              );
            })}
          </div>
        </section>

        {hasContact && (
          <section className="sn-ac-contact" aria-labelledby="ac-contact">
            <div>
              <h2 id="ac-contact" className="sn-ac-contact__title">Vragen over deze check?</h2>
              <p>{agency.name ? `${agency.name} legt de resultaten graag uit en denkt mee` : "We leggen de resultaten graag uit en denken mee"} over wat het eerst aangepakt kan worden.</p>
            </div>
            <div className="sn-ac-contact__actions">
              {agency.email && <a className="sn-ac-btn sn-ac-btn--brand" href={`mailto:${agency.email}?subject=${encodeURIComponent(`Websitecheck ${host}`)}`}><Mail aria-hidden="true" />{agency.email}</a>}
              {agency.phone && <a className="sn-ac-btn" href={`tel:${agency.phone.replace(/[^0-9+]/g, "")}`}><Phone aria-hidden="true" />{agency.phone}</a>}
              {agency.website && <a className="sn-ac-btn" href={webHref(agency.website)} target="_blank" rel="noopener noreferrer"><Globe aria-hidden="true" />{hostOf(webHref(agency.website))}</a>}
            </div>
          </section>
        )}

        <section className="sn-ac-method" aria-labelledby="ac-method">
          <h2 id="ac-method" className="sn-ac-method__title">Hoe er gemeten is</h2>
          <p>
            Snelheid en een deel van de controles komen uit Google Lighthouse{result.lighthouseVersion ? ` (versie ${result.lighthouseVersion})` : ""}, via
            Google PageSpeed Insights. Lighthouse laadt de homepage op een nagebootste telefoon met een gemiddelde mobiele verbinding, en op een computer.
            De overige controles komen uit het lezen van de homepage zelf. Snelheidsmetingen kunnen per keer iets verschillen.
            {!result.measured.mobile && " De meting op een telefoon lukte deze keer niet."}
            {!result.measured.desktop && " De meting op een computer lukte deze keer niet."}
          </p>
          <p>Gemeten op {longDate(result.measuredAt)}. Gemaakt door {agency.name || "het bureau"} met Seinlo.</p>
        </section>
      </main>
    </div>
  );
}
