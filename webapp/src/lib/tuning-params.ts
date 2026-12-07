// The loop's tuning parameters: one set of defaults and bounds for every project. Project.tuning
// keeps only the values that differ. retro moves one of them a week, inside its bounds; guard
// parameters (auto-approve cap, attempt limits, money caps) are not here — only the owner sets those.
export const PARAMS = {
  obsRuns: { label: "Observation threshold, runs in a row", def: 3, min: 2, max: 5 },
  funnelWindowDays: { label: "Funnel measurement window, days", def: 14, min: 7, max: 28 },
  seoWindowDays: { label: "SEO measurement window, days", def: 28, min: 14, max: 56 },
  minDataVisit: { label: "Minimum data: visit, signup", def: 100, min: 50, max: 300 },
  minDataActivation: { label: "Minimum data: activation, checkout start", def: 30, min: 15, max: 100 },
  minDataPayment: { label: "Minimum data: payment", def: 3, min: 3, max: 10 },
  hypothesesInWork: { label: "Hypotheses in work at once (A/B and SEO; bottom of funnel always 1)", def: 3, min: 1, max: 5 },
} as const;
