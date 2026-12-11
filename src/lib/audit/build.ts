// Turns real measurements into the website check: scores, checks with a status, and the three
// improvements that matter most. Every check points to the measurement it is based on (Google
// Lighthouse or Seinlo's own look at the homepage). Nothing here is written by AI, and a check that
// could not be measured says so instead of guessing.
// Pure code: no server imports, so it can be tested on its own.

import type { WebsiteReport } from "@/lib/signals/types";
import type { LighthouseRun } from "./lighthouse";

export type Status = "good" | "warn" | "bad" | "unknown";
export type Group = "speed" | "mobile" | "seo";
export type Source = "lighthouse" | "seinlo";

export type Check = { id: string; group: Group; label: string; status: Status; value: string; source: Source };

export type Recommendation = { checkId: string; title: string; why: string; action: string };

export type AuditResult = {
  version: 1;
  url: string;
  finalUrl: string;
  measuredAt: string;
  lighthouseVersion: string | null;
  measured: { mobile: boolean; desktop: boolean; homepage: boolean };
  scores: { mobile: number | null; desktop: number | null; seo: number | null; accessibility: number | null };
  checks: Check[];
  recommendations: Recommendation[];
};

export const GROUP_LABELS: Record<Group, string> = { speed: "Snelheid", mobile: "Mobiel gebruik", seo: "Vindbaarheid in Google" };

// ---------- Dutch number formatting ----------
const nl = (v: number, digits = 1) => v.toFixed(digits).replace(".", ",");
const seconds = (ms: number) => `${nl(ms / 1000)} s`;
const mb = (bytes: number) => (bytes >= 1_000_000 ? `${nl(bytes / 1_000_000)} MB` : `${Math.round(bytes / 1000)} kB`);
const outOf100 = (n: number) => `${n} van 100`;

const band = (v: number, good: number, ok: number): Status => (v <= good ? "good" : v <= ok ? "warn" : "bad");
const scoreBand = (v: number): Status => (v >= 90 ? "good" : v >= 50 ? "warn" : "bad");

