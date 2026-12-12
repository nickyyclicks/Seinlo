// Reads facts out of a company's homepage, robots.txt and careers page. Pure functions.
import { decode } from "@/lib/web/html";
import type { CareersFacts, HomeFacts } from "./types";

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(2).find((v) => v !== undefined) ?? null;

function metaContent(html: string, key: string, by: "name" | "property" = "name"): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    if ((attr(m[0], by) ?? "").toLowerCase() === key) return decode(attr(m[0], "content") ?? "").trim();
  }
  return null;
}

export function textOf(html: string): string {
  return decode(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/header|\/footer|\/tr|\/td|\/a|\/span)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

const CAREERS = /(vacatures?|werken-?bij|werkenbij|kom-werken|carri[eè]re|careers?|jobs?)(\/|$|\.|-)/i;
const LOCATION = /(vestiging|locatie|locations?|filia(al|len)|winkels?|praktijken|onze-?(zaken|winkels|locaties))/i;
const GROWTH = /(nieuwe vestiging|tweede vestiging|derde vestiging|nu ook in|binnenkort open|opent (binnenkort|in|op)|we groeien|wij groeien|uitbreiding|verhuisd naar|nieuw pand|nieuwe locatie)/i;

export function parseHome(html: string, pageUrl: string, now = new Date()): HomeFacts {
  const base = new URL(pageUrl);
  const host = base.hostname.replace(/^www\./, "");
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()).filter(Boolean);
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).find((t) => (attr(t, "rel") ?? "").toLowerCase() === "canonical");
  const robotsMeta = (metaContent(html, "robots") ?? "").toLowerCase();
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const text = textOf(html);

  // Copyright year: only from the end of the page (the footer), where "© 2019" usually sits.
  const tail = text.slice(-3000);
  const years = [...tail.matchAll(/(?:©|\(c\)|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1])).filter((y) => y >= 1995 && y <= now.getFullYear());
  const copyrightYear = years.length ? Math.max(...years) : null;

  const paths = new Set<string>();
  let careersUrl: string | null = null;
  const locationPaths = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
    let u: URL;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== host) continue;
    if (/\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|docx?|xlsx?)$/i.test(u.pathname)) continue;
    const path = (u.pathname.replace(/\/+$/, "") || "/").toLowerCase();
    paths.add(path);
    if (!careersUrl && CAREERS.test(path + "/")) careersUrl = `${u.origin}${u.pathname}`;
    if (LOCATION.test(path)) locationPaths.add(path);
  }

  // A KVK number the company shows itself (usually in the footer or on the contact page). Seinlo only
  // stores it as an identifier, so the same company is recognised across sources; it is never looked up at KVK.
  const kvkNumber = findKvk(text);

  const growthPhrases = [...new Set(text.split("\n").filter((l) => l.length <= 160 && GROWTH.test(l)).map((l) => l.slice(0, 160)))].slice(0, 5);

  return {
    title,
    description: metaContent(html, "description") ?? "",
    h1,
    viewport: metaContent(html, "viewport") !== null,
    canonical: canonicalTag ? attr(canonicalTag, "href") : null,
    lang: html.match(/<html\b[^>]*\blang\s*=\s*["']?([a-zA-Z-]+)/i)?.[1] ?? null,
    noindex: /noindex/.test(robotsMeta),
    structuredData: /<script\b[^>]*application\/ld\+json/i.test(html),
    openGraph: metaContent(html, "og:title", "property") !== null,
    images: imgs.length,
    imagesWithoutAlt: imgs.filter((t) => !/\balt\s*=/i.test(t)).length,
    scripts: (html.match(/<script\b/gi) ?? []).length,
    copyrightYear,
    internalPaths: [...paths].slice(0, 300),
    careersUrl,
    locationPaths: [...locationPaths].slice(0, 50),
    growthPhrases,
    kvkNumber,
  };
}

// A KVK number written on a page: "KvK 12345678", "KVK-nummer: 1234 5678", "Kamer van Koophandel nr. 12345678".
export function findKvk(text: string): string | null {
  const m = text.match(/\b(?:k\.?v\.?k\.?|kamer van koophandel)(?:[\s-]*(?:-?nummer|nr\.?|no\.?|number|inschrijving))?\s*[:.#]?\s*([0-9]{4}\s?[0-9]{4})(?![0-9])/i);
  return m ? m[1].replace(/\s/g, "") : null;
}

// ---------- robots.txt ----------

// Returns a check for whether our bot may read a path. Follows the usual rules: the group for our
// name if there is one, otherwise "*"; the longest matching rule wins; Allow wins a tie.
export function parseRobots(txt: string, agent = "seinlobot"): { allowed: (path: string) => boolean; sitemaps: string[] } {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "sitemap") { if (value) sitemaps.push(value); continue; }
    if (key === "user-agent") {
      if (!lastWasAgent || !current) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "disallow" || key === "allow") current.rules.push({ allow: key === "allow", path: value });
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.includes(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const toRegex = (p: string) => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
  return {
    sitemaps,
    allowed(path: string) {
      let best: { allow: boolean; len: number } | null = null;
      for (const r of rules) {
        if (!r.path) continue; // "Disallow:" with nothing = allow all
        if (!toRegex(r.path).test(path)) continue;
        const len = r.path.length;
        if (!best || len > best.len || (len === best.len && r.allow)) best = { allow: r.allow, len };
      }
      return best ? best.allow : true;
    },
  };
}

// ---------- Careers page ----------

const MARKETING = /(marketing|marketeer|social media|content ?(creator|marketeer|manager|specialist|maker)|communicatie|seo|sea\b|webdesign|grafisch|vormgev|copywrit|campagne|branding|brand ?manager|e-?commerce)/i;
const ROLE = /(medewerker|specialist|marketeer|manager|adviseur|co[oö]rdinator|ontwerper|designer|vormgever|copywriter|creator|maker|stagiair|stage|expert|officer|lead|assistent|m\/v|v\/m|\(m\/v|\(v\/m|fte|uur)/i;
const OPENING = /(m\/v|v\/m|m\/v\/x|\bfte\b|\d{2}\s*[-–]\s*\d{2}\s*uur|\d{2}\s*uur|parttime|fulltime|part-time|full-time|vacature)/i;

export function parseCareers(html: string, pageUrl: string): CareersFacts {
  const lines = textOf(html).split("\n").filter((l) => l.length >= 6 && l.length <= 90);
  const marketingRoles = [...new Set(lines.filter((l) => MARKETING.test(l) && ROLE.test(l)).filter((l) => !/(volg ons|follow us|cookie|nieuwsbrief|newsletter)/i.test(l)))].slice(0, 8);
  const openings = new Set(lines.filter((l) => OPENING.test(l) && l.length <= 70)).size;
  return { url: pageUrl, marketingRoles, openings };
}
