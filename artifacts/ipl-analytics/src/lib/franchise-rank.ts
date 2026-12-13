// One pick order per franchise covering all 282 players, so every player has a number for every team.
// Each player gets one preference score for the team:
//   on its role lists  → best (fit × priority weight) over those roles, so a strong fit for a P1 role beats a weak P0 option;
//   not on its lists   → his best Navigator role fit (else the owner's showcase score) × OFF_LIST, so a star the team
//                        has no role for still outranks its outside options;
//   unassessed         → last, on the scouting watchlist, in official list order (never by price).
// shortcut: a weighted sort over existing outputs, not a validated model; replace if a per-team value model is built.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./discovery-api";
import { useTargetLedger, type Ledger } from "./target-ledger";
import { useShowcase } from "./showcase-query";

export interface NavRoles { positions: { id: string; label: string; candidates: { listSrNo: number; fit: number | null }[] }[] }
export type RankTier = "list" | "showcase" | "role" | "watchlist";
/** Per player: the owner's manual scouting or balanced showcase score, on the showcase scale (null = unassessed). */
export type ShowcaseScores = Map<number, number | null>;
export interface FranchiseRank { rank: number; of: number; tier: RankTier; note: string }

const PRI: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };
/** How much a role's priority lifts a fit; and the discount for a player the team has no role for. */
const PRI_W: Record<string, number> = { P0: 1, P1: 0.9, P2: 0.8, P3: 0.7 };
const OFF_LIST = 0.75;

export function rankAllForTeams(ledger: Ledger, nav: NavRoles, teams: readonly string[], showcase?: ShowcaseScores): Map<string, Map<number, FranchiseRank>> {
  const best = new Map<number, { fit: number; label: string }>();
  for (const p of nav.positions) for (const c of p.candidates) {
    const b = best.get(c.listSrNo);
    if (c.fit != null && (!b || c.fit > b.fit)) best.set(c.listSrNo, { fit: c.fit, label: p.label }); // unscored: the showcase score is used below
  }
  const out = new Map<string, Map<number, FranchiseRank>>();
  for (const team of teams) {
    const rows = ledger.players.map((p) => {
      const mine = p.teams.filter((e) => e.team === team).map((e) => ({ e, v: e.fit * (PRI_W[e.priority] ?? 0.6) })).sort((a, b) => b.v - a.v || (PRI[a.e.priority] ?? 9) - (PRI[b.e.priority] ?? 9))[0];
      const role = best.get(p.srNo), sc = showcase?.get(p.srNo);
      const off = role ? { v: role.fit * OFF_LIST, why: `best role ${role.label} (fit ${role.fit})` } : sc != null ? { v: sc * OFF_LIST, why: `owner rating ${sc.toFixed(1)}` } : null;
      // A listed player keeps his list score unless his best role elsewhere is worth more to the team.
      if (mine && (!off || mine.v >= off.v)) return { id: p.srNo, tier: "list" as const, v: mine.v, p50: p.p50, note: `${mine.e.priority} · #${mine.e.rank} of ${mine.e.of} for ${mine.e.role} (fit ${mine.e.fit})` };
      if (off) return { id: p.srNo, tier: role ? "role" as const : "showcase" as const, v: off.v, p50: p.p50, note: `${mine ? `Listed lower for ${mine.e.role}; ` : `Not on ${team}'s role lists · `}${off.why}` };
      return { id: p.srNo, tier: "watchlist" as const, v: -1, p50: p.p50, note: "Unassessed · scouting watchlist, official list order" };
    });
    rows.sort((a, b) => b.v - a.v || (a.v < 0 ? 0 : b.p50 - a.p50) || a.id - b.id);
    out.set(team, new Map(rows.map((r, i) => [r.id, { rank: i + 1, of: rows.length, tier: r.tier, note: r.note }])));
  }
  return out;
}

/** Navigator snapshot (same query key as the Navigator page, so it is fetched once). */
export async function fetchNavigator<T = NavRoles>(): Promise<T> {
  try { return await apiGet<T>("/api/auction-2027/navigator"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-navigator.json`);
    if (!r.ok) throw new Error("Recruitment navigator is not available");
    return r.json();
  }
}

export const RANK_TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;

/** Every team's 1–282 order; undefined until both inputs have loaded. */
export function useFranchiseRanks() {
  const ledger = useTargetLedger();
  const nav = useQuery({ queryKey: ["auction-navigator"], queryFn: () => fetchNavigator(), staleTime: 5 * 60_000 });
  const sc = useShowcase();
  // The owner's manual scouting (on the showcase scale) replaces the showcase score where it exists and is not held.
  const scores = useMemo(() => sc.data && new Map(sc.data.players.map((p) => [p.auction_serial, p.scouting && !p.scouting.hold ? p.scouting.showcaseScale : p.showcase_score] as const)), [sc.data]);
  return useMemo(() => (ledger.data && nav.data && sc.isFetched ? rankAllForTeams(ledger.data, nav.data, RANK_TEAMS, scores) : undefined), [ledger.data, nav.data, scores, sc.isFetched]);
}

// One emoji per position so the role list scans at a glance.
export const ROLE_EMOJI: Record<string, string> = {
  opener: "🏏", top: "🎯", middle: "⚙️", finisher: "💥", keeper: "🧤", "pace-pp": "🌅", "pace-mid": "⏱️", "pace-death": "🔥",
  "left-pace": "⚡", wrist: "🪄", off: "🔄", "left-spin": "🌀", "pace-ar": "🦾", "spin-ar": "🧩",
};
