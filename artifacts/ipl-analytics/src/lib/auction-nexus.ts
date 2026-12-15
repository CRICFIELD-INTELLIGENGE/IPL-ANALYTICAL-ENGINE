import briefing from "../../../api-server/data/auction-2027/pre-auction-briefing.json";
// Client for the Auction Nexus snapshot. Production has no API for these pages, so the static copy is the fallback.
import { apiGet } from "./discovery-api";

export type Quant = { p10: number; p50: number; p90: number; mean?: number };
export interface NexusPlayer {
  id: number; name: string; set: string; setNo: number; reserve: number; overseas: boolean; country: string | null; role: string; capped: string; age: number | null;
  groups: string[]; valueSource: "model" | "history" | "editorial"; prior: { median: number; sigma: number };
  fit: Record<string, { rpm: number; enters: boolean }>;
  sold: number; unsold: number; price: Quant | null; buyers: { team: string; share: number }[]; bidders: number; war: number; accelerated: number;
  order: { earlyPrice: number | null; latePrice: number | null; earlySold: number | null; lateSold: number | null };
  heat: number; tier: string; orderSensitivity: number | null;
}
export interface NexusTeam {
  team: string; purseLakh: number; squad: number; overseas: number; slots: number; overseasSlots: number; need: Record<string, number>;
  dna: { auctions: number; buys: number; spendCr: number; medianPriceLakh: number; overseasSpendShare: number | null; topBuyShare: number | null; uncappedBuyShare: number | null; premiumBuys: number };
  sim: { spend: Quant; purseLeft: number; squad: { p50: number; full: number }; targets: { id: number; share: number }[]; roleBuys: Record<string, number> };
}
export interface NexusScenario { label: string; run: number; totalSpend: number; teams: Record<string, { purseLeft: number; squad: number; buys: { id: number; price: number }[] }> }
export interface Nexus {
  version: string; builtAt: string; cutoff: string; status: "pre-auction" | "live"; observed: number;
  config: { runs: number; seed: number; minSquad: number; maxSquad: number; maxOverseas: number };
  rules: { increments: string };
  market: { candidates: number; sets: number; slots: number; overseasSlots: number; purseLakh: number; expectedSold: number; expectedSpendLakh: number };
  roles: string[]; roleTargets: Record<string, number>;
  teams: NexusTeam[]; players: NexusPlayer[];
  sets: { setNo: number; code: string; players: number[]; expectedSold: number; expectedSpendLakh: number }[];
  scenarios: NexusScenario[];
  runs: { requested: number; valid: number; invalid: number; ms: number; convergence: { maxSaleRateDrift: number; maxStdError: number } };
  backtest: { tested: number; maeLakh: number; medianAeLakh: number; reserveBaselineMaeLakh: number; reserveBaselineMedianAeLakh: number; coverage80: number; byYear: { year: number; n: number; maeLakh: number; reserveMaeLakh: number; coverage80: number }[] };
}
export interface NexusRun { seed: number; runs: Nexus["runs"]; market: { expectedSold: number; expectedSpendLakh: number }; teams: Record<string, NexusTeam["sim"]>; players: { id: number; sold: number; price: Quant | null; buyers: { team: string; share: number }[]; heat: number }[] }

function applyBriefing(snapshot: Nexus): Nexus {
  const withdrawn = new Set(briefing.withdrawnLots.map(({ lot }) => lot));
  const teams = snapshot.teams.map((team) => {
    const purseLakh = (briefing.pursesLakh as Record<string, number | undefined>)[team.team];
    const slotDelta = team.team === "PBKS" || team.team === "LSG" ? Math.max(0, (team.team === "PBKS" ? 7 : 8) - team.slots) : 0;
    return { ...team, purseLakh: purseLakh ?? team.purseLakh, slots: team.slots + slotDelta, squad: team.squad - slotDelta,
      overseasSlots: team.overseasSlots + slotDelta, overseas: team.overseas - slotDelta };
  });
  return {
    ...snapshot, teams,
    market: { ...snapshot.market, purseLakh: teams.reduce((sum, team) => sum + team.purseLakh, 0),
      slots: teams.reduce((sum, team) => sum + team.slots, 0),
      overseasSlots: teams.reduce((sum, team) => sum + team.overseasSlots, 0) },
    players: snapshot.players.map((player) => withdrawn.has(player.id)
      ? { ...player, sold: 0, unsold: 0, price: null, buyers: [], bidders: 0, war: 0, accelerated: 0, heat: 0,
          order: { earlyPrice: null, latePrice: null, earlySold: null, lateSold: null }, orderSensitivity: null, tier: "Withdrawn" }
      : player),
  };
}

export async function fetchNexus(): Promise<Nexus> {
  try { return applyBriefing(await apiGet<Nexus>("/api/auction-nexus")); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-nexus.json`);
    if (!r.ok) throw new Error("Auction Nexus is not available");
    return applyBriefing(await r.json());
  }
}
export const fetchNexusRun = (runs: number, seed: number) => apiGet<NexusRun>(`/api/auction-nexus/simulate?runs=${runs}&seed=${seed}`);

export const cr = (lakh: number | null | undefined) => (lakh == null ? "—" : lakh >= 100 ? `₹${(lakh / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(lakh)} L`);
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const ROLE_LABEL: Record<string, string> = { batter: "Batters", wicketkeeper: "Keepers", "all-rounder": "All-rounders", pace: "Pace", spin: "Spin", bowler: "Other bowlers" };
