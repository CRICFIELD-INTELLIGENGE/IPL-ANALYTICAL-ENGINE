// Client for the Tactical Intelligence API (/api/tactical/*). Shapes mirror the api-server services in
// services/decision/{season-review,war-room,captaincy-season,player-tactical,gap-diagnosis,brain-map}.ts.
import { useQuery } from "@tanstack/react-query";
import { apiGet, qs } from "@/lib/discovery-api";

export interface Meta { source: string; warehouseVersion: string; definitions: Record<string, string>; modelVersion?: string }
export interface Envelope { filters: Record<string, unknown>; sample: Record<string, unknown>; matchIds: string[]; meta: Meta }

export interface PhaseView { rpo: number; league: number; wkts: number; balls: number; bndPct: number | null; edge: number }
export interface Contribution { id: number; name: string; role: "bat" | "bowl"; line: string; vsPar: number }
export interface MatchRow {
  matchId: string; date: string; season: number; stage: string | null; knockout: boolean; opponent: string; venue: string; result: string; won: boolean | null;
  toss: { won: boolean; decision: string | null } | null; battedFirst: boolean | null; score: { us: string; them: string };
  phases: { phase: string; bat: PhaseView | null; bowl: PhaseView | null }[]; problems: string[];
  winProbability: { over: number; us: number }[] | null; turningPoints: { over: number; delta: number; by: string; detail: string }[];
  expensiveOvers: { over: number; bowler: string; runs: number }[]; bestPartnership: { batters: string; runs: number; balls: number } | null;
  aboveExpectation: Contribution[]; belowExpectation: Contribution[]; firstSpinOver: number | null;
  replay: { matchId: string; fieldingCaptain: string; ours: boolean } | null;
}
export interface Recurring { key: string; label: string; matches: number; lostOfThose: number; seasonRpo: number | null; league: number | null; balls: number; recurring: boolean; matchIds: string[] }
export interface SeasonReview extends Envelope { team: string; season: number; record: { played: number; won: number; lost: number; noResult: number }; league: MatchRow[]; playoffs: MatchRow[]; recurring: Recurring[] }

export interface CaseStudy extends Envelope {
  team: string; match: MatchRow;
  whatHappened: { score: MatchRow["score"]; phases: MatchRow["phases"]; winProbability: MatchRow["winProbability"]; turningPoints: MatchRow["turningPoints"]; toss: MatchRow["toss"]; battedFirst: boolean | null };
  whatWorked: { players: Contribution[]; partnership: MatchRow["bestPartnership"]; bowlingPairs: { label: string; runs: number; legal: number; wkts: number; rpo: number | null }[] };
  whatWentWrong: { phases: string[]; players: Contribution[]; expensiveOvers: MatchRow["expensiveOvers"]; bowlersWithOversLeft: { name: string; overs: number; vsPar: number }[]; spin: { firstSpinOver: number | null; spinOvers: number } | null };
  othersVsSameOpponent: { season: number; rows: { dimension: string; ours: number | null; others: number | null; othersBalls: number; best: { team: string; rpo: number | null; wkts: number; balls: number } | null }[]; note: string };
  alternatives: { replay: MatchRow["replay"]; strategySim: { bat: string; bowl: string; season: number; venue: number } | null; note: string };
  for2027: { problem: string; metric: string; league: number; retainedOptions: { name: string; balls: number; value: number; better: boolean }[]; coveredInternally: boolean }[];
}

export interface CombinationRow { key: string; label: string; overs: number; balls: number; runs: number; runsPerOver: number; dotPct: number; boundaryPct: number; wickets: number; ballsPerWicket: number | null; bigOverPct: number; runsPreventedAboveExpected: number; enoughSample: boolean; matchIds: string[] }
export interface BowlerForecast { id: number; name: string; archetype: string | null; innings: number; oversPerInnings: number; overChance: number[]; phaseShare: { powerplay: number; middle: number; death: number }; spellsPerInnings: number; firstSpellStart: number; keptOnAfterExpensive: { rate: number; chances: number } | null; keptOnAfterWicket: { rate: number; chances: number } | null; enoughSample: boolean }
export interface MatrixRow {
  key: string; dimension: string; unit: string;
  ours: { value: number | null; detail: string; innings: number; matchIds: string[] } | null;
  league: { value: number | null; detail: string; innings: number };
  bestRival: { team: string; value: number | null; detail: string; innings: number } | null;
  status: string; recommendation: string;
}
export interface StandRow { team: string; stands: number; runs: number; balls: number; rpo: number | null; runsPerStand: number }
export interface ThreatBatter { id: number; name: string; runs: number; balls: number; strikeRate: number | null; outs: number; overall: { strikeRate: number | null; balls: number };
  weakness: { byType: { type: string; balls: number; strikeRate: number; outs: number; ballsPerOut: number | null }[]; weakestType: { type: string; strikeRate: number; balls: number } | null; weakestPhase: { phase: string; balls: number; strikeRate: number | null; outs: number } | null; bestContainers: { team: string; balls: number; strikeRate: number; outs: number }[]; dismissedMostBy: { name: string; type: string | null; dismissals: number }[]; plan: string } }
