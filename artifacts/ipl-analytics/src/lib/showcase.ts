// The owner's role showcase (public/data/auction-showcase.json, imported by scripts/auction-2027/import-showcase.ts).
// Owner-collected evidence: orders discovery, and the server uses its role scores where our ball record is thin. Never prices; projected roles never count.

export type View = "balanced" | "form" | "young_talent" | "stalwarts";


/** Showcase role → Recruitment Navigator position id (null: role or phase still to confirm). */
export const ROLE_NAV: Record<string, string | null> = {
  "Opener": "opener", "No. 3 / top order": "top", "Middle order (4–5)": "middle", "Finisher (6–7)": "finisher", "Wicketkeeper-batter": "keeper",
  "Pace · powerplay": "pace-pp", "Pace · middle overs": "pace-mid", "Pace · death": "pace-death", "Left-arm pace": "left-pace",
  "Leg-spin / wrist spin": "wrist", "Off-spin": "off", "Left-arm spin": "left-spin", "Pace all-rounder": "pace-ar", "Spin all-rounder": "spin-ar", "Role / phase to confirm": null,
};

export type RoleTier = "primary" | "secondary" | "projected";
/** Primary: the registry or tactical matrix shows him doing it. Secondary: listed, unverified or a candidate. Projected: not yet shown. */
export function roleTier(status: string): RoleTier {
  if (/projection|projected/i.test(status)) return "projected";
  if (/^(registry primary role|matrix \/ registry role|matrix \/ registry phase|registry role|registry wicketkeeper role|registry \/ scouting role|tactical primary role|tactical master)$/i.test(status)) return "primary";
  return "secondary";
}

type Ev = Record<string, unknown>;
export interface ShowcasePlayer {
  auction_serial: number; set_number: number; set_code: string; player: string; country: string; origin: string; capped_status: string; cohort: string; age: number | null;
  official_role: string; registry_primary: string | null; registry_alternative: string | null; bowling_style: string | null; roles: Record<string, string>;
  registry_source_status: string | null; registry_source_type: string | null; matrix_evidence: string | null;
  recent_matches: number | null; recent_runs: number | null; recent_bat_innings: number | null; recent_strike_rate: number | null; recent_wickets: number | null; recent_bowl_innings: number | null; recent_economy: number | null;
  ipl_caps: number | null; t20i_caps: number | null; form_score: number | null; form_basis: string | null; experience_index: number | null; development_index: number | null; development_pathway: boolean | null;
  cross_format_context_index: number | null; showcase_score: number | null; score_status: string; production_gate: string | null; bat_signal: number | null; bowl_signal: number | null;
  source_urls: string[]; scouting_context: string | null; published_evidence: Ev[]; supplementary_evidence: Ev[]; evidence_patch: Ev[];
  display_rank: number | null; form_rank: number | null; young_talent_rank: number | null; stalwarts_rank: number | null;
  scouting: Scouting | null;
}
/** The owner's manual scouting assessment (172 thin-evidence players). fit: best rating on the fit scale; usable: feeds fits and plans. */
export interface Scouting {
  ratings: Record<string, number>; best: number; fit: number; showcaseScale: number; readiness: number | null; potential: number | null; confidence: string;
  visibility: string; reason: string; conflict: string | null; hold: boolean; usable: boolean; group: string; resolved: string | null;
}
export interface Showcase { source: string; purpose: string; cutoff: string; rules: string[]; players: ShowcasePlayer[]; rankings: { role: string; view: View; rank: number; sr: number; status: string; score: number | null }[] }

export const isUnassessed = (p: ShowcasePlayer) => p.showcase_score == null;

/** His role type from the official list: specialism, and pace or spin for bowlers and all-rounders. */
export function roleType(p: Pick<ShowcasePlayer, "official_role" | "bowling_style">): string {
  const spin = /spin|orthodox|break|googly/i.test(p.bowling_style ?? "");
  if (/wicket/i.test(p.official_role)) return "Wicketkeeper";
  if (/batter/i.test(p.official_role)) return "Batter";
  if (/all-rounder/i.test(p.official_role)) return spin ? "Spin all-rounder" : "Pace all-rounder";
  return spin ? "Spinner" : "Pace bowler";
}

/** For one team: each player's place within his role type, in that team's own 1-282 order (unranked last, list order). */
export function typeRanks(players: Pick<ShowcasePlayer, "auction_serial" | "official_role" | "bowling_style">[], teamRank: (sr: number) => number | undefined) {
  const by = new Map<string, number[]>();
  for (const p of players) { const t = roleType(p); (by.get(t) ?? by.set(t, []).get(t)!).push(p.auction_serial); }
  const out = new Map<number, { type: string; k: number; n: number }>();
  for (const [type, list] of by) {
    list.sort((a, b) => (teamRank(a) ?? Infinity) - (teamRank(b) ?? Infinity) || a - b);
    list.forEach((sr, i) => out.set(sr, { type, k: i + 1, n: list.length }));
  }
  return out;
}
