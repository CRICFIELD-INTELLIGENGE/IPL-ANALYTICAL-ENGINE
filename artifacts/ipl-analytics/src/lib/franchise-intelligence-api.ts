import { useQuery } from "@tanstack/react-query";

export interface XiSlot {
  pos: number;
  player: string;
  role: string;
  overseas: boolean;
  status: string;
  vacant: boolean;
}

export interface ImpactOption {
  option: number;
  player: string;
  purpose: string;
}

export interface RecruitmentMandate {
  id: string;
  role: string;
  nationality: "IND" | "OS";
  priority: "P0" | "P1" | "P2" | "P3";
  replacing: string;
  deployment: string;
  gapType: string;
  status?: string;
}

export interface ScenarioOverride {
  purseCr?: number;
  purseStatus?: string;
  retainedDelta?: string;
  preferredXI?: XiSlot[];
  impactOptions?: ImpactOption[];
  mandates?: RecruitmentMandate[];
}

export interface FranchiseIntelligenceTeam {
  team: string;
  name: string;
  existingCount: number;
  vacancies: number;
  indianSlots: number;
  overseasSlots: number;
  purseCr: number;
  purseStatus: string;
  signatureTactic: string;
  philosophy: string;
  preferredXI: XiSlot[];
  impactOptions: ImpactOption[];
  mandates: RecruitmentMandate[];
  tacticalCoverage: { department: string; assessment: string }[];
  squadStacking: { department: string; count: number }[];
  scenarioOverrides?: {
    shedgeBrar?: Record<string, ScenarioOverride>;
    miStrategy?: Record<string, ScenarioOverride>;
  };
}

export interface ScenarioDefinition {
  id: string;
  label: string;
  defaultOption: string;
  options: { id: string; label: string; summary: string }[];
}

export interface BiddingRivalry {
  profile: string;
  teams: string[];
  intensity: string;
}

export interface FranchiseIntelligenceResponse {
  version: string;
  season: number;
  updatedAt: string;
  scenarios: {
    shedgeBrar: ScenarioDefinition;
    miStrategy: ScenarioDefinition;
  };
  biddingRivalries: BiddingRivalry[];
  team?: FranchiseIntelligenceTeam;
  teams?: FranchiseIntelligenceTeam[];
}

export function useFranchiseIntelligence(team?: string) {
  return useQuery<FranchiseIntelligenceResponse>({
    queryKey: ["franchise-intelligence-2027", team ?? "ALL"],
    queryFn: async () => {
      const apiBase = `${import.meta.env.BASE_URL}api`.replace(/\/+$/, "");
      const url = team
        ? `${apiBase}/auction-2027/franchise-intelligence?team=${encodeURIComponent(team)}`
        : `${apiBase}/auction-2027/franchise-intelligence`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`franchise intelligence ${res.status}`);
      return res.json();
    },
    staleTime: 600_000,
    gcTime: 1_800_000,
    retry: 1,
  });
}

export interface TacticalPhaseMetrics {
  matches: number;
  wins: number;
  winPct: number;
  avgFirstInns: number;
  chaseWinPct: number;
  defendWinPct: number;
  collapseRR: number;
  bat: Record<
    "pp" | "mid" | "death",
    {
      rr: number;
      bndPct: number;
      dotPct: number;
      wkts: number;
      singlesPct?: number;
      twosThreesPct?: number;
      foursPct?: number;
      sixesPct?: number;
      ballsPerBnd?: number;
    }
  >;
  bowl: Record<"pp" | "mid" | "death", { econ: number; bndPct: number; dotPct: number; wkts: number }>;
  bowlOverEcon?: number[];
  bowlDamage?: { totalOvers: number; pct10Plus: number; pct15Plus: number; bndsPerOver: number };
  phaseScores: { ppBat: number; midBat: number; deathBat: number; ppBowl: number; midBowl: number; deathBowl: number };
  scorecard: { dimension: string; score: number; raw: string }[];
  diagnosis: string;
}

export interface MatchTimelineEntry {
  matchId: number;
  date: string;
  opponent: string;
  venue: string;
  won: boolean;
  ppBatRR: number;
  deathBatRR: number;
  ppBowlEcon: number;
  deathBowlEcon: number;
  diagnosis: string;
}