export interface ThreatBowler { id: number; name: string; type: string | null; wickets: number; balls: number; economy: number | null; overall: { economy: number | null; balls: number };
  weakness: { byPhase: { phase: string; balls: number; economy: number | null; wickets: number }[]; weakestPhase: { phase: string; balls: number; economy: number | null } | null; plan: string } }
export interface Threats { scope: string; window: string; league: { strikeRate: number; economy: number }; vsUs: { batters: ThreatBatter[]; bowlers: ThreatBowler[]; note: string }; overall: { batters: ThreatBatter[]; bowlers: ThreatBowler[]; note: string } }
export interface WarRoom extends Envelope {
  team: string; opponent: string;
  historical: {
    window: string; matrix: MatrixRow[];
    dangerPairs?: { stage: string; batters: { id: number; name: string }[]; runs: number; balls: number; stands: number; rpo: number | null; runsPerStand: number; vsUs: { stands: number; runs: number; rpo: number | null } | null }[];
    partnership: null | { batters: { id: number; name: string }[]; ours: StandRow | null; league: StandRow; bestRival: StandRow | null; bySide: StandRow[]; brokenBy: { id: number; name: string; archetype: string | null; breaks: number }[]; archetypePairs: CombinationRow[]; ourBowlerPairs: CombinationRow[] };
    overBoundaryRisk: { over: number; leagueBoundaryPct: number | null; leagueRpo: number | null; oursBoundaryPct: number | null; oursBalls: number }[];
    spinIntroduction: { early: { innings: number; rpo: number | null }; later: { innings: number; rpo: number | null } };
    openingStandBreakers: { archetype: string; dismissals: number; balls: number; ballsPerBreak: number | null }[];
    powerplayArchetypePairs: CombinationRow[];
    venues: { venue: string; rpo: number | null; balls: number }[];
    threats: Threats;
  };
  projected2027: { note: string; opponentBowlingForecast: BowlerForecast[]; opponentUnrated: string[]; ourRetainedAttack: { name: string; archetype: string | null; ppBalls: number; ppEcon: number | null; deathBalls: number; deathEcon: number | null }[]; bestObservedPairing: { label: string; rpo: number; balls: number } | null; canExecuteBestPairing: boolean | null };
}

export interface CaptaincyView { innings: number | null; meanFirstSpinOver: number | null; earlySpinPct: number | null; spinOverPct: number | null; spinAwayFromBatPct: number | null; predictabilityPct: number | null; deathAceSavedPct: number | null; keptOnAfterExpensivePct: number | null; expensiveOverChances: number | null }
export interface Captaincy extends Envelope {
  team: string; season: number; observed: { ours: CaptaincyView; league: CaptaincyView; sideEconomy: number };
  rotation: BowlerForecast[]; spinIntroduction: { inningsWithSpin: number; meanFirstSpinOver: number | null; powerplaySpinRate: number | null } | null;
  underusedBowlers: { id: number; name: string; innings: number; oversPerInnings: number; economy: number | null }[];
  venueAdaptation: { venue: string; innings: number; spinOverPct: number | null }[];
  replayMatches: { matchId: string; date: string; opponent: string; oursFielding: boolean; won: boolean | null }[];
  labels: { observed: string; inferred: string; simulated: string };
  toss: { ours: { played: number; tossesWon: number; choseField: number; choseBat: number; fieldPct: number | null; winPctAfterField: number | null; winPctAfterBat: number | null }; league: { fieldPct: number | null; tossWinnerWinPct: number | null } };
  impactPlayer: { available: false; reason: string } | {
    available: true;
    ours: ImpactSummary; league: Omit<ImpactSummary, "subs">;
    mostUsedIn: { name: string; times: number }[]; mostReplaced: { name: string; times: number }[];
    matches: { matchId: string; date: string; playerIn: string; playerOut: string; over: number; whileBatting: boolean }[];
  };
  promotions: { promotions: number; perMatch: number | null; leaguePerMatch: number | null; runsVsParPerPromotion: number | null; rows: { matchId: string; date: string; opponent: string; player: string; usualSlot: number; batted: number; enteredOver: number; runs: number; balls: number; runsVsPar: number }[] };
}
export interface ImpactSummary { subs: number; whileBattingPct: number | null; meanOver: number | null; beforeOver7Pct: number | null }

