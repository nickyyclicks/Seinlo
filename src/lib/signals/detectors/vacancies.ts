import { joinNl, type Detector } from "../types";

// Marketing vacancies, read from the company's own careers page ("werken bij", "vacatures").
// The company's own site is the most reliable source: it is first-hand and shows what is open now.
// Job boards (Indeed, werk.nl, LinkedIn) offer no open API we may use, so they are not a source.

export const vacancies: Detector = {
  key: "marketing_vacancy",
  type: "job",
  version: 1,
  needsWebsite: true,
  detect({ company, website: w, now }) {
    if (!company.website_domain || !w || !w.reachable || !w.home) return "skip";
    if (!w.home.careersUrl) return "none"; // no careers page linked: nothing open that we can see
    if (!w.careers) return "skip"; // linked but unreadable: say nothing, keep earlier findings
    const roles = w.careers.marketingRoles;
    if (!roles.length) return "none";
    const expires = new Date(now.getTime() + 45 * 864e5).toISOString();
    return {
      type: "job",
      detector: "marketing_vacancy",
      version: 1,
      fingerprint: roles.map((r) => r.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).sort().join("|").slice(0, 200),
      summary: `Zoekt ${roles.length === 1 ? "een" : ""} ${joinNl(roles.slice(0, 2).map((r) => `"${r}"`))} (vacature op de eigen website).`.replace(/\s+/g, " ").slice(0, 500),
      sourceName: "Vacaturepagina van het bedrijf",
      sourceUrl: w.careers.url,
      evidence: roles.map((r) => ({ code: "marketing_role", label: r, url: w.careers!.url })),
      // Read from page text, not a structured feed: good but not certain.
      confidence: roles.length > 1 ? 0.8 : 0.7,
      metadata: { roles, openings: w.careers.openings, checkedAt: w.checkedAt },
      expiresAt: expires,
    };
  },
};
