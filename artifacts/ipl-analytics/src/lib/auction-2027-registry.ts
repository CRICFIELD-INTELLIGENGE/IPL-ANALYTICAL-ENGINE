// Client for the official IPL 2027 auction registry (/api/auction-2027/registry).
// Every page that shows the 2027 pool reads it here, so they show the same players and prices.
import { apiGet } from "./discovery-api";

export type Coverage = "current" | "partial" | "no_records" | "identity_review" | "unavailable";
export type RegistryRole = "BAT" | "WK" | "AR" | "BOWL";
export type NeedGroup = "batter" | "wicketkeeper" | "all-rounder" | "pace" | "spin" | "bowler";

/** The owner's role showcase for one player (owner-collected evidence; see data/auction-showcase.json). */
export interface ShowcaseRow {
  cohort: string; unassessed: boolean; status: string; context: string | null; ranks: Record<"balanced" | "form" | "young_talent" | "stalwarts", number | null>;
  roles: { role: string; status: string }[]; scores: { showcase: number | null; form: number | null; experience: number | null; development: number | null }; sources: string[];
}
export interface RegistryRow {
  showcase?: ShowcaseRow | null;
  listSrNo: number; setNo: number; setCode: string; name: string; country: string; overseas: boolean; age: number | null;
  specialism: string; role: RegistryRole; battingHand: string | null; bowlingStyle: string | null; cappedStatus: string;
  reservePriceLakh: number; team2026: string | null; iplCaps: number | null; t20Caps: number | null;
  identity: "matched" | "review" | "ambiguous" | "unmatched"; canonicalId: string | null;
  coverage: Coverage; daysSinceLastMatch: number | null; lastMatch: { date: string; competition: string; team: string; opponent: string } | null;
  last10: { matches: number; runs: number; strikeRate: number | null; wickets: number; economy: number | null } | null;
  season1Matches: number | null;
  pressure: { batting: { value: number | null; balls: number } | null; bowling: { value: number | null; balls: number } | null } | null;
  expectedLakh: number | null;
  jobs: { main: string[]; also: string[] } | null;
  soldLikelihood: number | null;
  fitTop: { team: string; runsPerMatch: number }[] | null;
  v10?: {
    memberships: { boardKey: string; role: string; nationality: "IND" | "OS"; rank: number; totalInBoard: number; isUserAdded: boolean; overrideLabel: string | null }[];
    bestRank: number | null;
  };
  /** Franchises whose auction plan names this player as Plan A/B/C (same source as Auction Strategy). */
  targets?: { team: string; plan: "A" | "B" | "C"; role: string; priority: string }[];
  last10Series: { runs: number | null; wickets: number | null; outcome: string | null }[] | null;
  auction: { status: string; team?: string | null; priceLakhs?: number | null; sourceUrl?: string; conflict?: string };
}
export interface RegistryMeta {
  version: string; builtAt: string; cutoff: string; count: number;
  source: { title: string; publisher: string; articleUrl: string; pdfUrl: string; pdfSha256: string; retrievedAt: string };
  warehouse: { name: string; lastIngest: string; latestMatchByCompetition: Record<string, string> };
  pressure: { version: string; gate: { minBalls: number; minMatches: number }; note: string };
  definitions: { windows: Record<string, string>; coverage: Record<Coverage, string> };
  roleDna: { window: { from: string; to: string }; league: { battingStrikeRate: number[]; bowlingEconomy: number[] }; note: string } | null;
  teams2027: Record<string, { retained: number; unrated: number; slots: number; overseasSlots: number; strength: number; gaps: string[] }> | null;
  fitModel: { snapshot: string; units: string; note: string } | null;
  summary: { players: number; identity: Record<string, number>; coverage: Record<string, number>; pressureQualified: { batting: number; bowling: number } };
}
export interface RegistryPage {
  meta: RegistryMeta; total: number; page: number; pageSize: number; pages: number; rows: RegistryRow[];
  facets: { showcase?: { roles: { value: string; count: number }[]; cohorts: { value: string; count: number }[] }; sets: { value: string; setNo: number }[]; roles: { value: string; count: number }[]; countries: { value: string; count: number }[]; capped: { value: string; count: number }[]; coverage: { value: string; count: number }[]; identity: { value: string; count: number }[] };
}
type Totals = { matches: number; from: string | null; to: string | null; competitions: string[]; batting: { innings: number; runs: number; balls: number; outs: number; fours: number; sixes: number; fifties: number; strikeRate: number | null; average: number | null }; bowling: { innings: number; balls: number; runs: number; wickets: number; economy: number | null; average: number | null; strikeRate: number | null }; fielding: { catches: number; stumpings: number } };
type PressureRole = { status: "qualified"; adjustedPer100: number; interval90: [number, number]; pressureBalls: number; pressureMatches: number; competitions: string[] } | { status: "insufficient_sample" | "no_sample"; pressureBalls: number; pressureMatches?: number };
export interface Dossier {
  showcase?: ShowcaseRow | null;
  meta: RegistryMeta;
  targets?: RegistryRow["targets"];
  auction: RegistryRow["auction"];
  valuation: { modelVersion: string | null; label: string; marketLakh: number; lowLakh: number; highLakh: number } | null;
  /** The shared auction-market estimate (Auction Nexus): the same figures Strategy, Scout Lab and Nexus show. */
  market: {
    p10: number; p50: number; p90: number; sold: number | null; source: "forecast" | "reserve"; salaryCapLakh: number | null;
    editorial: { label: string; researchDate: string; expectedLowLakh: number | null; expectedHighLakh: number | null; upperLakh: number } | null;
  };
  player: {
    listSrNo: number; setNo: number; setCode: string; displayName: string; country: string; stateAssociation: string | null; dob: string | null; age: number | null;
    specialism: string; battingHand: string | null; bowlingStyle: string | null; testCaps: number | null; odiCaps: number | null; t20Caps: number | null; iplCaps: number | null;
    team2026: string | null; ipl2026Matches: number | null; cappedStatus: string; reservePriceLakh: number; page: number;
    identity: { status: string; method: string; registerName: string | null; canonicalId: string | null; note: string; evidence: { kind: string; detail: string; supports: boolean | null }[]; candidates: { registerName: string; supports: number; conflicts: number }[] };
    coverage: { status: Coverage; daysSinceLastMatch: number | null; gaps: string[]; scorecardOnlyMatches: number };
    form: null | { totalMatches: number; lastMatch: RegistryRow["lastMatch"]; windows: Record<"last5" | "last10" | "days30" | "days90" | "season1" | "season3", Totals>; log: { matchId: number; date: string; competition: string; season: string; team: string; opponent: string; venue?: string | null; outcome?: string; batting: { runs: number; balls: number; out: boolean } | null; bowling: { balls: number; runs: number; wickets: number } | null; catches: number; stumpings: number }[] };
    pressure: { status: "computed"; batting: PressureRole; bowling: PressureRole } | { status: "unavailable"; reason: string };
    role?: { window: { from: string; to: string }; jobs: { main: string[]; also: string[] }; battingPositions: { innings: number; top: number; middle: number; finisher: number; recent?: { innings: number; top: number; middle: number; finisher: number; from: string | null } };
      phases: { phase: string; batting: { balls: number; runs: number; outs: number; strikeRate: number; leagueStrikeRate: number } | null; bowling: { balls: number; runs: number; wickets: number; economy: number; leagueEconomy: number } | null }[] } | null;
    fit?: { model: string; rar: number; soldLikelihood: number | null; teams: { team: string; runsPerMatch: number; entersBestSide: boolean; replaces: string[]; gapsClosed: string[]; overseasBlocked: boolean }[] } | null;
  };
}