export interface PressureSplit { label: string; balls: number; rate: number | null; leagueRate: number | null; ballsPerOut: number | null }
export interface PressureView { window: string; qualified: boolean; pressureIndex: number | null; liftPer100: number; summary: string; pressure: PressureSplit; calm: PressureSplit; contexts: PressureSplit[] }
export interface PlayerTactical extends Envelope {
  player: { id: number; name: string; fullName: string | null; battingHand: "L" | "R" | null; bowlingStyle: string | null; archetype: string | null; overseas: boolean; country: string | null };
  roles: {
    registered: { name: string; team2027: string | null; iplt20Group: string | null; releaseRole: string | null; source: string } | null;
    actual: { batting: string | null; bowling: string | null; teams: string[]; window: string; source: string };
    optimal: { batting: { slot: string; basis: string } | null; bowling: { phase: string; basis: string } | null };
    projected: { team: string; xiPosition: number | null; role: string | null; status: string; source: string } | null;
  };
  batting: null | {
    innings: number; balls: number; strikeRate: number; dotPct: number | null; singlesPct: number | null; boundaryPct: number | null;
    slots: { slot: string; label: string; innings: number; runs: number; strikeRate: number | null; average: number | null; runsVsPar: number; perInningsVsPar: number }[];
    situations: { powerplayEntry: number; collapseEntry: number; deathEntry: number; meanEntryOver: number | null };
    acceleration: { first5: number | null; first10: number | null; first20: number | null; after10: number | null; balls: { first10: number; after10: number } };
    vsBowlingType: { type: string; balls: number; strikeRate: number; ballsPerDismissal: number | null; dotPct: number | null; boundaryPct: number | null; enoughSample: boolean }[];
    dismissals: { kind: string; n: number }[];
    partners: { id: number; name: string; hand: "L" | "R" | null; stands: number; runs: number; balls: number; rpo: number | null }[];
    handCombos: { combo: string; stands: number; balls: number; rpo: number | null }[];
  };
  bowling: null | {
    innings: number; balls: number; economy: number | null; wickets: number; dotPct: number | null; boundaryPct: number | null; expensiveOverPct: number | null; overAllocation: number[];
    phases: { phase: string; balls: number; economy: number | null; par: number | null; runsSavedVsPar: number; wickets: number }[];
    spells: { first: { economy: number | null; balls: number }; later: { economy: number | null; balls: number } };
    vsHand: { hand: string; balls: number; economy: number | null; wickets: number; enoughSample: boolean }[];
    setVsNew: { set: { balls: number; economy: number | null; wkts: number }; fresh: { balls: number; economy: number | null; wkts: number } };
  };
  pressure: { batting: PressureView | null; bowling: PressureView | null };
  globalDeployment: null | { slots: { band: string; innings: number; strikeRate: number | null; runsPerInnings: number; srIndex: number | null; runsIndex: number | null; verdict: string }[]; usage: { context: string; seasons: number[]; mostUsedSlot: string; meanEntryOver: number; slotMix: Record<string, number> }[]; bestSlot: string | null };
  assessment: { verdict: string; why: string };
  vsTeams?: { batting: { team: string; innings: number; runs: number; balls: number; strikeRate: number | null; average: number | null }[]; bowling: { team: string; innings: number; balls: number; wickets: number; economy: number | null }[] };
}

export interface GapFinding {
  dimension: string; key: string; class: string;
  problem: { matches: number; lostOfThose: number; seasonRpo: number | null; league: number | null; recurring: boolean; matchIds: string[] };
  questions: { q: string; answer: string }[];
  internalOptions: { name: string; overseas: boolean; career: { balls: number; value: number; atPar: boolean; metric: string } | null; seasonSharePct: number }[];
  contributors: { id: number; name: string; share: number; balls: number; vsPar: number; retained: boolean; departed: boolean; overseas: boolean }[];
  mandate: null | { capability: string; archetype: string; xiPosition: string; nationality: string; priority: string; opponents: string[]; scout: string };
}
export interface Gaps extends Envelope {
  team: string; season: number; findings: GapFinding[];
  curatedPlan: { id: string; role: string; nationality: string; priority: string; replacing: string; deployment: string; gapType: string; phase: string | null; evidence: string; agrees: boolean }[];
  evidenceOnlyGaps: string[]; departed: { id: number; name: string }[]; unratedRetained: string[];
}

