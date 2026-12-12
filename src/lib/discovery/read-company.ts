// Reads what a company says about itself on its own website: KVK number, address, company form,
// signs of a one-person business, and a short profile (services, social media, technologies, contact
// routes). Rules only, no AI, so every fact can be traced back to a page. Pure code: tested on its own.
//
// Nothing personal is kept: no phone numbers, e-mail addresses or names of people. For contact routes
// Seinlo only notes that a route exists (and the address of the contact page).
import { decode } from "@/lib/web/html";
import { findKvk, textOf } from "@/lib/signals/parse";
import { SECTORS } from "@/lib/scoring/dictionaries";

export type SitePage = { url: string; html: string };

export type AddressCandidate = { street: string; house_number: string; postcode: string; city: string; url: string };

export type CompanyReading = {
  name: string | null;
  kvk: { number: string; url: string } | null;
  addresses: AddressCandidate[];
  legalForm: { form: string; url: string } | null;
  // Why the company looks like a one-person business, or null. Lenient: only clear signs count.
  oneMan: { reason: string; url: string } | null;
  // The site says it does not want sales approaches ("acquisitie wordt niet op prijs gesteld").
  noAcquisition: { url: string } | null;
  profile: CompanyProfile;
};

export type CompanyProfile = {
  services: { name: string; url: string }[];
  socials: { network: string; url: string }[];
  technologies: { name: string; url: string }[];
  contact: { contactPage: string | null; form: boolean; phone: boolean; email: boolean; whatsapp: boolean; booking: boolean };
  openingHours: { url: string } | null;
  careersPage: string | null;
  locations: number;
  sectors: string[];
};

// ---------- Address ----------

const STREET = "([A-Z\\u00C0-\\u017F][A-Za-z\\u00C0-\\u017F'’.\\- ]{1,40}?)";
const NUMBER = "(\\d{1,5}(?:\\s?[-]?\\s?[A-Za-z]{1,2}\\b)?(?:\\s?-\\s?\\d{1,4})?)";
const POSTCODE = "([1-9][0-9]{3})\\s?([A-Z]{2})";
const CITY = "([A-Z\\u00C0-\\u017F'][A-Za-z\\u00C0-\\u017F'’\\- ]{1,40})";
// "Hoofdstraat 12, 1234 AB Utrecht" or "Hoofdstraat 12\n1234AB Utrecht" (one line break allowed).
const ADDRESS = new RegExp(`${STREET}\\s+${NUMBER}\\s*(?:,\\s*|\\n\\s*|\\s+)${POSTCODE}\\s+${CITY}`, "g");
const NOT_A_STREET = /^(postbus|antwoordnummer|tel|telefoon|fax|kvk|btw|iban|bezoekadres|postadres|adres|correspondentieadres)\b/i;

export function findAddresses(text: string, url: string): AddressCandidate[] {
  const out: AddressCandidate[] = [];
  for (const m of text.matchAll(ADDRESS)) {
    // The street match may start with a label on the same line ("Bezoekadres: Hoofdstraat"): keep the last part.
    let street = m[1].replace(/\s+/g, " ").trim().split(/[:|•·]/).pop()!.trim();
    street = street.replace(/^(bezoekadres|postadres|adres|vestigingsadres)\s+/i, "");
    if (!street || NOT_A_STREET.test(street) || street.length < 3) continue;
    const city = m[5].replace(/\s+/g, " ").trim().split(/\s{2,}|\n/)[0].replace(/\s+(tel|t|e|kvk|btw)\b.*$/i, "").trim();
    out.push({ street, house_number: m[2].replace(/\s+/g, ""), postcode: `${m[3]}${m[4]}`, city, url });
  }
  return out;
}

// ---------- Company form ----------

