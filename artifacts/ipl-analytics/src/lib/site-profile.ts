// Official CricField public profile & verified communication channels.
// Any optional field left empty ("") is omitted rather than shown as a placeholder.

export const SITE = {
  projectName: "CricField",
  tagline: "Independent cricket statistics, tactical analytics and franchise intelligence.",
  x: "https://x.com/Cricfield_in",
  instagram: "https://www.instagram.com/cricfield.in/",
  linkedin: "https://www.linkedin.com/company/145487971/",
  /** Official business email; omitted when not configured. */
  email: "contact@cricfield.in",
} as const;

export const hasLink = (v: string) => v.trim().length > 0;
