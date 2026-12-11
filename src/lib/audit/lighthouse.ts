// Reads the parts of a Google PageSpeed Insights (Lighthouse) answer that the website check uses.
// Pure code: no server imports, so it can be tested with saved answers.

export type LhAudit = { score: number | null; numericValue: number | null; displayValue: string | null; savingsBytes: number | null };

export type LighthouseRun = {
  strategy: "mobile" | "desktop";
  version: string | null;
  fetchTime: string | null;
  finalUrl: string | null;
  scores: { performance: number | null; accessibility: number | null; bestPractices: number | null; seo: number | null };
  audits: Record<string, LhAudit>;
  screenshot: string | null; // data:image/...;base64,...
};

// Only the audits the check reads. Anything else in the answer is ignored.
export const AUDIT_IDS = [
  "largest-contentful-paint", "cumulative-layout-shift", "total-blocking-time", "first-contentful-paint", "speed-index",
  "server-response-time", "total-byte-weight", "viewport", "target-size", "color-contrast", "font-size", "content-width",
  "image-alt", "document-title", "meta-description", "is-crawlable", "link-text", "canonical", "http-status-code",
  "image-delivery-insight", "modern-image-formats", "uses-optimized-images", "uses-responsive-images",
  "render-blocking-insight", "render-blocking-resources", "unused-javascript",
] as const;

const MAX_SCREENSHOT = 600_000;
const SCREENSHOT = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pct = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : null);

type Raw = {
  lighthouseResult?: {
    lighthouseVersion?: string;
    fetchTime?: string;
    finalDisplayedUrl?: string;
    finalUrl?: string;
    categories?: Record<string, { score?: number | null }>;
    audits?: Record<string, { score?: number | null; numericValue?: number; displayValue?: string; details?: { type?: string; data?: string; overallSavingsBytes?: number } }>;
  };
};

export function parseLighthouse(json: unknown, strategy: "mobile" | "desktop"): LighthouseRun | null {
  const lr = (json as Raw)?.lighthouseResult;
  if (!lr?.audits || !lr.categories) return null;
  const audits: Record<string, LhAudit> = {};
  for (const id of AUDIT_IDS) {
    const a = lr.audits[id];
    if (!a) continue;
    audits[id] = {
      score: num(a.score),
      numericValue: num(a.numericValue),
      displayValue: typeof a.displayValue === "string" ? a.displayValue.slice(0, 120) : null,
      savingsBytes: num(a.details?.overallSavingsBytes),
    };
  }
  const shot = lr.audits["final-screenshot"]?.details?.data;
  return {
    strategy,
    version: lr.lighthouseVersion ?? null,
    fetchTime: lr.fetchTime ?? null,
    finalUrl: lr.finalDisplayedUrl ?? lr.finalUrl ?? null,
    scores: {
      performance: pct(lr.categories.performance?.score),
      accessibility: pct(lr.categories.accessibility?.score),
      bestPractices: pct(lr.categories["best-practices"]?.score),
      seo: pct(lr.categories.seo?.score),
    },
    audits,
    screenshot: typeof shot === "string" && shot.length <= MAX_SCREENSHOT && SCREENSHOT.test(shot) ? shot : null,
  };
}
