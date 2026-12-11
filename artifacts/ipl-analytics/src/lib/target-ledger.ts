// The shared target ledger: every player's place in every team's ranked lists. One source for all auction tabs.
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/discovery-api";
import { useScenarioEvents, type ScenarioEvent } from "@/lib/scenario-events";

export type Band = "Plan A" | "Plan B" | "Plan C" | "Shortlist" | "Possible option";
export type BuyNow = "Must Pursue" | "Priority Buy" | "Buy at Value" | "Conditional Buy" | "Wait for Alternatives" | "Preserve Purse" | "Pass";
export const BUY_RANK: Record<BuyNow, number> = { "Must Pursue": 6, "Priority Buy": 5, "Buy at Value": 4, "Conditional Buy": 3, "Wait for Alternatives": 2, "Preserve Purse": 1, Pass: 0 };
export interface LedgerEntry { team: string; roleId: string; role: string; priority: string; rank: number; of: number; band: Band; fit: number; chance: number; buyNow?: BuyNow }
export interface LedgerPlayer { srNo: number; name: string; set: string; setNo: number; overseas: boolean; p50: number; sold: number | null; outlook: string; teams: LedgerEntry[]; roles: number; assessments?: { team: string; level: string; reason: string }[]; presentation?: { presented: number; soldIfPresented: number | null; sold: number; presentedUnsold: number; notPresented: number } | null }
export interface LedgerRole { team: string; roleId: string; role: string; priority: string; overseas: boolean; pos?: string; list: { srNo: number; rank: number; band: Band; fit: number; chance: number; buyNow?: BuyNow }[] }
export interface Ledger { bands: Record<Band, string>; notes: string[]; roles: LedgerRole[]; players: LedgerPlayer[] }

export async function fetchLedger(): Promise<Ledger> {
  try { return await apiGet<Ledger>("/api/auction-plan/ledger"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-ledger.json`);
    if (!r.ok) throw new Error("Target lists are not available");
    return r.json();
  }
}
export const useTargetLedger = () => {
  const events = useScenarioEvents();
  return useQuery({ queryKey: ["auction-ledger", events], queryFn: () => (events.length ? apiPost<Ledger>("/api/auction-plan/ledger", { events }) : fetchLedger()), staleTime: 2 * 60_000 });
};
export type { ScenarioEvent };
/** Ledger player by registry list number (Nexus ids are the same list numbers). */
export const ledgerBySr = (l: Ledger | undefined) => new Map((l?.players ?? []).map((p) => [p.srNo, p]));