const FORMS: { form: string; re: RegExp }[] = [
  { form: "B.V.", re: /\b[Bb]\.\s?[Vv]\.|\bBV\b/ },
  { form: "N.V.", re: /\bN\.\s?V\.|\bNV\b/ },
  { form: "V.O.F.", re: /\b[Vv]\.\s?[Oo]\.\s?[Ff]\.|\bVOF\b|vennootschap onder firma/i },
  { form: "C.V.", re: /commanditaire vennootschap/i },
  { form: "coöperatie", re: /\bco[öo]peratie(ve)?\b|\bU\.A\.|\bW\.A\./i },
  { form: "stichting", re: /^stichting\b|\bstichting [A-Z]/ },
  { form: "vereniging", re: /^vereniging\b|\bvereniging [A-Z]/ },
  { form: "maatschap", re: /\bmaatschap\b/i },
  { form: "eenmanszaak", re: /\beenmanszaak\b/i },
];

// Lines where a company names its own legal form: the footer copyright line, the KVK line, the title.
const OWN_LINE = /(©|\(c\)|copyright|k\.?v\.?k|kamer van koophandel|handelsregister|ingeschreven|statutair|is een handelsnaam)/i;

function legalFormIn(lines: string[]): string | null {
  for (const line of lines) for (const f of FORMS) if (f.re.test(line)) return f.form;
  return null;
}

// ---------- One-person business (lenient) ----------

