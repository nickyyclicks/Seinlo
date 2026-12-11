// Plan limits from the business plan. Billing (Mollie) is wired in a later phase.
export type PlanId = "freelancer" | "agency";

export const PLANS = [
  {
    id: "freelancer" as PlanId,
    name: "Freelancer",
    monthly: 29,
    yearly: 290,
    highlight: false,
    limits: { users: 1, leadsPerMonth: 100, trackedCompanies: 50, auditsPerMonth: 20, aiMessagesPerMonth: 50, tenders: false },
    features: ["100 nieuwe leads per maand", "50 bedrijven volgen", "20 websitechecks per maand", "1 provincie"],
  },
  {
    id: "agency" as PlanId,
    name: "Bureau",
    monthly: 79,
    yearly: 790,
    highlight: true,
    limits: { users: 5, leadsPerMonth: 500, trackedCompanies: 500, auditsPerMonth: null, aiMessagesPerMonth: null, tenders: true },
    features: ["500 nieuwe leads, 5 gebruikers", "500 bedrijven volgen", "Onbeperkt checks en berichten", "Heel Nederland en aanbestedingen"],
  },
];

export const TRIAL_DAYS = 14;
