// Client for the detailed player classification and player × franchise role matrix (GET /api/auction-2027/classification).
import { apiGet } from "./discovery-api";

export type Basis = "record" | "list" | "adaptation";
export interface Tag { tag: string; basis: Basis; note?: string }
export const SLOTS = ["Opener", "No. 3", "No. 4", "No. 5", "No. 6", "No. 7 and lower"] as const;
export type Slot = (typeof SLOTS)[number];
export interface MatrixCell { team: string; mandateId: string; role: string; priority: string; score: number; evidence: "record" | "profile" | "owner"; slotFit: string | null; plan: "A" | "B" | "C" | null; ceilingLakh: number | null; alternatives: { role: string; priority: string; score: number }[]; xi: { enters: boolean; replaces: string[]; runsPerMatch: number } | null }
export interface ClassifiedPlayer {
  listSrNo: number; name: string; set: string; evidence: "record" | "profile" | "owner";
  batting: { innings: number; period: "window" | "career"; periodNote: string | null; slots: { slot: Slot; share: number; basis: Basis; level: "primary" | "regular" | "occasional" | "adaptation" }[]; recentShift: string | null; tactical: Tag[] };
  bowling: { balls: number; jobs: Tag[]; style: Tag[] };
  allRounder: Tag | null;
  recruitment: "Indian capped" | "Indian uncapped" | "Overseas capped" | "Overseas uncapped" | "Associate";
  experience: Tag[];
  availability: { lastMatchDaysAgo: number | null; note: string };
  formats: { window: Record<string, number>; career: Record<string, number> };
  adaptations: Record<string, string>;
  matrix: MatrixCell[];
  /** Closest open role per team when none reaches 50 (not a deployment). */
  near?: { team: string; role: string; priority: string; score: number }[];
}
export interface V10BoardEntryClient {
  lot: number;
  rank: number;
  name: string;
  set: string;
  setNo?: number;
  age?: number | null;
  country?: string;
  overseas?: boolean;
  reservePriceLakh: number;
  expectedPriceLakh?: number;
  registeredRole?: string;
  battingHand: string | null;
  bowlingStyle: string | null;
  cappedStatus: string;
  isUserAdded: boolean;
  overrideLabel: string | null;
  primaryTacticalRole?: string;
  altTacticalRoles?: string[];
  wkCapability?: string | null;
  batPositions?: string[];
  bowlingPhases?: string[];
  allRounderOrientation?: string | null;
  tacticalSkills?: string[];
  evidence?: "record" | "profile" | "owner";
  availability?: string;
  window?: "Regular" | "Accelerated";
  otherBoards?: { key: string; role: string; nationality: "IND" | "OS"; rank: number }[];
  matrix?: MatrixCell[];
}

export interface V10BoardClient {
  key: string;
  role: string;
  nationality: "IND" | "OS";
  entries: V10BoardEntryClient[];
}

export interface ClassificationSnapshot {
  meta: {
    window: { from: string; to: string };
    registryVersion: string;
    builtAt: string;
    v10?: {
      version: string;
      boardsCount: number;
      entriesCount: number;
      uniquePlayersCount: number;
      addedCount: number;
      removedCount: number;
      overridesCount: number;
    };
  };
  definitions: Record<string, string>;
  v10Boards?: V10BoardClient[];
  players: ClassifiedPlayer[];
}

export async function fetchClassification(): Promise<ClassificationSnapshot> {
  try { return await apiGet<ClassificationSnapshot>("/api/auction-2027/classification"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-classification.json`);
    if (!r.ok) throw new Error("Player classification is not available");
    return r.json();
  }
}
