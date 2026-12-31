// Single source of truth for CricField's primary navigation (six connected destinations).
// Every href below is an EXISTING route or deep link; nothing here removes or renames a route.
// "match" lists path prefixes that mark the destination active, so deep pages keep their parent highlighted.

export interface NavLeaf {
  label: string;
  href: string;
  detail: string;
}

export interface NavGroup {
  id: "home" | "stats" | "venues" | "teams" | "scores" | "auction" | "editorial";
  label: string;
  /** Where clicking the section label itself goes. */
  href: string;
  summary: string;
  match: string[];
  /** Empty = a plain link with no dropdown. */
  items: NavLeaf[];
}


const GROUPS: NavGroup[] = [
  { id: "home", label: "Home", href: "/", summary: "CricField home", match: ["/"], items: [] },
  {
    id: "stats",
    label: "Stats",
    href: "/stats",
    summary: "Records, player intelligence and analyst tools",
    match: ["/stats", "/analyze", "/players", "/visualizations", "/pressurelab", "/scout", "/scout-lab", "/ai-analyst"],
    items: [
      { label: "Stats Centre", href: "/stats", detail: "Season, team and player tables" },
      { label: "Pressure Lab", href: "/pressurelab", detail: "Clutch, phase and situational player intelligence" },
      { label: "Scout Lab", href: "/scout-lab", detail: "Recruitment workspace and shortlists" },
    ],
  },
  { id: "venues", label: "Venues", href: "/venues", summary: "Grounds, conditions and scoring patterns", match: ["/venues", "/feed/venues"], items: [] },
  {
    id: "teams",
    label: "Teams",
    href: "/team/RCB",
    summary: "One page per franchise: record, squad, tactics, history",
    match: ["/team", "/teams", "/squad-hq", "/tactics", "/dugout", "/ai-analyst/squad-dna", "/ai-analyst/opposition-map", "/ai-analyst/squad-builder"],
    items: [],
  },
  { id: "scores", label: "Scores", href: "/scores", summary: "Results and match detail", match: ["/scores", "/match"], items: [] },
  {
    id: "auction",
    label: "Auction",
    href: "/pulse",
    summary: "Live results, then strategy, bid caps and player intelligence",
    match: ["/pulse", "/auction", "/ai-analyst/auction-nexus", "/ai-analyst/auction-war-room", "/ai-analyst/auction-valuation", "/ai-analyst/player-pool", "/ai-analyst/strategy-sim", "/ai-analyst/strategy", "/retention-room", "/retentions"],
    items: [
      { label: "Auction Pulse", href: "/pulse", detail: "Live results, sales and purses" },
      { label: "Auction Nexus", href: "/ai-analyst/auction-nexus", detail: "Strategy, bid caps and player intel" },
    ],
  },
  {
    id: "editorial",
    label: "Editorials",
    href: "/editorials",
    summary: "Stories, editorials and interactive cricket",
    match: ["/editorials", "/dugout/articles", "/intelligence", "/feed", "/arcade", "/articles"],
    items: [],
  },
];

const ORDER: NavGroup["id"][] = ["home", "teams", "stats", "venues", "auction", "scores", "editorial"];
export const NAV_GROUPS: NavGroup[] = ORDER.map((id) => GROUPS.find((g) => g.id === id)!);

const clean = (p: string) => p.split("?")[0].replace(/\/+$/, "") || "/";

/** True when `path` is the prefix route or one of its children. */
export const pathMatches = (path: string, prefix: string) => {
  const p = clean(path);
  return p === prefix || p.startsWith(`${prefix}/`);
};

/** Longest-match so /ai-analyst/auction-nexus lands on Franchise HQ, not Ask CricField. */
export function activeGroup(path: string): NavGroup["id"] | null {
  let best: { id: NavGroup["id"]; len: number } | null = null;
  for (const g of NAV_GROUPS) {
    for (const m of g.match) {
      if (pathMatches(path, m) && (!best || m.length > best.len)) best = { id: g.id, len: m.length };
    }
  }
  return best?.id ?? null;
}
