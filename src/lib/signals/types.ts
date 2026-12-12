// Shared shapes for signal detection. Pure: no server or database code, so it can be tested alone.
//
// A detector looks at what Seinlo knows about one company (its website check, its history) and
// returns at most one finding. Adding a new kind of signal = writing one detector and listing it
// in registry.ts. Storing, de-duplicating and closing findings is shared (engine.ts).

export type SignalKind = "job" | "speed" | "seo" | "grow" | "tender";

export type EvidenceItem = {
  code: string; // stable machine name, e.g. "no_https"
  label: string; // plain Dutch, shown to the agency
  value?: string | number; // the measurement, e.g. 4200 (ms)
  url?: string; // where it was seen
};

export type SignalDraft = {
  type: SignalKind;
  detector: string;
  version: number;
  // Same fingerprint on the next check = the same finding (refreshed, not duplicated).
  fingerprint: string;
  summary: string; // one Dutch sentence, max 500 characters
  sourceName: string; // e.g. "Website van het bedrijf", "KVK Handelsregister"
  sourceUrl: string;
  evidence: EvidenceItem[];
  confidence: number; // 0..1
  metadata: Record<string, unknown>;
  expiresAt?: string | null;
};

export type CompanyForSignals = {
  id: string;
  name: string;
  website_domain: string | null;
  size_band: string | null;
  province: string | null;
  municipality: string | null;
  is_test: boolean;
};

export type FieldChange = { field: string; old_value: unknown; new_value: unknown; changed_at: string; source_id: string };

export type HomeFacts = {
  title: string;
  description: string;
  h1: string[];
  viewport: boolean;
  canonical: string | null;
  lang: string | null;
  noindex: boolean;
  structuredData: boolean;
  openGraph: boolean;
  images: number;
  imagesWithoutAlt: number;
  scripts: number;
  copyrightYear: number | null;
  internalPaths: string[];
  careersUrl: string | null;
  locationPaths: string[];
  growthPhrases: string[];
  // KVK number shown on the site itself (identifier only). Missing in checks made before Phase 10.
  kvkNumber?: string | null;
};

export type CareersFacts = {
  url: string;
  marketingRoles: string[];
  openings: number;
};

export type WebsiteReport = {
  domain: string;
  checkedAt: string;
  reachable: boolean;
  // Why the site could not be checked. "robots" = the site asks bots like ours not to read it: we respect that.
  error: null | "dns" | "timeout" | "tls" | "refused" | "blocked" | "status" | "robots" | "not_html" | "other";
  status: number | null;
  finalUrl: string | null;
  https: boolean;
  httpsWorks: boolean | null;
  httpRedirectsToHttps: boolean | null;
  redirects: number;
  responseMs: number | null;
  htmlBytes: number | null;
  truncated: boolean;
  home: HomeFacts | null;
  robotsFound: boolean;
  sitemapFound: boolean | null;
  careers: CareersFacts | null;
  pagespeed: { performance: number; lcpMs: number | null } | null;
};

export type DetectorContext = {
  company: CompanyForSignals;
  website: WebsiteReport | null;
  previousWebsite: WebsiteReport | null;
  fieldChanges: FieldChange[];
  now: Date;
};

// What a detector returns: a finding, "none" (checked, nothing found: close old findings) or
// "skip" (could not check, e.g. no website: leave old findings alone).
export type DetectResult = SignalDraft | "none" | "skip";

export type Detector = {
  key: string;
  type: SignalKind;
  version: number;
  needsWebsite: boolean;
  detect(ctx: DetectorContext): DetectResult;
};

// Keeps only the evidence fields (drops a detector's own working fields such as confidence).
export function toEvidence(i: EvidenceItem): EvidenceItem {
  const out: EvidenceItem = { code: i.code, label: i.label };
  if (i.value !== undefined) out.value = i.value;
  if (i.url) out.url = i.url;
  return out;
}

// Combines independent pieces of evidence into one confidence: 1 - (1-a)(1-b)..., capped at 0.95.
export function combineConfidence(values: number[]): number {
  const c = 1 - values.reduce((acc, v) => acc * (1 - Math.min(Math.max(v, 0), 1)), 1);
  return Math.round(Math.min(c, 0.95) * 100) / 100;
}

export function joinNl(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} en ${items[items.length - 1]}`;
}