export function buildAudit(input: { url: string; website: WebsiteReport; mobile: LighthouseRun | null; desktop: LighthouseRun | null; now?: Date }): AuditResult {
  const { website: w, mobile: m, desktop: d } = input;
  const home = w.home;
  const checks: Check[] = [];
  const add = (c: Check) => checks.push(c);
  const lh = (id: string) => m?.audits[id] ?? null;

  // ---------- Speed ----------
  if (m?.scores.performance != null) add({ id: "perf_mobile", group: "speed", label: "Snelheidsscore op mobiel", status: scoreBand(m.scores.performance), value: outOf100(m.scores.performance), source: "lighthouse" });
  else add({ id: "perf_mobile", group: "speed", label: "Snelheidsscore op mobiel", status: "unknown", value: "Niet gemeten", source: "lighthouse" });
  if (d?.scores.performance != null) add({ id: "perf_desktop", group: "speed", label: "Snelheidsscore op een computer", status: scoreBand(d.scores.performance), value: outOf100(d.scores.performance), source: "lighthouse" });

  const lcp = lh("largest-contentful-paint")?.numericValue;
  if (lcp != null) add({ id: "lcp", group: "speed", label: "Tijd tot het grootste onderdeel zichtbaar is (mobiel)", status: band(lcp, 2500, 4000), value: seconds(lcp), source: "lighthouse" });
  const fcp = lh("first-contentful-paint")?.numericValue;
  if (fcp != null) add({ id: "fcp", group: "speed", label: "Tijd tot er iets op het scherm staat (mobiel)", status: band(fcp, 1800, 3000), value: seconds(fcp), source: "lighthouse" });
  const tbt = lh("total-blocking-time")?.numericValue;
  if (tbt != null) add({ id: "tbt", group: "speed", label: "Tijd dat de pagina niet reageert tijdens het laden (mobiel)", status: band(tbt, 200, 600), value: `${Math.round(tbt)} ms`, source: "lighthouse" });
  const cls = lh("cumulative-layout-shift")?.numericValue;
  if (cls != null) add({ id: "cls", group: "speed", label: "Verspringen van de pagina tijdens het laden", status: band(cls, 0.1, 0.25), value: nl(cls, 2), source: "lighthouse" });
  const weight = lh("total-byte-weight")?.numericValue;
  if (weight != null) add({ id: "weight", group: "speed", label: "Totale grootte van de homepage", status: band(weight, 2_000_000, 4_000_000), value: mb(weight), source: "lighthouse" });
  const img = lh("image-delivery-insight") ?? lh("modern-image-formats") ?? lh("uses-optimized-images");
  if (img && img.score != null) {
    const savings = img.savingsBytes ?? 0;
    add({ id: "images", group: "speed", label: "Afbeeldingen zo klein mogelijk gemaakt", status: img.score >= 0.9 || savings < 100_000 ? "good" : savings > 1_000_000 ? "bad" : "warn",
      value: savings >= 100_000 ? `${mb(savings)} te besparen` : "In orde", source: "lighthouse" });
  }
  if (w.responseMs != null) add({ id: "server", group: "speed", label: "Reactietijd van de server", status: band(w.responseMs, 800, 1800), value: w.responseMs < 1000 ? `${Math.round(w.responseMs)} ms` : seconds(w.responseMs), source: "seinlo" });

  // ---------- Mobile ----------
  if (home) add({ id: "viewport", group: "mobile", label: "Pagina past zich aan het scherm van een telefoon aan", status: home.viewport ? "good" : "bad", value: home.viewport ? "Ja" : "Nee", source: "seinlo" });
  const content = lh("content-width");
  if (content?.score != null) add({ id: "content_width", group: "mobile", label: "Inhoud past binnen het scherm", status: content.score >= 1 ? "good" : "bad", value: content.score >= 1 ? "Ja" : "Nee, er moet opzij gescrold worden", source: "lighthouse" });
  const target = lh("target-size");
  if (target?.score != null) add({ id: "tap_targets", group: "mobile", label: "Knoppen en links groot genoeg om aan te tikken", status: target.score >= 1 ? "good" : "warn", value: target.score >= 1 ? "Ja" : "Niet allemaal", source: "lighthouse" });
  const font = lh("font-size");
  if (font?.score != null) add({ id: "font_size", group: "mobile", label: "Tekst leesbaar zonder inzoomen", status: font.score >= 1 ? "good" : "warn", value: font.score >= 1 ? "Ja" : "Niet overal", source: "lighthouse" });
  const contrast = lh("color-contrast");
  if (contrast?.score != null) add({ id: "contrast", group: "mobile", label: "Genoeg contrast tussen tekst en achtergrond", status: contrast.score >= 1 ? "good" : "warn", value: contrast.score >= 1 ? "Ja" : "Niet overal", source: "lighthouse" });

  // ---------- Findability (SEO) ----------
  add({ id: "https", group: "seo", label: "Beveiligde verbinding (https)",
    status: !w.https ? "bad" : w.httpRedirectsToHttps === false ? "warn" : "good",
    value: !w.https ? "Nee" : w.httpRedirectsToHttps === false ? "Ja, maar http stuurt niet door" : "Ja", source: "seinlo" });
  if (home) {
    const t = home.title.length;
    add({ id: "title", group: "seo", label: "Paginatitel voor Google", status: t === 0 ? "bad" : t < 10 || t > 65 ? "warn" : "good",
      value: t === 0 ? "Ontbreekt" : `${t} tekens${t > 65 ? ", te lang" : t < 10 ? ", te kort" : ""}`, source: "seinlo" });
    const ds = home.description.length;
    add({ id: "description", group: "seo", label: "Omschrijving voor Google (meta description)", status: ds === 0 ? "bad" : ds < 50 || ds > 160 ? "warn" : "good",
      value: ds === 0 ? "Ontbreekt" : `${ds} tekens${ds > 160 ? ", te lang" : ds < 50 ? ", te kort" : ""}`, source: "seinlo" });
    const h = home.h1.length;
    add({ id: "h1", group: "seo", label: "Eén hoofdkop (h1) op de pagina", status: h === 1 ? "good" : h === 0 ? "bad" : "warn", value: h === 0 ? "Ontbreekt" : h === 1 ? "Ja" : `${h} hoofdkoppen`, source: "seinlo" });
    add({ id: "noindex", group: "seo", label: "Google mag de pagina opnemen", status: home.noindex ? "bad" : "good", value: home.noindex ? "Nee, de pagina vraagt Google haar over te slaan" : "Ja", source: "seinlo" });
    const altPart = home.images ? home.imagesWithoutAlt / home.images : 0;
    add({ id: "alt", group: "seo", label: "Afbeeldingen met een omschrijving (alt-tekst)", status: home.imagesWithoutAlt === 0 ? "good" : altPart > 0.5 ? "bad" : "warn",
      value: home.images === 0 ? "Geen afbeeldingen" : home.imagesWithoutAlt === 0 ? "Allemaal" : `${home.imagesWithoutAlt} van ${home.images} zonder`, source: "seinlo" });
    add({ id: "lang", group: "seo", label: "Taal van de pagina aangegeven", status: home.lang ? "good" : "warn", value: home.lang ? "Ja" : "Nee", source: "seinlo" });
    add({ id: "canonical", group: "seo", label: "Voorkeursadres aangegeven (canonical)", status: home.canonical ? "good" : "warn", value: home.canonical ? "Ja" : "Nee", source: "seinlo" });
    add({ id: "structured", group: "seo", label: "Bedrijfsgegevens voor Google (gestructureerde gegevens)", status: home.structuredData ? "good" : "warn", value: home.structuredData ? "Ja" : "Nee", source: "seinlo" });
    add({ id: "social", group: "seo", label: "Voorbeeld bij delen op sociale media", status: home.openGraph ? "good" : "warn", value: home.openGraph ? "Ja" : "Nee", source: "seinlo" });
  }
  add({ id: "sitemap", group: "seo", label: "Sitemap voor zoekmachines", status: w.sitemapFound === true ? "good" : w.sitemapFound === false ? "warn" : "unknown",
    value: w.sitemapFound === true ? "Gevonden" : w.sitemapFound === false ? "Niet gevonden" : "Niet gecontroleerd", source: "seinlo" });
  const linkText = lh("link-text");
  if (linkText?.score != null) add({ id: "link_text", group: "seo", label: "Links met een duidelijke tekst", status: linkText.score >= 1 ? "good" : "warn", value: linkText.score >= 1 ? "Ja" : "Niet allemaal", source: "lighthouse" });

  return {
    version: 1,
    url: input.url,
    finalUrl: w.finalUrl ?? input.url,
    measuredAt: (input.now ?? new Date()).toISOString(),
    lighthouseVersion: m?.version ?? d?.version ?? null,
    measured: { mobile: !!m, desktop: !!d, homepage: !!home },
    scores: { mobile: m?.scores.performance ?? null, desktop: d?.scores.performance ?? null, seo: m?.scores.seo ?? null, accessibility: m?.scores.accessibility ?? null },
    checks,
    recommendations: recommend(checks),
  };
}

