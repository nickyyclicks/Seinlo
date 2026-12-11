import "server-only";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { LookupFunction } from "node:net";

// Reads a public website on the server, safely.
// Only http(s) on the normal ports, never addresses inside a private network (checked on every
// connection, also after redirects), a time limit and a size limit per page.

const TIMEOUT_MS = 8_000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 5;
const MAX_TEXT_PER_PAGE = 12_000;
const USER_AGENT = "Mozilla/5.0 (compatible; SeinloBot/1.0; +https://seinlo.nl)";

export class SiteError extends Error {}

export type Page = { url: string; title: string; description: string; text: string };

export function normalizeWebsite(input: string): URL {
  const raw = input.trim();
  if (!raw) throw new SiteError("Vul het adres van je website in.");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new SiteError("Dat lijkt geen geldig webadres. Probeer bijvoorbeeld jouwbureau.nl.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SiteError("Gebruik een adres dat begint met https://.");
  if (url.username || url.password) throw new SiteError("Gebruik een adres zonder gebruikersnaam of wachtwoord.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SiteError("Gebruik een gewoon webadres, zonder poortnummer.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) throw new SiteError("Gebruik de naam van je website, niet een IP-adres.");
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost")
    throw new SiteError("Dat lijkt geen openbare website.");
  url.hash = "";
  return url;
}

function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || /^fe[89ab]/.test(v6) || v6.startsWith("ff");
}

// Every connection goes through this check, so a redirect or DNS trick cannot reach an internal address.
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as dns.LookupAddress[];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      return callback(Object.assign(new Error("blocked address"), { code: "EBLOCKED" }), "", 4);
    }
    if ((options as dns.LookupOptions).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

function getOnce(url: URL): Promise<{ status: number; location?: string; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml", "Accept-Encoding": "gzip, deflate, br", "Accept-Language": "nl,en;q=0.5" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, type, body: Buffer.alloc(0) });
        }
        const enc = String(res.headers["content-encoding"] ?? "");
        const stream =
          enc === "gzip" ? res.pipe(zlib.createGunzip()) :
          enc === "deflate" ? res.pipe(zlib.createInflate()) :
          enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) { req.destroy(); resolve({ status, type, body: Buffer.concat(chunks) }); return; }
          chunks.push(c);
        });
        stream.on("end", () => resolve({ status, type, body: Buffer.concat(chunks) }));
        stream.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", reject);
    req.end();
  });
}

async function fetchHtml(start: URL): Promise<{ url: URL; html: string }> {
  let url = start;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await getOnce(url);
    if (res.location) {
      url = normalizeWebsite(new URL(res.location, url).toString());
      continue;
    }
    if ([401, 403, 429, 503].includes(res.status))
      throw new SiteError("Deze website laat geen automatische lezers toe. Vul je profiel dan zelf in.");
    if (res.status !== 200) throw new SiteError(`De pagina gaf foutcode ${res.status}.`);
    if (res.type && !/html/i.test(res.type)) throw new SiteError("Dit adres is geen webpagina.");
    return { url, html: res.body.toString("utf8") };
  }
  throw new SiteError("De website stuurt ons te vaak door.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", eacute: "é", euml: "ë", iuml: "ï", ouml: "ö", uuml: "ü", egrave: "è", agrave: "à", ccedil: "ç", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function pageFromHtml(url: string, html: string): Page {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const description = decode(
    html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1] ?? "",
  ).trim();
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/header|\/footer|\/tr|\/dd|\/dt)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decode(body)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_TEXT_PER_PAGE);
  return { url, title, description, text };
}

const PAGE_HINTS = ["dienst", "service", "aanbod", "expertise", "wat-we-doen", "wat-wij-doen", "over", "about", "wie-", "werkwijze", "aanpak", "case", "portfolio", "werk", "klant", "contact"];

function pickSubpages(html: string, base: URL, limit: number): URL[] {
  const host = base.hostname.replace(/^www\./, "");
  const seen = new Set<string>([base.pathname.replace(/\/$/, "") || "/"]);
  const scored: { url: URL; score: number }[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) {
    let u: URL;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== host) continue;
    if (/\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|docx?|xlsx?)$/i.test(u.pathname)) continue;
    u.hash = ""; u.search = "";
    const key = u.pathname.replace(/\/$/, "") || "/";
    if (seen.has(key)) continue;
    seen.add(key);
    const path = key.toLowerCase();
    const score = PAGE_HINTS.reduce((s, h, i) => (path.includes(h) ? s + (PAGE_HINTS.length - i) : s), 0) - path.split("/").length;
    if (score > 0) scored.push({ url: u, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.url);
}

// Reads the homepage and up to four pages about services, the team, the approach and contact.
export async function readAgencySite(input: string): Promise<{ website: string; pages: Page[] }> {
  const start = normalizeWebsite(input);
  let home: { url: URL; html: string };
  try {
    try {
      home = await fetchHtml(start);
    } catch (e) {
      if ((e as { code?: string }).code !== "ENOTFOUND" || start.hostname.startsWith("www.")) throw e;
      const www = new URL(start);
      www.hostname = `www.${start.hostname}`;
      home = await fetchHtml(www);
    }
  } catch (e) {
    if (e instanceof SiteError) throw e;
    const code = (e as { code?: string }).code;
    if (code === "ENOTFOUND") throw new SiteError("We konden deze website niet vinden. Klopt het adres?");
    if (code === "EBLOCKED") throw new SiteError("Dit adres kunnen we niet lezen.");
    if (code === "ETIMEDOUT") throw new SiteError("De website reageerde te traag. Probeer het zo nog eens.");
    throw new SiteError("We konden de website niet openen. Probeer het zo nog eens.");
  }
  const pages = [pageFromHtml(home.url.toString(), home.html)];
  const extra = await Promise.allSettled(pickSubpages(home.html, home.url, 4).map((u) => fetchHtml(u)));
  for (const r of extra) if (r.status === "fulfilled") pages.push(pageFromHtml(r.value.url.toString(), r.value.html));
  const usable = pages.filter((p) => p.text.length > 40);
  if (!usable.length) throw new SiteError("We vonden bijna geen tekst op deze website. Vul je profiel dan zelf in.");
  return { website: home.url.origin, pages: usable };
}
