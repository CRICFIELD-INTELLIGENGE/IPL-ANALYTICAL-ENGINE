// The owner's role showcase (public/data/auction-showcase.json, imported by scripts/auction-2027/import-showcase.ts).
// Editorial discovery and display order only: never ability, franchise fit or price, and projected roles are not proven ones.

export type View = "balanced" | "form" | "young_talent" | "stalwarts";
export const VIEWS: readonly (readonly [View, string, string])[] = [
  ["balanced", "Balanced", "Form, experience and development together"],
  ["form", "Current form", "Recent available sample only"],
  ["young_talent", "Young talent", "Age 25 or under, with evidence"],
  ["stalwarts", "Stalwarts", "Caps-based experience"],
];
const VIEW_RANK: Record<View, "display_rank" | "form_rank" | "young_talent_rank" | "stalwarts_rank"> = { balanced: "display_rank", form: "form_rank", young_talent: "young_talent_rank", stalwarts: "stalwarts_rank" };

export const COHORTS = [["Indian Capped", "Indian capped"], ["Indian Uncapped", "Indian uncapped"], ["Overseas Capped", "Overseas capped"], ["Overseas Uncapped", "Overseas uncapped"], ["Overseas Associate", "Associate"]] as const;

/** Showcase role → Recruitment Navigator position id (null: role or phase still to confirm). */
export const ROLE_NAV: Record<string, string | null> = {
  "Opener": "opener", "No. 3 / top order": "top", "Middle order (4–5)": "middle", "Finisher (6–7)": "finisher", "Wicketkeeper-batter": "keeper",
  "Pace · powerplay": "pace-pp", "Pace · middle overs": "pace-mid", "Pace · death": "pace-death", "Left-arm pace": "left-pace",
  "Leg-spin / wrist spin": "wrist", "Off-spin": "off", "Left-arm spin": "left-spin", "Pace all-rounder": "pace-ar", "Spin all-rounder": "spin-ar", "Role / phase to confirm": null,
};
export const ROLES = Object.keys(ROLE_NAV);

export type RoleTier = "primary" | "secondary" | "projected";
/** Primary: the registry or tactical matrix shows him doing it. Secondary: listed, unverified or a candidate. Projected: not yet shown. */
export function roleTier(status: string): RoleTier {
  if (/projection|projected/i.test(status)) return "projected";
  if (/^(registry primary role|matrix \/ registry role|matrix \/ registry phase|registry role|registry wicketkeeper role|registry \/ scouting role)$/i.test(status)) return "primary";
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
}
export interface Showcase { source: string; purpose: string; cutoff: string; rules: string[]; players: ShowcasePlayer[]; rankings: { role: string; view: View; rank: number; sr: number; status: string; score: number | null }[] }

export const isUnassessed = (p: ShowcasePlayer) => p.showcase_score == null;
export type Filters = { view: View; roles: string[]; cohorts: string[]; set: string; q: string };
type Except = "roles" | "cohorts" | null;
const matches = (p: ShowcasePlayer, f: Filters, except: Except = null) =>
  (except === "roles" || !f.roles.length || f.roles.some((r) => r in p.roles))
  && (except === "cohorts" || !f.cohorts.length || f.cohorts.includes(p.cohort))
  && (!f.set || p.set_code === f.set) && (!f.q || p.player.toLowerCase().includes(f.q.toLowerCase()));

export type Ranked = { p: ShowcasePlayer; score: number; role: string | null; roleStatus: string | null };
/**
 * The ranked list for the filters: with roles chosen, each player is placed by his best ordering score among those roles in
 * this view (the file's role-specific order); with none, by the file's overall rank for the view. Category filters only
 * narrow the list, which the import checked is the same order as the file's per-category rankings.
 */
export function rank(sc: Showcase, f: Filters): { ranked: Ranked[]; watchlist: ShowcasePlayer[]; notInView: number } {
  const pool = sc.players.filter((p) => matches(p, f));
  const watchlist = pool.filter(isUnassessed).sort((a, b) => a.auction_serial - b.auction_serial);
  const assessed = pool.filter((p) => !isUnassessed(p));
  let ranked: Ranked[];
  if (f.roles.length) {
    const best = new Map<number, Ranked>();
    const by = new Map(assessed.map((p) => [p.auction_serial, p]));
    for (const r of sc.rankings) {
      if (r.view !== f.view || !f.roles.includes(r.role)) continue;
      const p = by.get(r.sr), b = best.get(r.sr);
      if (p && r.score != null && (!b || r.score > b.score)) best.set(r.sr, { p, score: r.score, role: r.role, roleStatus: r.status });
    }
    ranked = [...best.values()].sort((a, b) => b.score - a.score || a.p.auction_serial - b.p.auction_serial);
  } else {
    const key = VIEW_RANK[f.view];
    ranked = assessed.filter((p) => p[key] != null).sort((a, b) => a[key]! - b[key]!).map((p) => ({ p, score: p.showcase_score!, role: null, roleStatus: null }));
  }
  return { ranked, watchlist, notInView: assessed.length - ranked.length };
}

/** Live counts for each role and category chip, given every other filter. */
export function chipCounts(sc: Showcase, f: Filters) {
  const roles = new Map<string, number>(), cohorts = new Map<string, number>();
  for (const p of sc.players) {
    if (matches(p, f, "roles")) for (const r of Object.keys(p.roles)) roles.set(r, (roles.get(r) ?? 0) + 1);
    if (matches(p, f, "cohorts")) cohorts.set(p.cohort, (cohorts.get(p.cohort) ?? 0) + 1);
  }
  return { roles, cohorts };
}
