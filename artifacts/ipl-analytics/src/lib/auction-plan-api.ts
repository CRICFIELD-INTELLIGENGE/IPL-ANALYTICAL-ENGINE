import { useMutation, useQuery } from "@tanstack/react-query";
import { useScenarioEvents } from "@/lib/scenario-events";

// Client for /api/auction-plan (api-server/src/services/auction-plan). Prices are in lakh.
export const STRATEGIES = [
  ["balanced", "Balanced"],
  ["aggressive", "Aggressive marquee"],
  ["hybrid", "Hybrid (one marquee)"],
  ["premium-first", "Premium first"],
  ["value-first", "Value first"],
  ["specialist", "Specialist roles"],
  ["youth", "Youth"],
  ["overseas", "Overseas-led"],
  ["indian-core", "Indian core"],
] as const;
export type Strategy = (typeof STRATEGIES)[number][0];

/** Price if sold (one canonical estimate for every page). basis: model / editorial = value prior, simulation = Nexus, reserve = no estimate. */
export interface NominationCandidateRow {
  srNo: number; name: string; set: string; reserveLakh: number; expectedLakh: number; fit: number;
  poolStatus: "fresh_accelerated" | "unsold_recall" | "deferred" | "unavailable"; baseFeasible: boolean; rivalDemand: number; requested: boolean; note: string;
  tier: "exact" | "secondary" | "alternative"; board: string | null; approvedRank: number | null; availableRank: number;
  lot: number; setNo: number; expectedLowLakh: number; expectedHighLakh: number; bidCapLakh: number;
  nominationEligible: boolean; rivalNominationLikelihood: "low" | "medium" | "high"; reason: string; requestNote: string;
}
export interface Market { p10: number; p50: number; p90: number; source: "forecast" | "reserve"; basis?: "model" | "editorial" | "simulation" | "reserve"; upsideLakh?: number }
export interface Candidate {
  /** direct | conditional | development | structural | thin: kept apart, never one mixed ranking. */
  group?: "direct" | "conditional" | "development" | "structural" | "thin"; groupLabel?: string; pathway?: string;
  srNo: number; name: string; set: string; country: string; overseas: boolean; age: number | null; reserveLakh: number;
  score: number; evidence: "record" | "profile" | "owner"; reasons: string[]; market: Market; maxBidLakh: number | null;
  /** Rank on the approved V10 board for this mandate only. */ v10?: { board: string; rank: number; userAdded: boolean } | null;
  /** What he is worth to this franchise: price if sold lifted by fit and mandate priority. */ acquisitionValueLakh?: number;
  rivals: { team: string; priority: string }[]; orderClass: string;
}
export interface Budget { minimum: number; recommended: number; comfortable: [number, number]; maximum: number; contingency: number }
export interface Tactics {
  play: "go-early" | "be-patient" | "spread" | "hard-to-fill" | "steady"; headline: string; detail: string;
  fill: { filled: number; by: { id: number; name: string; set: string; share: number; priceP50: number }[] } | null;
}
export interface MandatePlan {
  /** false = this plan leaves the role to the auction (no affordable target alongside the others) */
  planned?: boolean;
  tactics?: Tactics;
  /** Why Plan A ahead of B and C: record figures, fit, median price, set order, rivals and purse. */
  why?: string[];
  req: { mandateId: string; priority: string; role: string; deployment: string; gapType: string; overseas: boolean; discipline?: string; bowl?: string | null; spin?: string | null; leftArm?: boolean; phase?: string | null; bat?: string | null; wkCapable?: boolean };
  status: "open" | "filled"; filledBy: { name: string; priceLakh: number } | null; credible: number; plans: Candidate[]; others?: Candidate[]; budget: Budget | null;
}
export type PlanKey = "A" | "B" | "C" | "D";
/** Plan A–D: parallel recruitment strategies (how a franchise fills its P0–P3 needs), each with its own budget split. */
export const PLANS: { key: PlanKey; name: string; split: string; text: string }[] = [
  { key: "A", name: "Preferred Strategy", split: "90 : 10", text: "Secure first-choice targets and achieve the franchise's ideal squad composition." },
  { key: "B", name: "Strategic Alternative", split: "80 : 20", text: "Pursue equally competitive player combinations through different targets, budget allocations or overseas combinations." },
  { key: "C", name: "Adaptive Strategy", split: "70 : 30", text: "Restructure recruitment priorities when preferred targets become unavailable or unaffordable, while preserving essential squad balance." },
  { key: "D", name: "Contingency Strategy", split: "60 : 40", text: "Fulfil critical requirements through remaining viable players, limited resources and alternative tactical combinations." },
];
export const POLICIES = [["", "Recommended"], ["90:10", "90% priorities · 10% free"], ["80:20", "80% priorities · 20% free"], ["70:30", "70% priorities · 30% free"]] as const;
export type PolicyKey = "90:10" | "80:20" | "70:30" | "custom";
export interface PolicyEval { key: PolicyKey; share: number; priorityLakh: number; flexibilityLakh: number; feasible: boolean; coversWanted: boolean; shortfallLakh: number; note: string }
export interface BudgetPolicy { protectedLakh: number; protectedSlots: number; spendableLakh: number; essentialLakh: number; wantedLakh: number; policies: PolicyEval[]; recommended: PolicyEval; reason: string; selected: PolicyEval }
export interface SetBudget { setNo: number; code: string; primary: { mandateId: string; role: string; priority: string; target: string; budgetLakh: number }[]; conditional: { mandateId: string; role: string; target: string; plan: "B" | "C"; budgetLakh: number }[]; committedLakh: number; priorityLeftLakh: number }
export interface TeamPlan {
  team: string; strategy: Strategy; plan?: PlanKey; phase: string; budgetPolicy?: BudgetPolicy; setBudgets?: SetBudget[];
  flexible?: { srNo: number; name: string; recommended: string; skipViable: boolean; reason: string; options: { mandateId: string; role: string; score: number; partners: { mandateId: string; srNo: number | null; name: string | null; score: number | null }[]; scarcestLeft: number }[] }[];
  marquee?: { fundLakh: number; spentLakh: number; departments: string[]; open: string[]; note: string } | null;
  purse: { totalLakh: number; reservedForSquadFillLakh: number; spendableLakh: number; freeAfterMinimumsLakh: number; capShare: number; primaryCapLakh: number; allocatedLakh: number; alternativesReserveLakh: number; spentLakh: number };
  slots: { squad: number; overseas: number; openMandates: number };
  bought: { srNo: number; name: string; priceLakh: number }[];
  mandates: MandatePlan[];
  warRoomBudget?: WarRoomState["budget"];
  franchiseStrategy?: {
    strategyDepth: "reference_deck" | "franchise_configured";
    strategyCaveat: string | null;
    philosophy: string;
    signatureTactic: string;
    roadmap: WarRoomState["strategy"]["roadmap"];
    nominationsCount: number;
  };
}
export type Advice = "Must Pursue" | "Priority Buy" | "Buy at Value" | "Conditional Buy" | "Wait for Alternatives" | "Preserve Purse" | "Pass";
export interface RoadSet {
  setNo: number; code: string; importance: "None" | "High" | "Medium" | "Low";
  items: { mandateId: string; role: string; priority: string; advice: Advice; waitingRisk: string; recommendedLakh: number;
    laterAlternatives: { name: string; set: string }[];
    targets: { srNo: number; name: string; score: number; market: { p10: number; p50: number; p90: number }; maxBidLakh: number | null; rivals: string[] }[] }[];
}
export interface Accelerated { srNo: number; name: string; set: string; status: string; mandateId: string; role: string; priority: string; kind: string; score: number; reasons: string[]; bidLimitLakh: number; rivals: string[]; ifMissed: string }
/** Which outputs passed the 2026 replay backtest. Failed ones are not shown. */
export interface Gates { saleChance: boolean; pricePoint: boolean; priceRange: boolean; likelyBuyer: boolean; teamSpendRange: boolean }
export type AltClass = "Tactical Upgrade" | "Opportunistic Buy" | "Contingency" | "Structural Alternative" | "Future Investment" | "Squad Depth" | "Redundant" | "Avoid";
export interface AltPick {
  kind: string; srNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; age: number | null; capped: string;
  score: number; evidence: "record" | "profile" | "owner"; form: number | null; market: { p10: number; p50: number; p90: number; source: string }; maxBidLakh: number | null;
  why: string[]; xi: string; complements: string; impactPlayer: boolean; slot: string; budgetEffect: string; sacrifice: string;
}
export interface AltRole { id: string; category: string; label: string; adds: string; overseas: boolean; classification: AltClass; reason: string; candidates: number; picks: AltPick[] }
export interface AltSide { players: { name: string; role: string; score: number; priceLakh: number }[]; costLakh: number; slots: number; overseas: number; purseAfterLakh: number; xiPlaces: number | null }
export interface Alternatives { team: string; strategy: Strategy; reserveLakh: number; roles: AltRole[]; assessments: { mandateId: string; role: string; priority: string; original: AltSide; alternative: AltSide; verdict: string }[] }
export interface TeamBody { plan: TeamPlan; roadmap: RoadSet[]; accelerated: Accelerated[]; insights: string[]; gates: Gates; alternatives: Alternatives }
export interface Range { low: number; high: number }
export interface OrderResult {
  simulated: true; runs: number;
  team: { team: string; spendOfficial: { p10: number; p50: number; p90: number }; spendScenario: { p10: number; p50: number; p90: number } };
  targets: { srNo: number; name: string; set: string; role: string; plan: string; official: Range | null; scenario: Range | null; shift: "up" | "down" | null; moved: "early" | "late" | null }[];
  movers: { srNo: number; name: string; set: string; official: Range; scenario: Range; direction: "up" | "down" | null }[];
}
export interface Ripple {
  demand: { srNo: number; name: string; set: string; before: number; after: number; gone: boolean }[];
  teams: { team: string; purseBefore: number; purseAfter: number; newlyFilled: { role: string; by: string }[]; switchedPlanA: { mandateId: string; from: string | null; to: string | null }[] }[];
}
export type ScenarioEvent =
  | { type: "sold"; srNo: number; team: string; priceLakh: number }
  | { type: "unsold" | "withdrawn" | "deferred"; srNo: number }
  | { type: "nominated"; srNos: number[] }
  | { type: "phase"; phase: "regular" | "accelerated" | "complete" };