const SOLO_EXPLICIT = /\b(eenmanszaak|zzp['’]?er|als zzp|ben zzp|freelancer|zelfstandige zonder personeel|eigen baas)\b/i;
const FIRST_PERSON = /\b(ik ben|mijn naam is|ik help|ik werk|ik maak|ik bied|neem contact met mij|bel mij|mail mij)\b/gi;
const TEAM = /\b(wij zijn|we zijn|ons team|onze medewerkers|onze collega|collega['’]s|ons bedrijf|onze mensen|wij helpen|we helpen|onze specialisten|ons kantoor)\b/gi;

function oneManReason(texts: { url: string; text: string }[], form: string | null): { reason: string; url: string } | null {
  if (form === "eenmanszaak") return { reason: "De website noemt zichzelf een eenmanszaak", url: texts[0]?.url ?? "" };
  if (form) return null; // B.V., stichting and other forms are never one-person businesses in this sense
  for (const t of texts) {
    const own = t.text.split("\n").filter((l) => OWN_LINE.test(l) || /\b(over mij|wie ben ik)\b/i.test(l));
    const hit = own.find((l) => SOLO_EXPLICIT.test(l)) ?? t.text.split("\n").find((l) => /^(ik ben|als) (zzp['’]?er|freelancer|eenmanszaak)/i.test(l));
    if (hit) return { reason: "De website zegt dat het om één zelfstandige gaat", url: t.url };
  }
  const all = texts.map((t) => t.text).join("\n");
  const solo = (all.match(FIRST_PERSON) ?? []).length;
  const team = (all.match(TEAM) ?? []).length;
  if (solo >= 4 && team === 0) return { reason: "De website is geschreven door één persoon, zonder team", url: texts[0]?.url ?? "" };
  return null;
}

// ---------- Profile ----------

const SOCIALS: { network: string; re: RegExp }[] = [
  { network: "LinkedIn", re: /^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/company\/[^/?#]+/i },
  { network: "Instagram", re: /^https?:\/\/(www\.)?instagram\.com\/[^/?#]+/i },
  { network: "Facebook", re: /^https?:\/\/(www\.|m\.)?facebook\.com\/[^/?#]+/i },
  { network: "TikTok", re: /^https?:\/\/(www\.)?tiktok\.com\/@[^/?#]+/i },
  { network: "YouTube", re: /^https?:\/\/(www\.)?youtube\.com\/(@|channel\/|c\/|user\/)[^/?#]+/i },
  { network: "X", re: /^https?:\/\/(www\.)?(twitter|x)\.com\/[^/?#]+/i },
  { network: "Pinterest", re: /^https?:\/\/([a-z]{2}\.|www\.)?pinterest\.[a-z.]+\/[^/?#]+/i },
];
const SOCIAL_NOISE = /\/(sharer|share|intent|dialog|plugins|hashtag|p|reel|watch|embed)\b/i;

const TECH: { name: string; re: RegExp }[] = [
  { name: "WordPress", re: /wp-content\/|wp-includes\/|<meta[^>]+generator[^>]+wordpress/i },
  { name: "WooCommerce", re: /woocommerce/i },
  { name: "Shopify", re: /cdn\.shopify\.com|myshopify\.com/i },
  { name: "Wix", re: /static\.wixstatic\.com|wix\.com\/|_wixCIDX/i },
  { name: "Squarespace", re: /squarespace\.com|static1\.squarespace/i },
  { name: "Webflow", re: /webflow\.(com|io)|data-wf-page/i },
  { name: "Joomla", re: /<meta[^>]+generator[^>]+joomla|\/media\/jui\//i },
  { name: "Drupal", re: /<meta[^>]+generator[^>]+drupal|\/sites\/default\/files\//i },
  { name: "Magento", re: /mage\/cookies|Magento_|\/static\/version\d+\/frontend\//i },
  { name: "Lightspeed", re: /shoplightspeed\.com|webshopapp\.com/i },
  { name: "Elementor", re: /elementor/i },
  { name: "Google Tag Manager", re: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/ },
  { name: "Google Analytics", re: /googletagmanager\.com\/gtag\/js|google-analytics\.com\/(analytics|ga)\.js|\bG-[A-Z0-9]{6,}\b/ },
  { name: "Meta-pixel", re: /connect\.facebook\.net\/[^"']+\/fbevents\.js|fbq\(['"]init/ },
  { name: "LinkedIn Insight", re: /snap\.licdn\.com\/li\.lms-analytics/ },
  { name: "Hotjar", re: /static\.hotjar\.com|hotjar\.com\/c\/hotjar/ },
  { name: "HubSpot", re: /js\.hs-scripts\.com|js\.hsforms\.net/ },
  { name: "Mailchimp", re: /list-manage\.com|chimpstatic\.com/ },
  { name: "Cookiebot", re: /consent\.cookiebot\.com/ },
];

const BOOKING = /(calendly\.com|salonized\.com|treatwell\.nl|afspraak(maken)?|online-?boeken|reserveren|zenchef|formitable|resengo|bookingkit|planyo)/i;
const SERVICES_PATH = /(dienst|diensten|services?|aanbod|behandeling|wat-we-doen|wat-wij-doen|expertise|producten|assortiment|menu)/i;
const CONTACT_PATH = /(contact|bereikbaarheid|route)/i;
const CAREERS_PATH = /(vacatures?|werken-?bij|werkenbij|kom-werken|carri[eè]re|careers?|jobs?)(\/|$|\.|-)/i;
const LOCATION_PATH = /(vestiging|locatie|locations?|filia(al|len)|winkels?|praktijken)/i;
const NO_ACQUISITION = /(acquisitie[^.\n]{0,80}(niet op prijs|niet gewenst|ongewenst|niet toegestaan|wordt niet)|geen (prijs op )?acquisitie|nee\s?\/\s?nee|niet benaderd (te )?worden)/i;

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(2).find((v) => v !== undefined) ?? null;

function links(html: string, base: URL): URL[] {
  const out: URL[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
    try { out.push(new URL(decode(m[1]), base)); } catch { /* skip */ }
  }
  return out;
}

function headings(html: string): string[] {
  return [...html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)]
    .map((m) => decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim())
    .filter((h) => h.length >= 3 && h.length <= 50 && h.split(" ").length <= 6 && !/[?!]$/.test(h));
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

// Seinlo sectors from the words the company uses about itself (title, description, main headings, services).
export function sectorsFromText(text: string): string[] {
  const t = norm(text);
  return SECTORS.filter((s) => s.words.some((w) => {
    const word = norm(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${word}${w.length <= 3 ? "(?![a-z0-9])" : ""}`).test(t);
  })).map((s) => s.id).slice(0, 5);
}

function siteName(html: string): string | null {
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]);
      for (const item of [data, ...(Array.isArray(data?.["@graph"]) ? data["@graph"] : []), ...(Array.isArray(data) ? data : [])]) {
        const type = String(item?.["@type"] ?? "");
        if (/Organization|LocalBusiness|Store|Restaurant|ProfessionalService|MedicalBusiness/i.test(type) && typeof item.name === "string") {
          const n = decode(item.name).trim();
          if (n && n.length <= 120) return n;
        }
      }
    } catch { /* not valid JSON */ }
  }
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    if ((attr(m[0], "property") ?? "").toLowerCase() === "og:site_name") {
      const n = decode(attr(m[0], "content") ?? "").trim();
      if (n && n.length <= 120) return n;
    }
  }
  return null;
}

// Reads all pages of one site. The first page is the homepage.
export function readCompany(pages: SitePage[], fallbackName: string | null = null): CompanyReading {
  const texts = pages.map((p) => ({ url: p.url, text: textOf(p.html), html: p.html }));
  const home = texts[0];

  // KVK number: the first page that shows one (homepage footer, contact, terms, colofon).
  let kvk: CompanyReading["kvk"] = null;
  for (const t of texts) { const n = findKvk(t.text); if (n) { kvk = { number: n, url: t.url }; break; } }

  // Addresses, from every page; the check against PDOK picks the first real one.
  const seen = new Set<string>();
  const addresses = texts.flatMap((t) => findAddresses(t.text, t.url)).filter((a) => {
    const key = `${a.postcode}-${a.house_number}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6);

  // Company form: only from lines where the company names itself.
  let legalForm: CompanyReading["legalForm"] = null;
  for (const t of texts) {
    const title = decode(t.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const form = legalFormIn([...t.text.split("\n").filter((l) => OWN_LINE.test(l) && l.length <= 200), title]);
    if (form) { legalForm = { form, url: t.url }; break; }
  }

  const oneMan = oneManReason(texts, legalForm?.form ?? null);
  const noAcq = texts.find((t) => NO_ACQUISITION.test(t.text));

  // Name: structured data or og:site_name, then the name on the line with the company form, then what search said.
  let name = home ? siteName(home.html) : null;
  if (!name && legalForm) {
    const line = texts.flatMap((t) => t.text.split("\n")).find((l) => OWN_LINE.test(l) && FORMS.find((f) => f.form === legalForm!.form)!.re.test(l));
    const m = line?.match(/(?:©|\(c\)|copyright)\s*(?:\d{4}\s*[-–]?\s*(?:\d{4})?\s*)?([^|•·\n]{2,80}?(?:B\.?V\.?|N\.?V\.?|V\.?O\.?F\.?))/i);
    if (m) name = m[1].trim();
  }
  if (!name && fallbackName) name = fallbackName.trim().slice(0, 120);
  if (!name && home) name = decode(home.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").split(/\s[|\-–—:]\s/)[0].trim().slice(0, 120) || null;

  return { name, kvk, addresses, legalForm, oneMan, noAcquisition: noAcq ? { url: noAcq.url } : null, profile: readProfile(texts) };
}

function readProfile(texts: { url: string; text: string; html: string }[]): CompanyProfile {
  const home = texts[0];
  const base = home ? new URL(home.url) : null;
  const host = base?.hostname.replace(/^www\./, "") ?? "";
  const allLinks = texts.flatMap((t) => links(t.html, new URL(t.url)));

  const socials = new Map<string, string>();
  for (const u of allLinks) {
    const href = u.toString();
    if (SOCIAL_NOISE.test(u.pathname)) continue;
    const s = SOCIALS.find((x) => x.re.test(href));
    if (s && !socials.has(s.network)) socials.set(s.network, `${u.origin}${u.pathname}`.replace(/\/$/, ""));
  }

  const technologies: CompanyProfile["technologies"] = [];
  for (const tech of TECH) {
    const page = texts.find((t) => tech.re.test(t.html));
    if (page) technologies.push({ name: tech.name, url: page.url });
  }

  const own = allLinks.filter((u) => u.hostname.replace(/^www\./, "") === host);
  const contactPage = own.find((u) => CONTACT_PATH.test(u.pathname))?.toString().split("#")[0] ?? null;
  const careersPage = own.find((u) => CAREERS_PATH.test(u.pathname.toLowerCase() + "/"))?.toString().split("#")[0] ?? null;
  const locations = new Set(own.filter((u) => LOCATION_PATH.test(u.pathname)).map((u) => u.pathname.replace(/\/$/, ""))).size;

  const contactTexts = texts.filter((t) => CONTACT_PATH.test(new URL(t.url).pathname) || t === home);
  const contact = {
    contactPage,
    form: contactTexts.some((t) => /<form\b/i.test(t.html) && /(naam|e-?mail|bericht|message)/i.test(t.html)),
    phone: texts.some((t) => /href=["']tel:/i.test(t.html) || /\b(0[1-9][0-9]{1,2}[\s-]?[0-9]{6,7}|\+31[\s-]?[1-9])/.test(t.text)),
    email: texts.some((t) => /href=["']mailto:/i.test(t.html)),
    whatsapp: allLinks.some((u) => /(^|\.)wa\.me$|whatsapp\.com$/.test(u.hostname)),
    booking: allLinks.some((u) => BOOKING.test(u.hostname + u.pathname)),
  };

  const hours = texts.find((t) => /openingstijden|openingsuren|geopend (van|op)|ma(andag)?\s*[-–:]\s*(vr|vrij)/i.test(t.text));

  const serviceSeen = new Set<string>();
  const services: CompanyProfile["services"] = [];
  for (const t of texts.filter((x) => SERVICES_PATH.test(new URL(x.url).pathname) || x === home)) {
    for (const h of headings(t.html)) {
      const key = h.toLowerCase();
      if (serviceSeen.has(key) || /(contact|over ons|nieuws|blog|reviews?|volg ons|nieuwsbrief|cookies?|menu|footer|navigatie|veelgestelde|faq)/i.test(h)) continue;
      serviceSeen.add(key);
      services.push({ name: h, url: t.url });
      if (services.length >= 12) break;
    }
    if (services.length >= 12) break;
  }

  const homeHtml = home?.html ?? "";
  const about = [
    decode(homeHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""),
    decode(homeHtml.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ?? ""),
    ...[...homeHtml.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, " "))),
    ...services.map((s) => s.name),
  ].join("\n");

  return {
    services, socials: [...socials].map(([network, url]) => ({ network, url })), technologies, contact,
    openingHours: hours ? { url: hours.url } : null, careersPage, locations, sectors: sectorsFromText(about),
  };
}

// Which extra pages to read after the homepage, best first: where companies put their KVK number,
// address and company form (contact, colofon, terms, privacy, about), then services and careers.
const PAGE_ORDER: RegExp[] = [
  /contact/i, /(colofon|impressum|bedrijfsgegevens|juridisch)/i, /(algemene-?voorwaarden|voorwaarden|terms)/i,
  /(over-?ons|over-?mij|about|wie-?zijn|wie-?we|ons-?verhaal|bedrijf$)/i, /(privacy|disclaimer)/i,
  SERVICES_PATH, CAREERS_PATH,
];

export function pickCompanyPages(html: string, pageUrl: string, limit: number): string[] {
  const base = new URL(pageUrl);
  const host = base.hostname.replace(/^www\./, "");
  const seen = new Set<string>([base.pathname.replace(/\/$/, "") || "/"]);
  const ranked: { url: string; rank: number }[] = [];
  for (const u of links(html, base)) {
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== host) continue;
    if (/\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|docx?|xlsx?)$/i.test(u.pathname)) continue;
    const key = u.pathname.replace(/\/$/, "") || "/";
    if (seen.has(key) || key.split("/").length > 4) continue;
    seen.add(key);
    const rank = PAGE_ORDER.findIndex((re) => re.test(key));
    if (rank >= 0) ranked.push({ url: `${u.origin}${u.pathname}`, rank });
  }
  // One page per kind first, then the rest.
  ranked.sort((a, b) => a.rank - b.rank);
  const firsts = ranked.filter((r, i) => ranked.findIndex((x) => x.rank === r.rank) === i);
  const rest = ranked.filter((r) => !firsts.includes(r));
  return [...firsts, ...rest].slice(0, limit).map((r) => r.url);
}
