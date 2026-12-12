import "server-only";
import { normalizeWebsite } from "@/lib/web/read-site";
import { follow } from "@/lib/signals/inspect";
import { parseRobots } from "@/lib/signals/parse";
import { pickCompanyPages, type SitePage } from "./read-company";

// Reads a company's own website politely: robots.txt first (if the site asks bots like ours not to
// read it, we stop), then the homepage and at most 9 more pages (10 in total), two at a time.
// Seinlo identifies itself as SeinloBot (see read-site.ts). Only the text is used; pages and images
// are never copied or stored.

export const MAX_PAGES = 10;

export type SiteRead =
  | { ok: true; pages: SitePage[]; finalUrl: string }
  | { ok: false; reason: "robots" | "unreachable" | "not_html" };

export async function readCompanySite(domain: string): Promise<SiteRead> {
  let origin: URL;
  try { origin = normalizeWebsite(domain); } catch { return { ok: false, reason: "unreachable" }; }

  let robots = parseRobots("");
  try {
    const r = await follow(new URL("/robots.txt", origin), "text/plain");
    if (r.res.status === 200 && !/html/i.test(r.res.type)) robots = parseRobots(r.res.body.toString("utf8").slice(0, 200_000));
  } catch { /* no robots.txt: allowed */ }
  if (!robots.allowed("/")) return { ok: false, reason: "robots" };

  let home;
  try {
    home = await follow(origin);
  } catch {
    try { home = await follow(new URL(`https://www.${origin.hostname.replace(/^www\./, "")}/`)); } catch { return { ok: false, reason: "unreachable" }; }
  }
  if (home.res.status >= 400) return { ok: false, reason: "unreachable" };
  if (home.res.type && !/html/i.test(home.res.type)) return { ok: false, reason: "not_html" };

  const homeHtml = home.res.body.toString("utf8");
  const pages: SitePage[] = [{ url: home.url.toString(), html: homeHtml }];
  const next = pickCompanyPages(homeHtml, home.url.toString(), MAX_PAGES - 1).filter((u) => robots.allowed(new URL(u).pathname));
  for (let i = 0; i < next.length; i += 2) {
    const got = await Promise.allSettled(next.slice(i, i + 2).map((u) => follow(normalizeWebsite(u))));
    for (const g of got) {
      if (g.status !== "fulfilled" || g.value.res.status !== 200 || !/html/i.test(g.value.res.type)) continue;
      pages.push({ url: g.value.url.toString(), html: g.value.res.body.toString("utf8") });
    }
  }
  return { ok: true, pages, finalUrl: home.url.toString() };
}