export interface WarRoomDepartment {
  id: string; label: string; originalLakh: number; currentAllocationLakh: number; spentLakh: number; remainingLakh: number;
  filledBy: { srNo: number; name: string; priceLakh: number }[]; essential: boolean; minFloorLakh: number;
}
export interface WarRoomState {
  simulated: boolean;
  team: string;
  phase: "regular" | "accelerated" | "complete";
  strategy: {
    team: string; name: string; strategyDepth?: "reference_deck" | "franchise_configured"; strategyCaveat?: string | null; philosophy: string; signatureTactic: string;
    preferredXI: { pos: number; player: string; role: string; vacant?: boolean }[];
    impactOptions: { player: string; purpose: string }[];
    roadmap: { setNo: number; setCode: string; stance: string; headline: string; targets: string[]; notes: string }[];
  };
  budget: {
    activeRouteLabel: string; actualRemainingPurseLakh: number; moneySpentLakh: number; unallocatedReserveLakh: number;
    remainingVacancies: number; remainingIndianVacancies: number; remainingOverseasVacancies: number;
    minimumRequiredForUnfulfilledLakh: number; sharedTransferableLakh: number; partnerBudgetLakh: number;
    departments: WarRoomDepartment[];
  otherSignings?: { srNo: number; name: string; priceLakh: number }[]; roadmapTrigger: string; warnings: string[];
  };
  pacePairs: {
    activeRoute: "route_a" | "route_b" | "both_open";
    recommendedRoute: "route_a" | "route_b";
    acquiredPacers: { srNo: number; name: string; overseas: boolean; priceLakh: number; role: string }[];
    partnerBudgetLakh: number;
    routeA: { id: string; label: string; score: number; marketDepth: number; summary: string; indianPool: { srNo: number; name: string }[]; overseasPool: { srNo: number; name: string }[]; affordablePartners: { srNo: number; name: string; reserveLakh: number; expectedLakh: number }[] };
    routeB: { id: string; label: string; score: number; marketDepth: number; summary: string; indianPool: { srNo: number; name: string }[]; overseasPool: { srNo: number; name: string }[]; affordablePartners: { srNo: number; name: string; reserveLakh: number; expectedLakh: number }[] };
    feasiblePairs: { route: string; indian: { name: string }; overseas: { name: string }; combinedExpectedLakh: number; fitsBudget: boolean; expectedAffordable?: boolean; competitiveAffordable?: boolean; pairScore: number; explanation: string }[];
  } | null;
  rankings: {
    srNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; reserveLakh: number;
    departmentId: string; departmentLabel: string;
    tacticalRank: number; valueRank: number; executionRank: number; complementaryRank: number; nominationRank: number;
    expectedRangeLakh: [number, number]; expectedMedianLakh: number; franchiseValuationLakh: number;
    maxFeasibleBidLakh: number; basePriceFeasible: boolean; biddingHeadroomLakh: number;
    starterOrBackup: string; recruitmentWindow: string;
    competingFranchises: { team: string; demandType: string; remainingPurseLakh: number }[];
    alternativesRemaining: number; prioritisationReason: string;
    decisionExplanation: Record<string, string>;
  }[];
  nominations: {
    id: string; department: string; assignedRequests: number; priority: string; condition: string;
    candidates: NominationCandidateRow[];
    /** The three views: A best available (approved order), B own requests, C rival-led and recalls. Each is a list of srNo into `candidates`. */
    views: { bestAvailable: number[]; ownRequests: number[]; rivalLedAndRecalls: number[] };
    /** True until the accelerated round starts: holds only while the department is still unresolved then. */
    conditional: boolean;
  }[];
  nominationRequestsRemaining: number;
  assuranceReport: {
    team: string;
    regularCutoffLot: number;
    nominationAllowance: number;
    regularEnvelopeLakh: number;
    acceleratedReserveLakh: number;
    generalReserveLakh: number;
    availabilityContext: { withCarse: boolean; cumminsAvailable: boolean; ellisAvailable: boolean; malingaAvailable: boolean; note: string };
    mandates: { id: string; role: string; priority: string; nationality: string; deployment: string; status: "Open" | "Filled"; filledBy: { srNo: number; name: string; priceLakh: number }[] }[];
    departments: {
      departmentId: string; departmentLabel: string; priority: string; nationality: string; status: "Open" | "Filled" | "Recovery";
      filledBy: { srNo: number; name: string; priceLakh: number }[];
      originalBracketLakh: number; currentAllocationLakh: number; minRealisticRecoveryLakh: number; transferableSurplusLakh: number; remainingLakh: number;
      regularSupplyCount: number; acceleratedSupplyCount: number; credibleTotal: number; attainability: "High" | "Moderate" | "Scarce"; dropOffNote: string;
      topFive: {
        srNo: number; name: string; setCode: string; setNo: number; country: string; overseas: boolean;
        tacticalFit: number; competition: { team: string; demandType: string; remainingPurseLakh: number }[];
        window: "Regular" | "Accelerated"; availabilityTag: string; replacementQuality: string;
        marketValuationRangeLakh: [number, number]; expectedAcquisitionLakh: number; departmentAllocationLakh: number; conditionalMaxBidLakh: number;
        basePriceLakh: number; baseFeasible: boolean; scoutingSummary: string;
        tier: "exact" | "secondary" | "alternative" | null; board: string | null; approvedRank: number | null; availableRank: number;
      }[];
      /** Complete eligible pool in approved-board order (topFive is its display cut). */
      pool: {
        srNo: number; name: string; setCode: string; setNo: number; country: string; overseas: boolean;
        tacticalFit: number; window: "Regular" | "Accelerated"; availabilityTag: string; expectedAcquisitionLakh: number; conditionalMaxBidLakh: number;
        baseFeasible: boolean; tier: "exact" | "secondary" | "alternative" | null; board: string | null; approvedRank: number | null; availableRank: number;
        competition: { team: string; demandType: string; remainingPurseLakh: number }[];
      }[];
    }[];
    conditionalRoadmap: {
      setNo: number; setCode: string; stance: string; headline: string; status: string;
      relevantTargets: { srNo: number; name: string; status: string; expectedLakh: number }[]; conditionalAction: string;
    }[];
    feasiblePortfolios: {
      id: string; name: string; strategyNote: string; totalExpectedSpendLakh: number; remainingPurseAfterLakh: number;
      overseasUsed: number; indianUsed: number; feasible: boolean;
      picks: { departmentId: string; departmentLabel: string; srNo: number; name: string; setCode: string; overseas: boolean; expectedLakh: number; maxBidLakh: number }[];
      playingXII: { pos: number; player: string; role: string; overseas: boolean; source: string }[];
    }[];
  };
  activeWithdrawal?: Omit<WithdrawalResult, "simulated"> | null;
  stateMeta?: {
    stateVersion: string;
    baselineVersion: string;
    tacticalMasterVersion: string;
    latestEventSeq: number;
    activePoolCount: number;
    totals: { purseLakh: number; slots: number; overseasSlots: number; regularEnvelopeLakh: number; acceleratedReserveLakh: number };
  };
}

