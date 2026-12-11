import { combineConfidence, joinNl, toEvidence, type Detector, type EvidenceItem } from "../types";

// Missing SEO fundamentals on the homepage. Reported when at least one major item is missing
// (blocked for Google, no title, no description, no main heading) or at least two minor ones.

type Item = EvidenceItem & { confidence: number; major: boolean };

export const seoBasics: Detector = {
  key: "seo_basics",
  type: "seo",
  version: 1,
  needsWebsite: true,
  detect({ company, website: w }) {
    if (!company.website_domain || !w) return "skip";
    if (!w.reachable || !w.home) return "skip"; // a site that is down is the website-health signal
    const h = w.home;
    const url = w.finalUrl ?? `https://${w.domain}/`;
    const items: Item[] = [];

    if (h.noindex) items.push({ code: "noindex", label: "de homepage vraagt Google om hem niet te tonen", confidence: 0.9, major: true, url });
    if (!h.title) items.push({ code: "no_title", label: "de homepage heeft geen paginatitel", confidence: 0.9, major: true, url });
    else if (h.title.length < 15) items.push({ code: "title_short", label: `de paginatitel is erg kort ("${h.title}")`, value: h.title, confidence: 0.5, major: false, url });
    else if (h.title.length > 70) items.push({ code: "title_long", label: "de paginatitel is te lang voor Google", value: h.title.length, confidence: 0.4, major: false, url });
    if (!h.description) items.push({ code: "no_description", label: "geen omschrijving voor Google (meta description)", confidence: 0.8, major: true, url });
    if (!h.h1.length) items.push({ code: "no_h1", label: "geen hoofdkop (H1) op de homepage", confidence: 0.7, major: true, url });
    if (w.sitemapFound === false) items.push({ code: "no_sitemap", label: "geen sitemap voor zoekmachines", confidence: 0.5, major: false, url });
    if (!h.lang) items.push({ code: "no_lang", label: "de taal van de pagina is niet ingesteld", confidence: 0.4, major: false, url });
    if (!h.structuredData) items.push({ code: "no_structured_data", label: "geen bedrijfsgegevens voor Google (structured data)", confidence: 0.35, major: false, url });
    if (h.images >= 5 && h.imagesWithoutAlt / h.images > 0.5)
      items.push({ code: "images_no_alt", label: `${h.imagesWithoutAlt} van ${h.images} afbeeldingen zonder beschrijving`, value: h.imagesWithoutAlt, confidence: 0.5, major: false, url });

    const majors = items.filter((i) => i.major).length;
    if (majors === 0 && items.length < 2) return "none";
    const ordered = [...items.filter((i) => i.major), ...items.filter((i) => !i.major)];
    return {
      type: "seo",
      detector: "seo_basics",
      version: 1,
      fingerprint: items.map((i) => i.code).sort().join("+"),
      summary: `Vindbaarheid ${w.domain}: ${joinNl(ordered.slice(0, 3).map((i) => i.label))}.`.slice(0, 500),
      sourceName: "Website van het bedrijf",
      sourceUrl: url,
      evidence: ordered.map(toEvidence),
      // Minor items alone are weaker evidence that the company needs help.
      confidence: Math.round(combineConfidence(items.map((i) => i.confidence)) * (majors ? 1 : 0.8) * 100) / 100,
      metadata: { issues: items.map((i) => i.code).sort(), majors, title: h.title || null, checkedAt: w.checkedAt },
    };
  },
};
