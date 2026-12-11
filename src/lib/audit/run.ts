import "server-only";
import { inspectWebsite } from "@/lib/signals/inspect";
import { normalizeWebsite, SiteError } from "@/lib/web/read-site";
import { buildAudit, type AuditResult } from "./build";
import { parseLighthouse, type LighthouseRun } from "./lighthouse";

// Runs a website check for real:
// 1. Seinlo's own look at the homepage (robots.txt first: if the site asks bots not to read it, we stop).
// 2. Google Lighthouse via the PageSpeed Insights service, on a phone and on a computer, at the same time.
// Nothing is estimated: what could not be measured is left out or marked as not measured.

export class AuditError extends Error {}

export type Screenshots = { mobile: string | null; desktop: string | null };

const REASONS: Record<string, string> = {
  dns: "Dit webadres bestaat niet of is niet bereikbaar.",
  timeout: "De website reageerde niet op tijd. Probeer het later nog eens.",
  tls: "De beveiligde verbinding van deze website werkt niet, en zonder kon de pagina ook niet geladen worden.",
  refused: "De website weigerde de verbinding.",
  blocked: "Dit adres kan Seinlo niet controleren.",
  status: "De homepage gaf een foutmelding.",
  robots: "Deze website vraagt automatische programma's om haar niet te lezen. Seinlo respecteert dat en maakt hier geen check van.",
  not_html: "Op dit adres staat geen gewone webpagina.",
  other: "De website kon niet gecontroleerd worden.",
};

async function pagespeed(url: string, strategy: "mobile" | "desktop", key: string | undefined): Promise<LighthouseRun | null> {
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", url);
  api.searchParams.set("strategy", strategy);
  for (const c of strategy === "mobile" ? ["performance", "accessibility", "seo"] : ["performance"]) api.searchParams.append("category", c);
  if (key) api.searchParams.set("key", key);
  try {
    const res = await fetch(api, { signal: AbortSignal.timeout(90_000), cache: "no-store" });
    if (!res.ok) {
      console.error("pagespeed", strategy, res.status);
      return null;
    }
    return parseLighthouse(await res.json(), strategy);
  } catch (e) {
    console.error("pagespeed", strategy, (e as Error).message);
    return null;
  }
}

export async function runAudit(input: string): Promise<{ result: AuditResult; screenshots: Screenshots }> {
  let origin: URL;
  try { origin = normalizeWebsite(input); } catch (e) { throw new AuditError(e instanceof SiteError ? e.message : "Dat lijkt geen geldig webadres."); }

  const website = await inspectWebsite(origin.hostname);
  if (!website.reachable || !website.finalUrl) throw new AuditError(REASONS[website.error ?? "other"] ?? REASONS.other);

  const key = process.env.PAGESPEED_API_KEY || undefined;
  const [mobile, desktop] = await Promise.all([pagespeed(website.finalUrl, "mobile", key), pagespeed(website.finalUrl, "desktop", key)]);
  if (!mobile && !desktop) throw new AuditError("De snelheidsmeting van Google lukte niet. Probeer het over een paar minuten opnieuw.");

  return {
    result: buildAudit({ url: origin.toString(), website, mobile, desktop }),
    screenshots: { mobile: mobile?.screenshot ?? null, desktop: desktop?.screenshot ?? null },
  };
}
