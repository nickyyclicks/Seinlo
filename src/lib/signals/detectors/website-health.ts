import { combineConfidence, joinNl, toEvidence, type Detector, type EvidenceItem } from "../types";

// Website health: the site is down, has no working https, is not built for phones, is slow or
// looks unmaintained. Measured on the site itself, so most items have a high confidence.
// A single slow measurement can be bad luck, so speed has a lower confidence than https.

type Issue = EvidenceItem & { confidence: number };

export const websiteHealth: Detector = {
  key: "website_health",
  type: "speed",
  version: 1,
  needsWebsite: true,
  detect({ company, website: w, now }) {
    if (!company.website_domain || !w) return "skip";
    const url = w.finalUrl ?? `https://${w.domain}/`;
    const issues: Issue[] = [];

    if (!w.reachable) {
      if (w.error === "dns") issues.push({ code: "down_dns", label: "het webadres werkt niet meer", confidence: 0.6, url });
      else if (w.error === "timeout" || w.error === "refused") issues.push({ code: "down_timeout", label: "de website reageert niet", confidence: 0.5, url });
      else if (w.error === "status" && w.status) issues.push({ code: "down_status", label: `de homepage geeft foutcode ${w.status}`, value: w.status, confidence: 0.65, url });
      else if (w.error === "tls") issues.push({ code: "tls_broken", label: "het beveiligingscertificaat is ongeldig", confidence: 0.85, url });
      else return "skip"; // robots.txt, blocked or unknown: we could not check, so we say nothing
    } else {
      if (w.httpsWorks === false) issues.push({ code: "tls_broken", label: "het beveiligingscertificaat is ongeldig", confidence: 0.85, url });
      else if (!w.https) issues.push({ code: "no_https", label: "geen beveiligde verbinding (https)", confidence: 0.9, url });
      else if (w.httpRedirectsToHttps === false) issues.push({ code: "no_https_redirect", label: "het http-adres stuurt niet door naar https", confidence: 0.6, url });

      if (w.home && !w.home.viewport) issues.push({ code: "not_mobile", label: "niet ingericht voor mobiel", confidence: 0.8, url });
      if (w.pagespeed && w.pagespeed.performance < 50)
        issues.push({ code: "pagespeed_low", label: `mobiele PageSpeed-score ${w.pagespeed.performance} van 100`, value: w.pagespeed.performance, confidence: 0.85, url });
      else if (w.responseMs !== null && w.responseMs > 3000)
        issues.push({ code: "slow", label: `de homepage laadt in ${(w.responseMs / 1000).toFixed(1).replace(".", ",")} seconden`, value: w.responseMs, confidence: w.responseMs > 6000 ? 0.7 : 0.55, url });
      if (w.truncated) issues.push({ code: "heavy", label: "de homepage is erg zwaar (meer dan 1,5 MB HTML)", confidence: 0.6, url });
      const year = w.home?.copyrightYear;
      if (year && year <= now.getFullYear() - 3)
        issues.push({ code: "outdated", label: `het copyright staat nog op ${year}`, value: year, confidence: 0.45, url });
    }

    if (!issues.length) return "none";
    const codes = issues.map((i) => i.code).sort();
    const top = issues.slice(0, 3).map((i) => i.label);
    return {
      type: "speed",
      detector: "website_health",
      version: 1,
      fingerprint: codes.join("+"),
      summary: `Website ${w.domain}: ${joinNl(top)}.`.slice(0, 500),
      sourceName: "Website van het bedrijf",
      sourceUrl: url,
      evidence: issues.map(toEvidence),
      confidence: combineConfidence(issues.map((i) => i.confidence)),
      metadata: { issues: codes, responseMs: w.responseMs, pagespeed: w.pagespeed?.performance ?? null, checkedAt: w.checkedAt },
    };
  },
};
