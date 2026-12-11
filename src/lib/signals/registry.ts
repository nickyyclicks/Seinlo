import { growth } from "./detectors/growth";
import { seoBasics } from "./detectors/seo-basics";
import { vacancies } from "./detectors/vacancies";
import { websiteHealth } from "./detectors/website-health";
import type { Detector, DetectorContext, DetectResult } from "./types";

// Every detector Seinlo runs. To add a signal: write a detector (see types.ts) and add it here.
// TenderNed (aanbestedingen) and business news are planned as their own detectors.
export const DETECTORS: Detector[] = [websiteHealth, seoBasics, vacancies, growth];

export function runDetectors(ctx: DetectorContext, detectors = DETECTORS): { detector: Detector; result: DetectResult }[] {
  return detectors.map((detector) => {
    try {
      return { detector, result: detector.detect(ctx) };
    } catch {
      return { detector, result: "skip" as const }; // one broken detector never stops the others
    }
  });
}
