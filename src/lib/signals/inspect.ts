import "server-only";
import { getOnce, normalizeWebsite, type RawResponse } from "@/lib/web/read-site";
import { parseCareers, parseHome, parseRobots } from "./parse";
import type { WebsiteReport } from "./types";

// Checks one company website the way a visitor would, politely:
// robots.txt first (if the site asks bots not to read it, we stop), then the homepage, a check that
// http forwards to https, the sitemap and, when the homepage links to one, the careers page.
// At most 6 requests per company. Optional: Google PageSpeed when PAGESPEED_API_KEY is set.

const TLS_CODES = new Set([
  "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_NOT_YET_VALID", "ERR_SSL_WRONG_VERSION_NUMBER", "EPROTO",
]);

export type Followed = { res: RawResponse; url: URL; redirects: number; ms: number };

export async function follow(start: URL, accept?: string, max = 5): Promise<Followed> {
  const t0 = Date.now();
  let url = start;
  for (let i = 0; i <= max; i++) {
    const res = await getOnce(url, accept);
    if (res.location && res.status >= 300 && res.status < 400) {
      url = normalizeWebsite(new URL(res.location, url).toString());
      continue;
    }
    return { res, url, redirects: i, ms: Date.now() - t0 };
  }
  throw Object.assign(new Error("too many redirects"), { code: "EREDIRECT" });
}

function errorKind(e: unknown): WebsiteReport["error"] {
  const code = (e as { code?: string }).code ?? "";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns";
  if (code === "ETIMEDOUT" || code === "ECONNRESET") return "timeout";
  if (code === "ECONNREFUSED") return "refused";
  if (code === "EBLOCKED") return "blocked";
  if (TLS_CODES.has(code) || /certificate|ssl|tls/i.test(String((e as Error).message))) return "tls";
  return "other";
}

export async function inspectWebsite(domain: string, opts: { pagespeedKey?: string; now?: Date } = {}): Promise<WebsiteReport> {
  const now = opts.now ?? new Date();
  const report: WebsiteReport = {
    domain, checkedAt: now.toISOString(), reachable: false, error: null, status: null, finalUrl: null, https: false,
    httpsWorks: null, httpRedirectsToHttps: null, redirects: 0, responseMs: null, htmlBytes: null, truncated: false,
    home: null, robotsFound: false, sitemapFound: null, careers: null, pagespeed: null,
  };

  let origin: URL;
  try { origin = normalizeWebsite(domain); } catch { report.error = "other"; return report; }

  // 1. robots.txt. A failure here is not fatal: most small sites have none.
  let robots = parseRobots("");
  try {
    const r = await follow(new URL("/robots.txt", origin), "text/plain");
    if (r.res.status === 200 && !/html/i.test(r.res.type)) {
      robots = parseRobots(r.res.body.toString("utf8").slice(0, 200_000));
      report.robotsFound = true;
    }
  } catch { /* ignore */ }
  if (!robots.allowed("/")) { report.error = "robots"; return report; }

  // 2. Homepage over https, falling back to www. and to http when the certificate is broken.
  let home: Followed | null = null;
  const tryUrls = [origin, new URL(`https://www.${origin.hostname.replace(/^www\./, "")}/`)];
  let lastErr: unknown = null;
  for (const u of tryUrls) {
    try { home = await follow(u); report.httpsWorks = true; break; } catch (e) {
      lastErr = e;
      if (errorKind(e) === "tls") { report.httpsWorks = false; break; }
      if (errorKind(e) !== "dns") break;
    }
  }
  // https broken, refused or silent: some small sites only work on plain http. Try that before
  // calling the site unreachable. A missing address (dns) is not retried: http would fail too.
  if (!home && errorKind(lastErr) !== "dns") {
    const httpsErr = errorKind(lastErr);
    try {
      home = await follow(new URL(`http://${origin.hostname}/`));
      if (home.url.protocol === "http:" && report.httpsWorks === null) report.httpsWorks = httpsErr === "tls" ? false : null;
    } catch (e) { lastErr = report.httpsWorks === false ? lastErr : e; }
  }
  if (!home) { report.error = errorKind(lastErr); return report; }

  report.status = home.res.status;
  report.finalUrl = home.url.toString();
  report.https = home.url.protocol === "https:";
  report.redirects = home.redirects;
  report.responseMs = home.ms;
  report.htmlBytes = home.res.body.length;
  report.truncated = home.res.truncated;
  if (home.res.status >= 400) { report.error = "status"; return report; }
  if (home.res.type && !/html/i.test(home.res.type)) { report.error = "not_html"; return report; }
  report.reachable = true;
  report.home = parseHome(home.res.body.toString("utf8"), report.finalUrl, now);

  // 3. Does plain http forward to https? (Only meaningful when https works.)
  if (report.httpsWorks) {
    try {
      const r = await getOnce(new URL(`http://${home.url.hostname}/`));
      report.httpRedirectsToHttps = !!r.location && new URL(r.location, `http://${home.url.hostname}/`).protocol === "https:";
    } catch { report.httpRedirectsToHttps = null; }
  }

  // 4. Sitemap: from robots.txt, otherwise the usual address.
  const sitemapUrl = robots.sitemaps[0] ?? new URL("/sitemap.xml", home.url).toString();
  try {
    const u = normalizeWebsite(sitemapUrl);
    if (robots.allowed(u.pathname)) {
      const r = await follow(u, "application/xml,text/xml");
      report.sitemapFound = r.res.status === 200 && /<(urlset|sitemapindex)\b/i.test(r.res.body.toString("utf8").slice(0, 5000));
    }
  } catch { report.sitemapFound = false; }

  // 5. Careers page, when the homepage links to one and robots.txt allows it.
  if (report.home.careersUrl) {
    try {
      const u = normalizeWebsite(report.home.careersUrl);
      if (robots.allowed(u.pathname)) {
        const r = await follow(u);
        if (r.res.status === 200 && /html/i.test(r.res.type)) report.careers = parseCareers(r.res.body.toString("utf8"), r.url.toString());
      }
    } catch { /* careers page unreadable: no vacancy signal */ }
  }

  // 6. Optional: Google PageSpeed (lab test on mobile). Needs the agency owner's own free key.
  if (opts.pagespeedKey) {
    try {
      const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
      api.searchParams.set("url", report.finalUrl);
      api.searchParams.set("strategy", "mobile");
      api.searchParams.set("category", "performance");
      api.searchParams.set("key", opts.pagespeedKey);
      const res = await fetch(api, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) {
        const j = (await res.json()) as { lighthouseResult?: { categories?: { performance?: { score?: number } }; audits?: Record<string, { numericValue?: number }> } };
        const score = j.lighthouseResult?.categories?.performance?.score;
        if (typeof score === "number") {
          report.pagespeed = { performance: Math.round(score * 100), lcpMs: Math.round(j.lighthouseResult?.audits?.["largest-contentful-paint"]?.numericValue ?? 0) || null };
        }
      }
    } catch { /* PageSpeed is an extra; without it the other checks still count */ }
  }
  return report;
}
