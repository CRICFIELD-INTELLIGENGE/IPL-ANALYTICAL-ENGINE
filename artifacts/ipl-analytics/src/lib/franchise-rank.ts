// One pick order per franchise covering all 282 players, so every player has a number for every team.
// Each player gets one preference score for the team:
//   on its role lists  → best (fit × priority weight) over those roles, so a strong fit for a P1 role beats a weak P0 option;
//   not on its lists   → his best Navigator role fit (else the owner's scouting score) × OFF_LIST, so a star the team
//                        has no role for still outranks its outside options;
//   no rating at all   → after everyone rated, by expected price.
// shortcut: a weighted sort over existing outputs, not a validated model; replace if a per-team value model is built.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./discovery-api";
import { useTargetLedger, type Ledger } from "./target-ledger";

export interface NavRoles { positions: { id: string; label: string; candidates: { listSrNo: number; fit: number }[] }[] }
export type RankTier = "list" | "scout" | "role" | "price";
export interface Scouting { players: Record<string, { score: number | null; primary: string; family: string; status: string }> }
export interface FranchiseRank { rank: number; of: number; tier: RankTier; note: string }

const PRI: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };
/** How much a role's priority lifts a fit; and the discount for a player the team has no role for. */
const PRI_W: Record<string, number> = { P0: 1, P1: 0.9, P2: 0.8, P3: 0.7 };
const OFF_LIST = 0.75;

export function rankAllForTeams(ledger: Ledger, nav: NavRoles, teams: readonly string[], scouting?: Scouting): Map<string, Map<number, FranchiseRank>> {
  const best = new Map<number, { fit: number; label: string }>();
  for (const p of nav.positions) for (const c of p.candidates) {
    const b = best.get(c.listSrNo);
    if (!b || c.fit > b.fit) best.set(c.listSrNo, { fit: c.fit, label: p.label });
  }
  const out = new Map<string, Map<number, FranchiseRank>>();
  for (const team of teams) {
    const rows = ledger.players.map((p) => {
      const mine = p.teams.filter((e) => e.team === team).map((e) => ({ e, v: e.fit * (PRI_W[e.priority] ?? 0.6) })).sort((a, b) => b.v - a.v || (PRI[a.e.priority] ?? 9) - (PRI[b.e.priority] ?? 9))[0];
      const role = best.get(p.srNo), sc = scouting?.players[p.srNo];
      const off = role ? { v: role.fit * OFF_LIST, why: `best role ${role.label} (fit ${role.fit})` } : sc?.score != null ? { v: sc.score * OFF_LIST, why: `scouting score ${sc.score.toFixed(1)} · ${sc.primary}${sc.status === "Provisional audit" ? " (provisional)" : ""}` } : null;
      // A listed player keeps his list score unless his best role elsewhere is worth more to the team.
      if (mine && (!off || mine.v >= off.v)) return { id: p.srNo, tier: "list" as const, v: mine.v, p50: p.p50, note: `${mine.e.priority} · #${mine.e.rank} of ${mine.e.of} for ${mine.e.role} (fit ${mine.e.fit})` };
      if (off) return { id: p.srNo, tier: role ? "role" as const : "scout" as const, v: off.v, p50: p.p50, note: `${mine ? `Listed lower for ${mine.e.role}; ` : `Not on ${team}'s role lists · `}${off.why}` };
      return { id: p.srNo, tier: "price" as const, v: -1, p50: p.p50, note: "No rating yet · ordered by expected price" };
    });
    rows.sort((a, b) => b.v - a.v || b.p50 - a.p50 || a.id - b.id);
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
  const scout = useQuery({ queryKey: ["auction-scouting-ranks"], queryFn: fetchScouting, staleTime: Infinity });
  return useMemo(() => (ledger.data && nav.data && scout.isFetched ? rankAllForTeams(ledger.data, nav.data, RANK_TEAMS, scout.data) : undefined), [ledger.data, nav.data, scout.data, scout.isFetched]);
}

// One emoji per position so the role list scans at a glance.
export const ROLE_EMOJI: Record<string, string> = {
  opener: "🏏", top: "🎯", middle: "⚙️", finisher: "💥", keeper: "🧤", "pace-pp": "🌅", "pace-mid": "⏱️", "pace-death": "🔥",
  "left-pace": "⚡", wrist: "🪄", off: "🔄", "left-spin": "🌀", "pace-ar": "🦾", "spin-ar": "🧩",
};

/** Owner-supplied scouting scores for all 282 (static file); missing file just drops tier 2. */
export async function fetchScouting(): Promise<Scouting | undefined> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/auction-scouting-ranks.json`);
  return r.ok ? r.json() : undefined;
}

/** Navigator positions a player could fill, from the scouting file's role, for players Navigator has not rated.
 *  Where the file does not say which phase or batting position, every position that fits is returned (flagged). */
export function scoutPositions(primary: string, family: string): { ids: string[]; exact: boolean } {
  const p = primary.toLowerCase();
  if (family === "Spin all-rounder") return { ids: ["spin-ar"], exact: true };
  if (family === "Pace all-rounder") return { ids: ["pace-ar"], exact: true };
  if (family === "Spin bowling") {
    if (p.includes("left-arm wrist") || p.includes("leg-spin")) return { ids: ["wrist"], exact: true };
    if (p.includes("off-spin")) return { ids: ["off"], exact: true };
    if (p.includes("left-arm orthodox")) return { ids: ["left-spin"], exact: true };
    return { ids: ["wrist", "off", "left-spin"], exact: false };
  }
  if (family === "Pace bowling") return p.includes("left-arm") ? { ids: ["left-pace"], exact: true } : { ids: ["pace-pp", "pace-mid", "pace-death"], exact: false };
  if (p.includes("wk")) return { ids: ["keeper"], exact: true };
  if (p.includes("top-order")) return { ids: ["top"], exact: true };
  return { ids: ["opener", "top", "middle", "finisher"], exact: false };
}
