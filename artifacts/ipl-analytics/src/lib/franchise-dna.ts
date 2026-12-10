// Client for Franchise Recruitment DNA + Core Protection (GET /api/auction-2027/franchise-dna, static fallback /data/franchise-dna.json).
import { apiGet } from "./discovery-api";

export type ConnectionKind = "former-ipl" | "sister-league" | "auction-buyer" | "bid" | "underbidder" | "home-state" | "trial";
export interface Connection { team: string; kind: ConnectionKind; detail: string; basis: "record" | "commentary" | "reported"; url?: string; when?: string }
export interface CorePlayer { player: string; xiRole: string; status: string; overseas: boolean; group: string | null; backups: string[]; mandates: string[]; lastT20: string | null; t20Last365: number | null; cover: "backup in squad" | "auction mandate" | "exposed" }
export interface TeamDna {
  team: string;
  dna: { lotsBidOn: number; bought: number; spendLakh: number; lostAsLastRival: number; biggestBuys: string[]; biggestMisses: string[] };
  categories: { category: string; mandates: string[]; budgetLakh: number; share: number }[];
  continuity: { mandateId: string; plan: string; srNo: number; name: string; links: ConnectionKind[] }[];
  core: CorePlayer[];
}
export interface FranchiseDnaSnapshot {
  meta: { registryVersion: string; builtAt: string; sources: Record<string, string>; linksCoverage: string; linksReviewedAt: string | null; backtest: string };
  categories: string[];
  players: { listSrNo: number; linked: boolean; connections: Connection[] }[];
  teams: TeamDna[];
}

export const KIND_LABEL: Record<ConnectionKind, string> = {
  "former-ipl": "Former IPL team", "sister-league": "Sister franchise", "auction-buyer": "Bought him before", bid: "Bid for him",
  underbidder: "Last rival bidder", "home-state": "Home state", trial: "Trial (reported)",
};
export const BASIS_NOTE: Record<Connection["basis"], string> = {
  record: "match or auction record", commentary: "named in ESPNcricinfo live auction commentary", reported: "media report, not confirmed by the franchise",
};

export async function fetchFranchiseDna(): Promise<FranchiseDnaSnapshot> {
  try { return await apiGet<FranchiseDnaSnapshot>("/api/auction-2027/franchise-dna"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/franchise-dna.json`);
    if (!r.ok) throw new Error("Franchise DNA is not available");
    return r.json();
  }
}