// ---------- The three improvements ----------
// Each problem has a weight (how much it matters for visitors and Google), a theme (so the three
// are not all about the same thing), and a fixed, plain explanation that quotes the measurement.

type Template = { weight: number; theme: string; title: string; why: (c: Check) => string; action: string };

const TEMPLATES: Record<string, Template> = {
  noindex: { weight: 100, theme: "index", title: "Laat Google de homepage weer opnemen",
    why: () => "De homepage vraagt zoekmachines om haar over te slaan (noindex). Daardoor kan ze niet in Google verschijnen.",
    action: "Haal de noindex-instructie uit de pagina, of zet de instelling 'zoekmachines ontmoedigen' in het websitebeheer uit." },
  https: { weight: 95, theme: "https", title: "Zorg voor een beveiligde verbinding",
    why: (c) => c.status === "bad" ? "De site werkt niet via https. Browsers tonen dan 'niet veilig' en Google geeft beveiligde sites de voorkeur." : "De site werkt via https, maar wie het adres met http intypt, wordt niet doorgestuurd naar de beveiligde versie.",
    action: "Zet bij de hosting een gratis SSL-certificaat aan en stuur alle http-adressen door naar https." },
  viewport: { weight: 92, theme: "mobile", title: "Maak de site geschikt voor telefoons",
    why: () => "De pagina geeft niet aan dat ze zich aan een telefoonscherm moet aanpassen. Op mobiel ziet ze er dan uit als een verkleinde computersite.",
    action: "Voeg de viewport-instelling toe aan de pagina en controleer dat het ontwerp meeschaalt met het scherm." },
  content_width: { weight: 80, theme: "mobile", title: "Laat de inhoud binnen het telefoonscherm vallen",
    why: () => "Op een telefoon is de pagina breder dan het scherm, zodat bezoekers opzij moeten scrollen.",
    action: "Zoek de onderdelen met een vaste breedte (vaak afbeeldingen, tabellen of ingesloten video's) en laat ze meeschalen." },
  perf_mobile: { weight: 88, theme: "speed", title: "Maak de homepage sneller op mobiel",
    why: (c) => `Google Lighthouse geeft de homepage op mobiel een snelheidsscore van ${c.value}. Vanaf 90 heet een pagina snel.`,
    action: "Verklein grote afbeeldingen, laad scripts en lettertypen pas als ze nodig zijn en kijk of de hosting snel genoeg is." },
  lcp: { weight: 86, theme: "speed", title: "Laat de homepage op mobiel sneller verschijnen",
    why: (c) => `Het grootste onderdeel van de pagina staat er op een telefoon pas na ${c.value}. Google noemt 2,5 seconden of minder goed.`,
    action: "Maak de grote afbeelding of video bovenaan kleiner en lichter, en laat die als eerste laden." },
  tbt: { weight: 70, theme: "speed", title: "Laat de pagina sneller reageren",
    why: (c) => `Tijdens het laden reageert de pagina op mobiel ${c.value} lang niet op tikken. Minder dan 200 ms geldt als goed.`,
    action: "Verwijder scripts en plug-ins die niet nodig zijn en laad de rest pas na de belangrijkste inhoud." },
  weight: { weight: 64, theme: "speed", title: "Maak de homepage lichter",
    why: (c) => `De homepage is in totaal ${c.value}. Dat moet op een mobiele verbinding allemaal binnenkomen. Onder de 2 MB werkt het best.`,
    action: "Comprimeer afbeeldingen, gebruik moderne formaten zoals WebP en verwijder ongebruikte scripts." },
  images: { weight: 62, theme: "speed", title: "Maak de afbeeldingen kleiner",
    why: (c) => `Volgens Google Lighthouse is er bij de afbeeldingen ${c.value.replace(" te besparen", "")} te besparen.`,
    action: "Sla afbeeldingen op in het formaat waarin ze getoond worden en gebruik WebP of AVIF." },
  cls: { weight: 55, theme: "layout", title: "Voorkom dat de pagina verspringt",
    why: (c) => `Tijdens het laden verschuift de inhoud (score ${c.value}). Google noemt 0,1 of minder goed. Bezoekers tikken dan per ongeluk op iets anders.`,
    action: "Geef afbeeldingen, advertenties en ingesloten onderdelen vooraf een vaste hoogte en breedte." },
  title: { weight: 78, theme: "meta", title: "Geef de homepage een goede titel voor Google",
    why: (c) => c.value === "Ontbreekt" ? "De homepage heeft geen paginatitel. Dat is de blauwe regel die mensen in Google zien." : `De paginatitel heeft ${parseInt(c.value, 10)} tekens. Google toont er ongeveer 60.`,
    action: "Schrijf een titel van 30 tot 60 tekens met wat het bedrijf doet en waar, bijvoorbeeld 'Fietsenmaker in Assen | Naam'." },
  description: { weight: 68, theme: "meta", title: "Schrijf een omschrijving voor Google",
    why: (c) => c.value === "Ontbreekt" ? "De homepage heeft geen omschrijving (meta description). Google kiest dan zelf een stukje tekst onder de titel." : `De omschrijving heeft ${parseInt(c.value, 10)} tekens. Tussen 50 en 160 tekens werkt het best, anders kort Google haar in of kiest zelf een tekst.`,
    action: "Schrijf twee zinnen over wat het bedrijf biedt en waarom iemand zou klikken, met de plaatsnaam erin." },
  h1: { weight: 58, theme: "structure", title: "Geef de pagina één duidelijke hoofdkop",
    why: (c) => c.value === "Ontbreekt" ? "De homepage heeft geen hoofdkop (h1). Zoekmachines gebruiken die om te begrijpen waar de pagina over gaat." : `De homepage heeft ${c.value}. Eén hoofdkop maakt duidelijker waar de pagina over gaat.`,
    action: "Zet bovenaan één kop die zegt wat het bedrijf doet, en maak andere koppen h2 of h3." },
  tap_targets: { weight: 48, theme: "mobile", title: "Maak knoppen en links makkelijker aan te tikken",
    why: () => "Google Lighthouse vond knoppen of links die op een telefoon te klein zijn of te dicht bij elkaar staan.",
    action: "Maak knoppen minstens 44 bij 44 pixels en geef links wat meer ruimte." },
  font_size: { weight: 46, theme: "mobile", title: "Maak de tekst op mobiel groter",
    why: () => "Een deel van de tekst is op een telefoon te klein om zonder inzoomen te lezen.",
    action: "Gebruik voor gewone tekst minstens 16 pixels." },
  contrast: { weight: 36, theme: "readability", title: "Maak tekst beter leesbaar",
    why: () => "Google Lighthouse vond tekst met te weinig contrast met de achtergrond. Die is buiten of voor slechtzienden lastig te lezen.",
    action: "Maak lichte tekst donkerder of de achtergrond lichter, tot de verhouding minstens 4,5 op 1 is." },
  server: { weight: 50, theme: "hosting", title: "Kijk naar de snelheid van de hosting",
    why: (c) => `De server deed er ${c.value} over om de homepage te sturen. Onder de 800 ms is goed.`,
    action: "Zet caching aan, of vraag de hostingpartij naar een sneller pakket of een server in Nederland." },
  sitemap: { weight: 34, theme: "crawl", title: "Voeg een sitemap toe",
    why: () => "Er is geen sitemap gevonden. Daarmee vindt Google sneller alle pagina's van de site.",
    action: "Laat het websitesysteem een sitemap maken (bij WordPress kan dat met een SEO-plug-in) en meld die aan in Google Search Console." },
  alt: { weight: 32, theme: "images_seo", title: "Geef afbeeldingen een omschrijving",
    why: (c) => `Op de homepage staan afbeeldingen zonder alt-tekst (${c.value}). Die tekst gebruikt Google voor afbeeldingen en voorleessoftware voor blinde bezoekers.`,
    action: "Beschrijf bij elke afbeelding in een paar woorden wat erop staat." },
  structured: { weight: 26, theme: "rich", title: "Geef Google de bedrijfsgegevens",
    why: () => "De homepage heeft geen gestructureerde gegevens. Daarmee kan Google adres, openingstijden en reviews netter tonen.",
    action: "Voeg LocalBusiness-gegevens toe met naam, adres, telefoonnummer en openingstijden." },
  canonical: { weight: 18, theme: "crawl", title: "Geef het voorkeursadres aan",
    why: () => "De homepage geeft geen voorkeursadres (canonical) aan. Dan kan Google dezelfde pagina onder meerdere adressen zien.",
    action: "Voeg een canonical-link toe die naar het eigen adres van de pagina wijst." },
  social: { weight: 14, theme: "social", title: "Zorg voor een mooi voorbeeld bij delen",
    why: () => "Als iemand de site deelt op LinkedIn, Facebook of WhatsApp, is er geen vaste titel en afbeelding voor het voorbeeld.",
    action: "Voeg Open Graph-gegevens toe: titel, omschrijving en een afbeelding." },
  lang: { weight: 12, theme: "structure", title: "Geef de taal van de pagina aan",
    why: () => "De pagina zegt niet in welke taal ze is geschreven. Zoekmachines en voorleessoftware gebruiken dat.",
    action: "Zet lang=\"nl\" op de pagina." },
  link_text: { weight: 16, theme: "structure", title: "Geef links een duidelijke tekst",
    why: () => "Er staan links op de pagina met teksten als 'klik hier'. Google en bezoekers weten dan niet waar de link heen gaat.",
    action: "Laat de linktekst zeggen waar de link naartoe gaat, bijvoorbeeld 'Bekijk onze tarieven'." },
};

export function recommend(checks: Check[], max = 3): Recommendation[] {
  const candidates = checks
    .filter((c) => (c.status === "bad" || c.status === "warn") && TEMPLATES[c.id])
    .map((c) => ({ c, t: TEMPLATES[c.id], weight: TEMPLATES[c.id].weight * (c.status === "bad" ? 1 : 0.6) }))
    .sort((a, b) => b.weight - a.weight);
  const picked: typeof candidates = [];
  // First one per theme, then fill up if there are fewer themes than places.
  for (const x of candidates) if (picked.length < max && !picked.some((p) => p.t.theme === x.t.theme)) picked.push(x);
  for (const x of candidates) if (picked.length < max && !picked.includes(x)) picked.push(x);
  return picked.sort((a, b) => b.weight - a.weight).map(({ c, t }) => ({ checkId: c.id, title: t.title, why: t.why(c), action: t.action }));
}

export function summary(checks: Check[]) {
  const measured = checks.filter((c) => c.status !== "unknown");
  return { good: measured.filter((c) => c.status === "good").length, total: measured.length };
}
