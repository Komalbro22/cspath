/**
 * Single source of truth for site-wide metadata and contact info.
 */
export const siteConfig = {
  name: "CS Path",
  tagline: "Know what to study today.",
  description:
    "A free study planner and tracker for Indian Company Secretary (CS) students across CSEET, Executive, and Professional.",
  url: "https://www.cspath.in",
  contactEmail: "contact@cspath.in",
  // TODO: Confirm legal entity / project maintainer name before publishing final policies.
  operatorLabel: "CS Path (Independent Student Project)",
  affiliationNotice:
    "Independent student project. Not affiliated with, endorsed by, or sponsored by ICSI.",
  lastPolicyUpdate: "31 December 2026 (Draft)",
} as const;