export interface BatterDeployment {
  name: string;
  innings: number;
  runs: number;
  balls: number;
  sr: number;
  avgEntryOver: number;
  ppSR: number | null;
  midSR: number | null;
  deathSR: number | null;
  bndPct: number;
}

export interface BowlerDeployment {
  name: string;
  innings: number;
  overs: number;
  wickets: number;
  econ: number;
  avgFirstOver: number | null;
  ppOvers: number;
  midOvers: number;
  deathOvers: number;
  overHeatmap: number[];
}

export interface DepartureImpactItem {
  player: string;
  batRunSharePct: number;
  ppBowlSharePct: number;
  midBowlSharePct: number;
  deathBowlSharePct: number;
}

export interface CounterstrategyData {
  partnerships: { pair: string; runs: number; balls: number; rr: number; bndPct: number; wkts: number }[];
  bowlingPairs: { pair: string; overs: number; econ: number; wickets: number; bndPct: number; bcei: number }[];
  oppositionMatrix: { opponent: string; batMatchup: string; bowlMatchup: string; risk: "High" | "Medium" | "Low" }[];
}

export interface BrainMapProfile {
  archetype: string;
  summary: string;
  researchQuestion: string;
  retentionRatePct: number;
  allTimeWinPct: number;
  recentWinPct: number;
  ppAggressionRecent: number;
  ppAggressionAllTime: number;
  deathBowlRecent: number;
  deathBowlAllTime: number;
}

/** Precomputed tactical DNA windows (compute-tactical-dna.py WINDOWS); one per Tactical Intelligence season preset. */
export type DnaWindow = "2008_2026" | "2022_2026" | "2024_2026" | "2025_2026" | "2026" | "2025" | "2024";

export interface TacticalDnaResponse {
  version: string;
  sourceDb: string;
  team: string;
  windows: Record<DnaWindow, TacticalPhaseMetrics>;
  deployment: Record<DnaWindow, { batters: BatterDeployment[]; bowlers: BowlerDeployment[] }>;
  departureImpact: DepartureImpactItem[];
  matchTimeline2026?: MatchTimelineEntry[];
  counterstrategy?: CounterstrategyData | null;
  counterstrategyByWindow?: Partial<Record<DnaWindow, CounterstrategyData>>;
  brainMap?: BrainMapProfile | null;
}

export function useTacticalDna(team: string) {
  return useQuery<TacticalDnaResponse>({
    queryKey: ["tactical-dna-2027", team],
    queryFn: async () => {
      const apiBase = `${import.meta.env.BASE_URL}api`.replace(/\/+$/, "");
      const res = await fetch(`${apiBase}/auction-2027/tactical-dna?team=${encodeURIComponent(team)}`);
      if (!res.ok) throw new Error(`tactical dna ${res.status}`);
      return res.json();
    },
    staleTime: 600_000,
    gcTime: 1_800_000,
    retry: 1,
  });
}

export interface TwinFit {
  team: string;
  mandateId: string;
  mandateRole: string;
  priority: string;
  fitScore: number;
  feasibleCeilingCr: number;
  recommendedMaxBidCr: number;
  targetPhase: string;
  phaseBefore: number;
  phaseAfter: number;
}

export interface TwinPlayer {
  name: string;
  country: string;
  overseas: boolean;
  set: string;
  basePriceCr: number;
  archetype: string;
  archetypeKey: string;
  released2027: boolean;
  quality: number;
  consistency: number;
  stats: { runs: number; sr: number; wickets: number; econ: number };
  vector: number[];
  fairValueCr: number;
  monteCarlo: {
    trials: number;
    p10Cr: number;
    p50Cr: number;
    p90Cr: number;
    modalRange: string;
    unsoldPct: number;
    histogram: { range: string; count: number }[];
    teamProbabilities: { team: string; pct: number }[];
  };
  fits: TwinFit[];
}

export interface SimilarityBenchmark {
  benchmark: string;
  role: string;
  team: string;
  vector: number[];
  candidates: {
    name: string;
    overseas: boolean;
    archetype: string;
    similarity: number;
    p50Cr: number;
    vector: number[];
  }[];
}

export interface ResilienceProfile {
  baseline: number;
  scenarios: { id: string; label: string; penalty: number; note: string }[];
}