export interface BaselineContingenciesClient {
  marshAvailable?: boolean;
  marshRefundApproved?: boolean;
  marshSlotReleased?: boolean;
  millerAvailable?: boolean;
  millerRefundApproved?: boolean;
  millerSlotReleased?: boolean;
  fraserMcGurkAvailable?: boolean;
  kusalMendisIncluded?: boolean;
}

export interface WarRoomOptionsClient {
  overrideBoultCap?: boolean;
  regularCutoff?: number;
  nominationAllowance?: number;
  withCarse?: boolean;
  cumminsAvailable?: boolean;
  ellisAvailable?: boolean;
  malingaAvailable?: boolean;
  playerSrNo?: number;
  contingencies?: BaselineContingenciesClient;
}

export interface WithdrawalResult {
  simulated: boolean;
  team: string; srNo: number; playerName: string; currentBidLakh: number;
  intrinsicTacticalValueLakh: number; portfolioAdjustedValueLakh: number; strategicContinuationValueLakh: number;
  maxFeasibleBidLakh: number; recommendedWithdrawalThresholdLakh: number;
  recommendedAction: string; withdrawalAdvantageScore: number; expectedSavingsLakh: number;
  fulfillLaterConfidence: string; missAllAlternativesRisk: string;
  activeCompetitors: { team: string; remainingPurseLakh: number; intention: string; estimatedCeilingLakh: number; demandReductionIfWins: string; demandMigrationIfWins: string }[];
  expectedRivalConsequences: string;
  remainingAlternatives: { srNo: number; name: string; set: string; expectedLakh: number; reserveLakh: number }[];
  revisedRecruitmentRoute: string;
  marketPressure: { category: string; remainingSupply: number; credibleStarterAlternatives: number; marketTrend: string; summary: string };
  lookAheadBranches: { id: string; label: string; expectedSquadQualityScore: number; remainingPurseAfterLakh: number; keyOutcome: string }[];
  explanation: string;
}

