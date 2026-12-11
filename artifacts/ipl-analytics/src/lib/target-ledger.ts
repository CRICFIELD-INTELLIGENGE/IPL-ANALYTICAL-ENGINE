// The shared target ledger: every player's place in every team's ranked lists. One source for all auction tabs.
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";

export type Band = "Plan A" | "Plan B" | "Plan C" | "Shortlist" | "Possible option";
export interface LedgerEntry { team: string; roleId: string; role: string; priority: string; rank: number; of: number; band: Band; fit: number; chance: number }
export interface LedgerPlayer { srNo: number; name: string; set: string; setNo: number; overseas: boolean; p50: number; sold: number | null; outlook: string; teams: LedgerEntry[]; roles: number }
export interface LedgerRole { team: string; roleId: string; role: string; priority: string; overseas: boolean; pos?: string; list: { srNo: number; rank: number; band: Band; fit: number; chance: number }[] }
export interface Ledger { bands: Record<Band, string>; notes: string[]; roles: LedgerRole[]; players: LedgerPlayer[] }

export async function fetchLedger(): Promise<Ledger> {
  try { return await apiGet<Ledger>("/api/auction-plan/ledger"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-ledger.json`);
    if (!r.ok) throw new Error("Target lists are not available");
    return r.json();
  }
}
export const useTargetLedger = () => useQuery({ queryKey: ["auction-ledger"], queryFn: fetchLedger, staleTime: 2 * 60_000 });
/** Ledger player by registry list number (Nexus ids are the same list numbers). */
export const ledgerBySr = (l: Ledger | undefined) => new Map((l?.players ?? []).map((p) => [p.srNo, p]));
