// Plan limits from the business plan. Billing (Mollie) is wired in a later phase.
export type PlanId = "freelancer" | "agency";

export const PLANS = [
  {
    id: "freelancer" as PlanId,
    name: "Freelancer",
    monthly: 29,
    yearly: 290,
    highlight: false,
    limits: { users: 1, leadsPerSearch: 10, trackedCompanies: 50, auditsPerMonth: 20, aiMessagesPerMonth: 50, tenders: false },
    features: ["Elke week 10 nieuwe bedrijven", "50 bedrijven volgen", "20 websitechecks per maand", "1 provincie"],
  },
  {
    id: "agency" as PlanId,
    name: "Bureau",
    monthly: 79,
    yearly: 790,
    highlight: true,
    limits: { users: 5, leadsPerSearch: 15, trackedCompanies: 500, auditsPerMonth: null, aiMessagesPerMonth: null, tenders: true },
    features: ["Elke week 15 nieuwe bedrijven, 5 gebruikers", "500 bedrijven volgen", "Onbeperkt checks en berichten", "Heel Nederland en aanbestedingen"],
  },
];

export const TRIAL_DAYS = 14;
