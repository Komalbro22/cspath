/**
 * Single source of truth for site-wide metadata and placeholder contact info.
 * Replace TODO values before public launch.
 */
export const siteConfig = {
  name: "CS Path",
  tagline: "Know what to study today.",
  description:
    "A free study planner and tracker in development for Indian Company Secretary (CS) students across CSEET, Executive, and Professional.",
  // TODO: Replace with production domain before deployment.
  url: "https://cspath.example.com",
  // TODO: Replace with a real monitored email address for copyright and general enquiries.
  contactEmail: "contact@cspath.example.com",
  // TODO: Confirm legal entity / project maintainer name before publishing policies.
  operatorLabel: "CS Path (Independent Student Project)",
  affiliationNotice:
    "Independent student project. Not affiliated with, endorsed by, or sponsored by ICSI.",
  lastPolicyUpdate: "30 December 2026 (Draft)",
} as const;