export interface DigitalTwinResponse {
  version: string;
  poolCount: number;
  pool: TwinPlayer[];
  similarity: SimilarityBenchmark[];
  resilience: Record<string, ResilienceProfile>;
}

export function useAuctionDigitalTwin() {
  return useQuery<DigitalTwinResponse>({
    queryKey: ["auction-digital-twin-2027"],
    queryFn: async () => {
      const apiBase = `${import.meta.env.BASE_URL}api`.replace(/\/+$/, "");
      const res = await fetch(`${apiBase}/auction-2027/digital-twin`);
      if (!res.ok) throw new Error(`digital twin ${res.status}`);
      return res.json();
    },
    staleTime: 600_000,
    gcTime: 1_800_000,
    retry: 1,
  });
}

export interface PlayerDnaResponse {
  name: string;
  sourceDb: string;
  seasons: Record<"2026" | "2025_2026", { team: string; batting: BatterDeployment | null; bowling: BowlerDeployment | null }[]>;
  departures: { team: string; impact: DepartureImpactItem }[];
  auctionProfile: TwinPlayer | null;
  /** [year, team, bat, bowl] raw sums per IPL season and team; see scripts/compute-player-season-dna.py for the column order. */
  history?: SeasonDnaRow[];
  historySource?: string;
}
export type SeasonDnaRow = [number, string, number[] | null, (number | number[])[] | null];

export function usePlayerDna(name?: string) {
  return useQuery<PlayerDnaResponse>({
    queryKey: ["player-dna-2027", name ?? ""],
    enabled: Boolean(name && name.trim().length > 1),
    queryFn: async () => {
      const apiBase = `${import.meta.env.BASE_URL}api`.replace(/\/+$/, "");
      const res = await fetch(`${apiBase}/auction-2027/player-dna?name=${encodeURIComponent(name!)}`);
      if (!res.ok) throw new Error(`player dna ${res.status}`);
      return res.json();
    },
    staleTime: 600_000,
    gcTime: 1_800_000,
    retry: 1,
  });
}

export interface ImpactEraMetrics {
  avgFirstInns: number;
  ppRR: number;
  midRR: number;
  deathRR: number;
  boundaryPct: number;
  wktsPerInns: number;
  totals200PlusPct: number;
}

export interface ImpactTeamData {
  matches2023_2026: number;
  subsUsed: number;
  battingImpacts: number;
  bowlingImpacts: number;
  batImpactPct: number;
  bowlImpactPct: number;
  winPctWithSub: number;
  topSubIn: { player: string; count: number }[];
  topSubOut: { player: string; count: number }[];
  timingHeatmap: number[];
  rankings: { player: string; ipMatches: number; runs: number; sr: number | null; wickets: number; econ: number | null; ipv: number }[];
  timeline: { date: string; season: string; opponent: string; venue: string; won: boolean; innings: number; over: number; inPlayer: string; outPlayer: string; direction: string }[];
  playbook2027: {
    osInStartingXI: number;
    osImpactAllowed: boolean;
    primaryOption: { option: number; player: string; purpose: string } | null;
    secondaryOption: { option: number; player: string; purpose: string } | null;
    allOptions: { option: number; player: string; purpose: string }[];
  };
}

export interface ImpactPlayerResponse {
  version: string;
  source: string;
  team: string;
  iplEvolution: { preRule2018_2022: ImpactEraMetrics; impactEra2023_2026: ImpactEraMetrics };
  leagueComparison: { team: string; subsUsed: number; matches: number; batImpactPct: number; bowlImpactPct: number; winPct: number; flexScore: number }[];
  teamData: ImpactTeamData | null;
  range?: { from: number; to: number } | null;
}

export function useImpactPlayer(team: string, from?: number, to?: number) {
  return useQuery<ImpactPlayerResponse>({
    queryKey: ["impact-player-2027", team, from, to],
    queryFn: async () => {
      const apiBase = `${import.meta.env.BASE_URL}api`.replace(/\/+$/, "");
      const res = await fetch(`${apiBase}/auction-2027/impact-player?team=${encodeURIComponent(team)}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`);
      if (!res.ok) throw new Error(`impact player ${res.status}`);
      return res.json();
    },
    staleTime: 600_000,
    gcTime: 1_800_000,
    retry: 1,
  });
}
