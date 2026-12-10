// One pick order per franchise covering all 282 players, so every player has a number for every team.
// Tier 1: on that team's own role lists (priority first, then list position).
// Tier 2: not on that team's lists, ranked by the owner's scouting score (all formats, last 12 months).
// Tier 3: no scouting score, ranked by best Navigator role fit, then expected price.
// shortcut: a sort over existing outputs, not a validated model; replace if a per-team value score for all 282 is built.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./discovery-api";
import { useTargetLedger, type Ledger } from "./target-ledger";

export interface NavRoles { positions: { id: string; label: string; candidates: { listSrNo: number; fit: number }[] }[] }
export type RankTier = "list" | "scout" | "role" | "price";
export interface Scouting { players: Record<string, { score: number | null; primary: string; family: string; status: string }> }
export interface FranchiseRank { rank: number; of: number; tier: RankTier; note: string }

const PRI: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

export function rankAllForTeams(ledger: Ledger, nav: NavRoles, teams: readonly string[], scouting?: Scouting): Map<string, Map<number, FranchiseRank>> {
  const best = new Map<number, { fit: number; label: string }>();
  for (const p of nav.positions) for (const c of p.candidates) {
    const b = best.get(c.listSrNo);
    if (!b || c.fit > b.fit) best.set(c.listSrNo, { fit: c.fit, label: p.label });
  }
  const out = new Map<string, Map<number, FranchiseRank>>();
  for (const team of teams) {
    const rows = ledger.players.map((p) => {
      const mine = p.teams.filter((e) => e.team === team).sort((a, b) => (PRI[a.priority] ?? 9) - (PRI[b.priority] ?? 9) || a.rank / a.of - b.rank / b.of)[0];
      const role = best.get(p.srNo), sc = scouting?.players[p.srNo];
      if (mine) return { id: p.srNo, tier: "list" as const, k: [PRI[mine.priority] ?? 9, mine.rank / mine.of, -mine.fit], note: `${mine.priority} · #${mine.rank} of ${mine.of} for ${mine.role}` };
      if (sc?.score != null) return { id: p.srNo, tier: "scout" as const, k: [-sc.score, -p.p50, p.srNo], note: `Not on ${team}'s lists · scouting score ${sc.score.toFixed(1)} · ${sc.primary}${sc.status === "Provisional audit" ? " (provisional)" : ""}` };
      if (role) return { id: p.srNo, tier: "role" as const, k: [-role.fit, -p.p50, p.srNo], note: `Not on ${team}'s lists · best role ${role.label} (fit ${role.fit})` };
      return { id: p.srNo, tier: "price" as const, k: [-p.p50, p.srNo, 0], note: "No scouting data yet · ordered by expected price" };
    });
    const tierOrder = { list: 0, scout: 1, role: 2, price: 3 };
    rows.sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier] || a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2]);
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