export interface BrainDim { value: number | null; score: number | null; label: string; unit: string; direction: string }
export interface BrainMap extends Envelope {
  team: string; name: string;
  seasons: { season: number; matches: number; dims: Record<string, BrainDim>; continuityPct: number | null }[];
  identity: { key: string; label: string; allTimePercentile: number | null; recentPercentile: number | null; allTimeValue: number | null; recentValue: number | null }[];
  traits: { key: string; reading: string }[];
  shifts: { key: string; label: string; early: number | null; recent: number | null; question: string }[];
  implications2027: { note: string; rows: { trait: string; recent: BrainDim; retained: string[]; check: string }[]; unrated: string[] };
  dataNeeded: string[];
  building: FranchiseBuilding | null;
}

const opts = {
  staleTime: 10 * 60_000,
  retry: (failureCount: number, error: Error) => !["TimeoutError", "AbortError"].includes(error.name) && failureCount < 2,
  retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 5000),
} as const;
export const useTacticalSeasons = (team: string) => useQuery({ queryKey: ["tac-seasons", team], queryFn: () => apiGet<{ seasons: number[] }>(`/api/tactical/seasons${qs({ team })}`), ...opts });
export const useSeasonReview = (team: string, season?: number) => useQuery({ queryKey: ["tac-review", team, season], queryFn: () => apiGet<SeasonReview>(`/api/tactical/season-review${qs({ team, season })}`), ...opts });
export const useCaseStudy = (team: string, matchId: string | null) => useQuery({ queryKey: ["tac-case", team, matchId], queryFn: () => apiGet<CaseStudy>(`/api/tactical/match/${matchId}${qs({ team })}`), enabled: !!matchId, ...opts });
export const useWarRoom = (team: string, opponent: string | null, seasonFrom?: number, seasonTo?: number) => useQuery({ queryKey: ["tac-war", team, opponent, seasonFrom, seasonTo], queryFn: () => apiGet<WarRoom>(`/api/tactical/war-room${qs({ team, opponent, seasonFrom, seasonTo })}`), enabled: !!opponent, ...opts });
export const useCaptaincy = (team: string, season?: number) => useQuery({ queryKey: ["tac-cap", team, season], queryFn: () => apiGet<Captaincy>(`/api/tactical/captaincy${qs({ team, season })}`), ...opts });
export const usePlayerTactical = (key: string | number | null, since?: number, until?: number) => useQuery({ queryKey: ["tac-player", key, since, until], queryFn: () => apiGet<PlayerTactical>(`/api/tactical/player/${encodeURIComponent(String(key))}${qs({ since, until })}`), enabled: key !== null && key !== "", ...opts, retry: false });
export const useGaps = (team: string, season?: number) => useQuery({ queryKey: ["tac-gaps", team, season], queryFn: () => apiGet<Gaps>(`/api/tactical/gaps${qs({ team, season })}`), ...opts });
export const useBrainMap = (team: string) => useQuery({ queryKey: ["tac-brain", team], queryFn: () => apiGet<BrainMap>(`/api/tactical/brain-map${qs({ team })}`), ...opts });

/** Turn rows into a CSV download (values quoted; nested values JSON-encoded). */

/** Link into an AI Analyst tool that carries a way back to where the user came from. */
export const withReturn = (href: string) => `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(window.location.pathname + window.location.search)}`;

interface Pair { ours: number | null; league: number | null }
export interface FranchiseBuilding {
  window: string; skippedSeasons?: number[]; readings: string[];
  summary: { overseasSpendPct: Pair; averageAge: Pair; top3SpendPct: Pair; retainedAtMegaAuction: Pair; under25Pct: Pair; favouriteRole: string | null };
  seasons: { season: number; squad: number; overseasPct: number | null; retained: number | null; bought: number; auctionSpendCr: number; overseasSpendPct: number | null; top3SpendPct: number | null; averageAge: number | null; under25Pct: number | null; over32Pct: number | null; topBuys: { name: string; priceCr: number; overseas: boolean; role: string | null }[]; league: { overseasPct: number | null; overseasSpendPct: number | null; averageAge: number | null; retained: number | null; top3SpendPct: number | null } }[];
  megaAuctions: { season: number; retained: string[]; bought: number; spendCr: number | null; topBuys: { name: string; priceCr: number; overseas: boolean; role: string | null }[] }[];
}
export interface BattingCandidate { id: number; name: string; innings: number; balls: number; strikeRate: number; average: number | null; runsAbovePar100: number; xiPosition: number | null }
export interface BattingOrder {
  team: string; window: string; minBalls: number;
  situations: { key: string; label: string; when: string; best: BattingCandidate | null; alternatives: BattingCandidate[] }[];
  promotions: { player: string; xiPosition: number; promoteTo: number; situation: string; when: string; runsAbovePar100: number; balls: number }[];
  unrated: string[];
}
export const useBattingOrder = (team: string) => useQuery({ queryKey: ["tac-order", team], queryFn: () => apiGet<BattingOrder>(`/api/tactical/batting-order${qs({ team })}`), ...opts });