export const JOBS = ["Top order", "Middle order", "Finisher", "New ball", "Middle overs", "Death"] as const;
export type Job = (typeof JOBS)[number];
export interface RegistryFilters {
  q?: string; set?: string; role?: RegistryRole; country?: string; overseas?: boolean; capped?: string; coverage?: Coverage; identity?: string;
  need?: NeedGroup; minMatches?: number; pressure?: "batting" | "bowling"; job?: Job; bowling?: "pace" | "spin"; batHand?: "LHB" | "RHB"; bowlArm?: "left" | "right"; maxExpected?: number; fitTeam?: string; roles?: string; cohort?: string; sort?: "showcase" | "showcaseForm" | "youngTalent" | "stalwarts" | "list" | "reserve" | "runs" | "wickets" | "pressure" | "recent" | "value" | "fit" | "age"; page?: number; pageSize?: number;
}
export function fetchRegistry(f: RegistryFilters) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== "" && v !== null) qs.set(k, String(v));
  return apiGet<RegistryPage>(`/api/auction-2027/registry${qs.size ? `?${qs}` : ""}`);
}
export const fetchDossier = (listSrNo: number) => apiGet<Dossier>(`/api/auction-2027/registry/${listSrNo}`);

export const lakhLabel = (l: number) => (l >= 100 ? `₹${(l / 100).toFixed(l % 100 ? 2 : 0)} Cr` : `₹${l} L`);
export const COVERAGE_LABEL: Record<Coverage, string> = { current: "Recent form", partial: "Partial coverage", no_records: "No T20 records", identity_review: "Identity in review", unavailable: "No warehouse record" };