const api = `${`${import.meta.env.BASE_URL}api`.replace(/\/+$/, "")}/auction-plan`;
const json = async <T,>(r: Response): Promise<T> => { if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `auction plan ${r.status}`); return r.json(); };

export function useTeamAuctionPlan(team: string, strategy: Strategy, policy = "", plan: PlanKey | "" = "") {
  const events = useScenarioEvents();
  return useQuery<TeamBody>({
    queryKey: ["auction-plan", team, strategy, policy, plan, events],
    queryFn: () => events.length
      ? fetch(`${api}/team/${team}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events, strategy, policy: policy || undefined, plan: plan || undefined }) }).then((r) => json<TeamBody>(r))
      : fetch(`${api}/team/${team}?strategy=${strategy}${policy ? `&policy=${policy}` : ""}${plan ? `&plan=${plan}` : ""}`).then((r) => json<TeamBody>(r)),
    staleTime: 60_000, retry: 1,
  });
}

export function useAuctionScenario() {
  return useMutation({
    mutationFn: (body: { team: string; strategy: Strategy; events: ScenarioEvent[] }) =>
      fetch(`${api}/scenario`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then((r) => json<TeamBody & { simulated: true; ripple: Ripple; opportunities?: { srNo: number; teams: string[] }[] }>(r)),
  });
}

export function useOrderScenario() {
  return useMutation({
    mutationFn: (body: { team: string; setOrder?: string[]; early?: number[]; late?: number[] }) =>
      fetch(`${api}/order`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => json<OrderResult>(r)),
  });
}

export function useWarRoomState(team: string, options: WarRoomOptionsClient = {}) {
  const events = useScenarioEvents();
  return useQuery<WarRoomState>({
    queryKey: ["auction-war-room", team, events, options],
    queryFn: () => {
      const hasOpts = Object.values(options).some((v) => v !== undefined);
      if (events.length || hasOpts) {
        return fetch(`${api}/war-room/scenario`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ team, events, options }),
        }).then((r) => json<WarRoomState>(r));
      }
      return fetch(`${api}/war-room/${team}`).then((r) => json<WarRoomState>(r));
    },
    staleTime: 60_000,
    retry: 1,
  });
}

export function useWarRoomScenario() {
  return useMutation({
    mutationFn: (body: { team: string; events: ScenarioEvent[]; options?: { overrideBoultCap?: boolean } }) =>
      fetch(`${api}/war-room/scenario`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => json<WarRoomState>(r)),
  });
}

export function useWithdrawalEval() {
  return useMutation({
    mutationFn: (body: { team: string; srNo: number; currentBidLakh: number; events?: ScenarioEvent[]; options?: { overrideBoultCap?: boolean } }) =>
      fetch(`${api}/war-room/withdrawal`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => json<WithdrawalResult>(r)),
  });
}

export const cr = (lakh: number) => (lakh >= 100 ? `₹${(lakh / 100).toFixed(lakh % 100 ? 2 : 0)} Cr` : `₹${lakh} L`);
export const crRange = (r: Range | null) => (r ? `${cr(r.low)}–${cr(r.high)}` : "—");
