// Dynamic Franchise Auction Intelligence Engine (Sections 4, 6, 7, 8, 9, 12)
// Computes live conditional budget allocations, portfolio feasibility max bids,
// 5-axis player-franchise-department rankings, accelerated-round nomination cards,
// and structured player decision explanations from the active auction State.

import { fitsSlot, slotSize } from "./slot-fit";
import { NOT_RECOMMENDED } from "./not-recommended";
import { isRegularWindowLot } from "./auction-procedure";
import type { RegistryPlayer } from "../auction-2027/registry";
import { getFranchiseStrategy, type FranchiseStrategyProfile } from "./franchise-strategy";
import { evaluatePacePairs, type PacePairAnalysis } from "./pace-pair-engine";
import { available, ctx, floorToLadder, marketOf, TEAMS, type State, type Team } from "./plan";
import { buildAssuranceStrategyReport, type AssuranceStrategyReport } from "./assurance-strategy";
import { buildStateVersionMeta, type SharedStateVersionMeta } from "./collective-intel";
import { poolMatchesPlayer } from "./assurance-strategy";
import { departmentEligibility, departmentPool } from "./mandate-pool";
import { allocateNominations, nominationPool, type NominationCandidate } from "./nominations";

export interface DepartmentBudgetState {
  id: string;
  label: string;
  originalLakh: number;
  currentAllocationLakh: number;
  spentLakh: number;
  remainingLakh: number;
  filledBy: { srNo: number; name: string; priceLakh: number }[];
  essential: boolean;
  minFloorLakh: number;
}

export interface DynamicBudgetSnapshot {
  team: Team;
  activeRouteLabel: string;
  actualRemainingPurseLakh: number;
  moneySpentLakh: number;
  otherSignings?: { srNo: number; name: string; priceLakh: number }[];
  unallocatedReserveLakh: number;
  remainingVacancies: number;
  remainingIndianVacancies: number;
  remainingOverseasVacancies: number;
  minimumRequiredForUnfulfilledLakh: number;
  sharedTransferableLakh: number;
  partnerBudgetLakh: number;
  departments: DepartmentBudgetState[];
  roadmapTrigger: string;
  warnings: string[];
}

export interface RankedPlayerDecision {
  srNo: number;
  name: string;
  set: string;
  setNo: number;
  country: string;
  overseas: boolean;
  reserveLakh: number;
  departmentId: string;
  departmentLabel: string;
  // 5 separate rankings (1 = best in department)
  tacticalRank: number;
  valueRank: number;
  executionRank: number;
  complementaryRank: number;
  nominationRank: number;
  // Financial & feasibility
  expectedRangeLakh: [number, number];
  expectedMedianLakh: number;
  franchiseValuationLakh: number;
  maxFeasibleBidLakh: number;
  basePriceFeasible: boolean;
  biddingHeadroomLakh: number;
  // Classification & context
  starterOrBackup: "Starter" | "Alternative Starter" | "Backup" | "Developmental";
  recruitmentWindow: "Regular (Sets 1–12)" | "Accelerated";
  competingFranchises: { team: Team; demandType: string; remainingPurseLakh: number }[];
  alternativesRemaining: number;
  prioritisationReason: string;
  // Section 12 structured decision explanation
  decisionExplanation: {
    requirementFulfilled: string;
    roleTier: string;
    franchiseFit: string;
    complements: string;
    basePrice: string;
    expectedRange: string;
    maxFeasibleBid: string;
    buyNowVsWait: string;
    remainingAlternatives: string;
    strategyImpact: string;
    nominationWorthwhile: string;
  };
}

export interface AcceleratedNominationStatus {
  id: string;
  department: string;
  assignedRequests: number;
  priority: "High" | "Medium" | "Standby" | "Fulfilled";
  condition: string;
  /** The complete eligible pool in approved-board order; `requested` marks those chosen for this franchise's own limited requests. */
  candidates: (NominationCandidate & { requested: boolean; requestNote: string })[];
  /**
   * Three views that must not be confused:
   *  A bestAvailable: every suitable accelerated candidate in the approved order (not reordered by the optimiser).
   *  B ownRequests: the few players this franchise should actively nominate (optimised across departments, price and rivals).
   *  C rivalLedAndRecalls: players likely to be called through rivals' requests, plus eligible earlier-unsold / deferred players.
   * A top-ranked player can sit in A without being in B; `requestNote` says why.
   */
  views: { bestAvailable: number[]; ownRequests: number[]; rivalLedAndRecalls: number[] };
  /** True until the accelerated round starts: every recommendation holds only while the department is still unresolved then. */
  conditional: boolean;
}

export interface FranchiseWarRoomState {
  team: Team;
  phase: State["phase"];
  stateMeta: SharedStateVersionMeta;
  strategy: FranchiseStrategyProfile;
  budget: DynamicBudgetSnapshot;
  pacePairs: PacePairAnalysis | null;
  rankings: RankedPlayerDecision[];
  nominations: AcceleratedNominationStatus[];
  nominationRequestsRemaining: number;
  assuranceReport: AssuranceStrategyReport;
}

export interface WarRoomOptions {
  overrideBoultCap?: boolean;
  set4Missed?: boolean;
  set6Missed?: boolean;
  spinTargetsMissed?: boolean;
  regularCutoff?: number;
  nominationAllowance?: number;
  withCarse?: boolean;
  cumminsAvailable?: boolean;
  ellisAvailable?: boolean;
  malingaAvailable?: boolean;
  playerSrNo?: number;
}

const SPIN_AR_NAMES = new Set(["Khilan Patel", "Prashant Veer", "Aman Bhadoriya", "Emanjot Singh Chahal", "Aryaman Singh", "Shubhang Hegde", "Atharva Ankolekar", "Tanush Kotian", "Harsh Tyagi"]);
const SEAM_AR_NAMES = new Set(["Manvanth Kumar", "Sukhdeep Singh Bajwa", "Samant Jakhar", "Mohit Ulva", "Atit Sheth", "Aman Khan", "R S Ambrish"]);
const LHB_COVER_NAMES = new Set(["Nitish Rana", "Mahipal Lomror", "Salman Nizar", "Yash Kadam"]);

function classifyPurchaseDepartment(p: RegistryPlayer, strategy: FranchiseStrategyProfile): string {
  const name = p.displayName;
  const tac = p.tactical;
  if (strategy.team === "CSK") {
    if (!tac?.excludeFromBowlingPools && !p.overseas && (SPIN_AR_NAMES.has(name) || (/spin|orthodox|unorthodox/i.test(tac?.functionalBowlingStyles.join(" ") ?? p.bowlingStyle ?? "") && (tac?.primarySkill === "All-rounder" || p.specialism === "ALL-ROUNDER")))) {
      return "ind_spin_ar";
    }
    if (!tac?.excludeFromBowlingPools && !p.overseas && (SEAM_AR_NAMES.has(name) || (/fast|medium/i.test(tac?.functionalBowlingStyles.join(" ") ?? p.bowlingStyle ?? "") && (tac?.primarySkill === "All-rounder" || p.specialism === "ALL-ROUNDER")))) {
      return "ind_flex_ar";
    }
    if (!tac?.excludeFromBowlingPools && (p.specialism === "BOWLER" || tac?.arOrientation === "bowling-first") && /fast|medium/i.test(tac?.functionalBowlingStyles.join(" ") ?? p.bowlingStyle ?? "")) {
      return "pace_pair";
    }
    if (!p.overseas && p.battingHand === "LHB" && (LHB_COVER_NAMES.has(name) || p.specialism === "BATTER" || name === "Nehal Wadhera")) {
      return "lhb_backup";
    }
    const spins = /spin|orthodox|unorthodox|leg|off/i.test(tac?.functionalBowlingStyles.join(" ") ?? p.bowlingStyle ?? "") && p.specialism !== "BATTER" && p.specialism !== "ALL-ROUNDER";
    if (p.overseas) return !spins && strategy.budgetPools.some((x) => x.id === "os_middle_power") ? "os_middle_power" : "flex_os";
    return "lhb_backup";
  }
  // Other franchises: a purchase fills the first budget department (in the strategy's own order) whose approved board carries him —
  // exact board before the other all-rounder orientation before an off-board credible fit. Matching by mandate id would credit
  // a department that merely shares an id string with an unrelated mandate.
  let best: { id: string; rank: number; fit: number } | null = null;
  const TIER_RANK = { exact: 0, secondary: 1, alternative: 2 } as const;
  for (const pool of strategy.budgetPools) {
    const hit = departmentEligibility(strategy.team, pool.id, pool.label, "P1", p.listSrNo);
    if (!hit) continue;
    const rank = TIER_RANK[hit.tier];
    if (!best || rank < best.rank || (rank === best.rank && hit.fit > best.fit + 15)) best = { id: pool.id, rank, fit: hit.fit };
    if (rank === 0) break;
  }
  return best?.id ?? strategy.budgetPools[0]?.id ?? "general";
}

export function computeDynamicBudget(
  team: Team,
  st: State,
  opts: WarRoomOptions = {},
): DynamicBudgetSnapshot {
  const strategy = getFranchiseStrategy(team, st.baseline?.contingencies);
  const c = ctx();
  const ts = st.teams[team];
  const spentLakh = ts.bought.reduce((a, b) => a + b.priceLakh, 0);
  const actualPurseLakh = ts.purse;
  const remainingVacancies = ts.slots;
  const remainingOverseas = ts.overseasSlots;
  const remainingIndian = Math.max(0, remainingVacancies - remainingOverseas);
  const warnings: string[] = [];

  if (remainingVacancies <= 0) {
    warnings.push("All squad vacancies are filled; further acquisitions are blocked.");
  }
  if (remainingOverseas <= 0) {
    warnings.push("Overseas vacancies are exhausted; all overseas targets are eliminated.");
  }

  // Classify actual confirmed/scenario buys: each row takes only players of its own category, up to its size.
  const byDept = new Map<string, { srNo: number; name: string; priceLakh: number }[]>();
  const unplaced = new Map(ts.bought.map((b) => [b.srNo, b]));
  // CSK's two all-rounder roles share one money line but are separate rows.
  const rows = strategy.team !== "CSK" ? strategy.budgetPools : [
    { id: "pace_pair", label: "Complementary frontline pace pair (2 slots)" }, { id: "ind_spin_ar", label: "Indian spin all-rounder" },
    { id: "ind_flex_ar", label: "Indian seam all-rounder" }, { id: "lhb_backup", label: "Indian left-handed batting backup" },
    { id: "flex_os", label: "Overseas spinner" }, ...strategy.budgetPools.filter((x) => x.id === "os_middle_power"),
  ];
  // All-rounder rows choose first, so a pace all-rounder is not used up by a pace row.
  const isAr = (x: { label: string }) => Number(/all-rounder|\bar\b/i.test(x.label));
  for (const pool of [...rows].sort((x, y) => isAr(y) - isAr(x))) {
    const picks = [...unplaced.values()]
      .filter((b) => { const p = c.bySr.get(b.srNo)!; return fitsSlot(pool.label, { ...p, arOrientation: p.tactical?.arOrientation }); })
      .map((b) => ({ b, hit: departmentEligibility(strategy.team, pool.id, pool.label, "P1", b.srNo) }))
      .sort((x, y) => (y.hit?.fit ?? 0) - (x.hit?.fit ?? 0) || y.b.priceLakh - x.b.priceLakh)
      .slice(0, slotSize(pool.label));
    for (const { b } of picks) unplaced.delete(b.srNo);
    if (picks.length) byDept.set(pool.id, picks.map(({ b }) => ({ srNo: b.srNo, name: c.bySr.get(b.srNo)!.displayName, priceLakh: b.priceLakh })));
  }
  const otherSignings = [...unplaced.values()].map((b) => ({ srNo: b.srNo, name: c.bySr.get(b.srNo)!.displayName, priceLakh: b.priceLakh }));

  if (team !== "CSK") {
    let savedLakh = 0;
    const rawDepts = strategy.budgetPools.map((pool) => {
      const filled = byDept.get(pool.id) ?? [];
      const deptSpent = filled.reduce((a, x) => a + x.priceLakh, 0);
      if (filled.length > 0 && deptSpent < pool.initialLakh) {
        savedLakh += pool.initialLakh - deptSpent;
      }
      return { pool, filled, deptSpent };
    });
    const openEssentialCount = rawDepts.filter((d) => d.filled.length === 0 && d.pool.essential).length;
    const openAnyCount = rawDepts.filter((d) => d.filled.length === 0).length;
    const bonusPerOpen = openEssentialCount > 0 ? Math.floor(savedLakh / openEssentialCount) : openAnyCount > 0 ? Math.floor(savedLakh / openAnyCount) : 0;

    const depts: DepartmentBudgetState[] = rawDepts.map(({ pool, filled, deptSpent }) => {
      const isFilled = filled.length > 0;
      const getsBonus = !isFilled && (openEssentialCount > 0 ? pool.essential : true);
      const currAlloc = isFilled ? deptSpent : Math.min(actualPurseLakh, pool.initialLakh + (getsBonus ? bonusPerOpen : 0));
      return {
        id: pool.id,
        label: pool.label,
        originalLakh: pool.initialLakh,
        currentAllocationLakh: currAlloc,
        spentLakh: deptSpent,
        remainingLakh: isFilled ? 0 : Math.max(0, currAlloc - deptSpent),
        filledBy: filled,
        essential: pool.essential,
        minFloorLakh: isFilled ? 0 : pool.minFloorLakh,
      };
    });
    const minReq = depts.filter((d) => d.essential && d.filledBy.length === 0).reduce((a, d) => a + d.minFloorLakh, 0);
    return {
      team,
      activeRouteLabel: strategy.signatureTactic,
      otherSignings,
    actualRemainingPurseLakh: actualPurseLakh,
      moneySpentLakh: spentLakh,
      unallocatedReserveLakh: strategy.unallocatedReserveLakh,
      remainingVacancies,
      remainingIndianVacancies: remainingIndian,
      remainingOverseasVacancies: remainingOverseas,
      minimumRequiredForUnfulfilledLakh: minReq,
      sharedTransferableLakh: Math.max(0, actualPurseLakh - strategy.unallocatedReserveLakh - minReq),
      partnerBudgetLakh: Math.max(0, actualPurseLakh - strategy.unallocatedReserveLakh - minReq),
      departments: depts,
      roadmapTrigger: savedLakh > 0
        ? `Dynamic redistribution: ₹${(savedLakh / 100).toFixed(2)} Cr saved from filled roles shifted to remaining ${openEssentialCount > 0 ? "P0" : "open"} mandates.`
        : `${strategy.name} mandate-weighted allocation (${strategy.strategyDepth === "franchise_configured" ? "configured profile" : "deck"})`,
      warnings,
    };
  }

  // CSK conditional roadmap allocation logic (Section 7 + Deck Slides 2-7)
  const paceBuys = byDept.get("pace_pair") ?? [];
  const spinArBuys = byDept.get("ind_spin_ar") ?? [];
  const seamArBuys = byDept.get("ind_flex_ar") ?? [];
  const lhbBuys = byDept.get("lhb_backup") ?? [];
  const flexOsBuys = byDept.get("flex_os") ?? [];
  const middle = strategy.budgetPools.find((x) => x.id === "os_middle_power");
  const middleBuys = byDept.get("os_middle_power") ?? [];
  const middleSpent = middleBuys.reduce((a, x) => a + x.priceLakh, 0);

  let paceAlloc = 1600;
  let spinArAlloc = 600;
  let seamArAlloc = 200;
  let lhbAlloc = 200;
  let flexOsAlloc = 200;
  let partnerBudgetLakh = 600;
  let roadmapTrigger = "Baseline ₹34.00 Cr allocation (Sets 1–3 preserve purse)";
  let activeRouteLabel = "Both pace routes open (Route A: IND PP + OS Death / Route B: IND Death + OS PP)";

  const firstPace = paceBuys[0];
  const paceSpent = paceBuys.reduce((a, x) => a + x.priceLakh, 0);
  const lhbSpent = lhbBuys.reduce((a, x) => a + x.priceLakh, 0);

  if (firstPace) {
    const fn = firstPace.name;
    const fp = firstPace.priceLakh;
    if (fn === "Deepak Chahar" || fn === "Avesh Khan") {
      activeRouteLabel = fn === "Deepak Chahar"
        ? "Route A locked (Deepak PP → Overseas Death partner)"
        : "Route B locked (Avesh Death → Overseas PP partner)";
      if (fp <= 1000) {
        partnerBudgetLakh = 400;
        paceAlloc = fp + 400;
        spinArAlloc = 800;
        seamArAlloc = 200;
        roadmapTrigger = `${fn} acquired at ₹${(fp / 100).toFixed(2)} Cr → Partner ₹4.00 Cr, Spin AR ₹8.00 Cr, Seam AR ₹2.00 Cr`;
      } else {
        partnerBudgetLakh = Math.min(400, Math.max(0, 1600 - fp));
        paceAlloc = fp + partnerBudgetLakh;
        spinArAlloc = 600;
        seamArAlloc = 200;
        roadmapTrigger = `${fn} acquired at ₹${(fp / 100).toFixed(2)} Cr → Partner ₹${(partnerBudgetLakh / 100).toFixed(2)} Cr, Spin AR ₹6.00 Cr, Seam AR ₹2.00 Cr`;
      }
    } else if (fn === "Trent Boult" || fn === "Tushar Deshpande") {
      activeRouteLabel = fn === "Trent Boult"
        ? "Route B locked (Boult OS PP → Indian Death partner)"
        : "Route B / A flexible (Tushar → Overseas PP leader preferred)";
      paceAlloc = 1400;
      partnerBudgetLakh = Math.max(0, 1400 - fp);
      spinArAlloc = 800;
      seamArAlloc = 200;
      roadmapTrigger = `${fn} acquired at ₹${(fp / 100).toFixed(2)} Cr → ₹14 Cr pace envelope, Partner ₹${(partnerBudgetLakh / 100).toFixed(2)} Cr`;
    } else {
      // Set 9 / Set 12 recovery pacer (e.g. Satyanarayana Raju, Naman Tiwari, Raj Limbani, Baker, Beardman)
      const pObj = c.bySr.get(firstPace.srNo);
      activeRouteLabel = pObj?.overseas
        ? `Recovery OS (${fn}) → Indian complementary pacer`
        : `Recovery Indian (${fn}) → Overseas complementary pacer`;
      partnerBudgetLakh = Math.min(600, Math.max(0, paceAlloc - fp));
      roadmapTrigger = `Recovery pace ${fn} at ₹${(fp / 100).toFixed(2)} Cr → Partner cap ₹${(partnerBudgetLakh / 100).toFixed(2)} Cr`;
    }
    if (paceBuys.length >= 2) {
      partnerBudgetLakh = 0;
      roadmapTrigger += " · Pace pair complete";
    } else {
      // Never exceed actual remaining purse minus essential reserves
      const otherEssentialMin = (spinArBuys.length === 0 ? 30 : 0) + (seamArBuys.length === 0 ? 30 : 0);
      partnerBudgetLakh = Math.min(partnerBudgetLakh, Math.max(0, actualPurseLakh - strategy.unallocatedReserveLakh - otherEssentialMin));
    }
  } else {
    // No pace buy yet — check Set 4 / Set 6 / Set 7 recovery rules
    const set4Done = opts.set4Missed || st.events.some((e) => e.type === "sold" && [20, 21, 22, 23, 24, 25, 26, 27].includes(e.srNo));
    if (lhbBuys.length > 0 && lhbSpent <= 150) {
      // Set 6 bargain secured -> Set 7 joint AR ceiling 12 Cr (8 + 4), Pace = 12 Cr + actual batting savings
      const savings = Math.max(0, 200 - lhbSpent);
      paceAlloc = 1200 + savings;
      spinArAlloc = 800;
      seamArAlloc = 400;
      lhbAlloc = lhbSpent;
      partnerBudgetLakh = Math.min(800, Math.round(paceAlloc * 0.5));
      roadmapTrigger = `Set 4 missed + Set 6 bargain (₹${(lhbSpent / 100).toFixed(2)} Cr) → Set 7 AR ₹12.00 Cr (8+4), Pace ₹${(paceAlloc / 100).toFixed(2)} Cr`;
    } else if (set4Done || opts.set6Missed) {
      if (opts.spinTargetsMissed && spinArBuys.length === 0 && seamArBuys.length === 0) {
        spinArAlloc = 400;
        seamArAlloc = 400;
        paceAlloc = 1600;
        roadmapTrigger = "Spin AR targets missed → Controlled ₹2 Cr shift to Seam AR (4+4), Pace ₹16.00 Cr";
      } else {
        paceAlloc = 1400;
        spinArAlloc = 800;
        seamArAlloc = 200;
        partnerBudgetLakh = 600;
        roadmapTrigger = "Set 4 targets missed → Set 6–7 recovery active (Pace ₹14.00 Cr, Spin AR ₹8.00 Cr, Seam AR ₹2.00 Cr)";
      }
    }
  }

  const spinArSpent = spinArBuys.reduce((a, x) => a + x.priceLakh, 0);
  const seamArSpent = seamArBuys.reduce((a, x) => a + x.priceLakh, 0);
  const flexOsSpent = flexOsBuys.reduce((a, x) => a + x.priceLakh, 0);

  const departments: DepartmentBudgetState[] = [
    {
      id: "pace_pair",
      label: "Complementary frontline pace pair (2 slots)",
      originalLakh: 1600,
      currentAllocationLakh: paceAlloc,
      spentLakh: paceSpent,
      remainingLakh: paceBuys.length >= 2 ? 0 : Math.max(0, paceAlloc - paceSpent),
      filledBy: paceBuys,
      essential: true,
      minFloorLakh: paceBuys.length >= 2 ? 0 : paceBuys.length === 1 ? 30 : 60,
    },
    {
      id: "ind_spin_ar",
      label: "Indian spin all-rounder (No. 7)",
      originalLakh: 600,
      currentAllocationLakh: spinArAlloc,
      spentLakh: spinArSpent,
      remainingLakh: spinArBuys.length >= 1 ? 0 : Math.max(0, spinArAlloc - spinArSpent),
      filledBy: spinArBuys,
      essential: true,
      minFloorLakh: spinArBuys.length >= 1 ? 0 : 30,
    },
    {
      id: "ind_flex_ar",
      label: "Indian flexible / seam all-rounder",
      originalLakh: 200,
      currentAllocationLakh: seamArAlloc,
      spentLakh: seamArSpent,
      remainingLakh: seamArBuys.length >= 1 ? 0 : Math.max(0, seamArAlloc - seamArSpent),
      filledBy: seamArBuys,
      essential: false,
      minFloorLakh: seamArBuys.length >= 1 ? 0 : 30,
    },
    {
      id: "lhb_backup",
      label: "Indian left-handed batting backup",
      originalLakh: 200,
      currentAllocationLakh: lhbAlloc,
      spentLakh: lhbSpent,
      remainingLakh: lhbBuys.length >= 1 ? 0 : Math.max(0, lhbAlloc - lhbSpent),
      filledBy: lhbBuys,
      essential: false,
      minFloorLakh: lhbBuys.length >= 1 ? 0 : 30,
    },
    {
      id: "flex_os",
      label: "Overseas spinner",
      originalLakh: 200,
      currentAllocationLakh: flexOsAlloc,
      spentLakh: flexOsSpent,
      remainingLakh: remainingOverseas <= (paceBuys.some((b) => c.bySr.get(b.srNo)?.overseas) ? 0 : 1) ? 0 : Math.max(0, flexOsAlloc - flexOsSpent),
      filledBy: flexOsBuys,
      essential: false,
      minFloorLakh: 0,
    },
    ...(middle ? [{
      id: middle.id,
      label: middle.label,
      originalLakh: middle.initialLakh,
      currentAllocationLakh: middle.initialLakh,
      spentLakh: middleSpent,
      remainingLakh: middleBuys.length >= 1 ? 0 : middle.initialLakh,
      filledBy: middleBuys,
      essential: middle.essential,
      minFloorLakh: middleBuys.length >= 1 ? 0 : middle.minFloorLakh,
    }] : []),
  ];

  const minRequiredForUnfulfilledLakh = departments
    .filter((d) => d.essential && d.remainingLakh > 0)
    .reduce((a, d) => a + d.minFloorLakh, 0);

  const sharedTransferableLakh = Math.max(
    0,
    actualPurseLakh - strategy.unallocatedReserveLakh - minRequiredForUnfulfilledLakh,
  );

  return {
    team,
    activeRouteLabel,
    otherSignings,
    actualRemainingPurseLakh: actualPurseLakh,
    moneySpentLakh: spentLakh,
    unallocatedReserveLakh: strategy.unallocatedReserveLakh,
    remainingVacancies,
    remainingIndianVacancies: remainingIndian,
    remainingOverseasVacancies: remainingOverseas,
    minimumRequiredForUnfulfilledLakh: minRequiredForUnfulfilledLakh,
    sharedTransferableLakh,
    partnerBudgetLakh,
    departments,
    roadmapTrigger,
    warnings,
  };
}

export function buildWarRoomState(
  team: Team,
  st: State,
  opts: WarRoomOptions = {},
): FranchiseWarRoomState {
  const strategy = getFranchiseStrategy(team, st.baseline?.contingencies);
  const budget = computeDynamicBudget(team, st, opts);
  const paceDept = budget.departments.find((d) => d.id === "pace_pair");
  const pacePairs = evaluatePacePairs(
    strategy,
    st,
    paceDept?.remainingLakh ?? budget.actualRemainingPurseLakh,
    budget.partnerBudgetLakh,
  );

  const c = ctx();
  const ts = st.teams[team];

  // Build 5-axis rankings for all relevant open candidates
  const rawEntries: {
    p: RegistryPlayer;
    deptId: string;
    deptLabel: string;
    tacticalScore: number;
    valueScore: number;
    executionScore: number;
    complementaryScore: number;
    nominationScore: number;
    maxFeasibleBidLakh: number;
    franchiseValLakh: number;
    rivals: { team: Team; demandType: string; remainingPurseLakh: number }[];
    starterOrBackup: RankedPlayerDecision["starterOrBackup"];
  }[] = [];

  const openPaceSlots = paceDept ? Math.max(0, 2 - paceDept.filledBy.length) : 0;
  const openSpinAr = (budget.departments.find((d) => d.id === "ind_spin_ar")?.filledBy.length ?? 0) === 0;
  const openSeamAr = (budget.departments.find((d) => d.id === "ind_flex_ar")?.filledBy.length ?? 0) === 0;
  const openLhb = (budget.departments.find((d) => d.id === "lhb_backup")?.filledBy.length ?? 0) === 0;

  for (const p of c.players) {
    if (!available(st, p.listSrNo) || NOT_RECOMMENDED.has(p.listSrNo)) continue;
    if (p.tactical?.identitySafeguard.quarantined) continue;
    if (ts.slots <= 0) continue;
    if (p.overseas && ts.overseasSlots <= 0) continue;

    const deptId = classifyPurchaseDepartment(p, strategy);
    if (strategy.departmentExclusions[deptId]?.includes(p.displayName)) continue;

    const deptState = budget.departments.find((d) => d.id === deptId);
    if (!deptState) continue;
    // Only players an approved board (or a credible fit) places in this department are ranked for it; the rest are not its candidates.
    if (strategy.team !== "CSK" && !departmentEligibility(team, deptId, deptState.label, "P1", p.listSrNo)) continue;
    if (deptId === "pace_pair" && openPaceSlots <= 0) continue;
    if (deptId === "ind_spin_ar" && !openSpinAr) continue;
    if (deptId === "ind_flex_ar" && !openSeamAr) continue;
    if (deptId === "lhb_backup" && !openLhb) continue;

    const mk = marketOf(p);
    const tac = p.tactical;
    const fit = p.fit?.teams.find((t) => t.team === team);

    // Determine department ceiling
    let deptCap = deptState.remainingLakh;
    if (deptId === "pace_pair" && paceDept && paceDept.filledBy.length === 1) {
      deptCap = budget.partnerBudgetLakh;
    }

    // Strategic player cap (e.g. Boult-first ₹5 Cr restriction unless overridden)
    const capRule = strategy.playerCapsLakh[p.displayName];
    let strategicCap = Infinity;
    if (capRule) {
      const applies = capRule.condition === "always" || (capRule.condition === "first_pace_buy" && (paceDept?.filledBy.length ?? 0) === 0);
      if (applies && !(p.displayName === "Trent Boult" && opts.overrideBoultCap)) {
        strategicCap = capRule.maxLakh;
      }
    }

    // Portfolio protection: leave at least minFloor for other unfulfilled essential roles + 30L per filler slot
    const otherEssentialFloor = budget.departments
      .filter((d) => d.id !== deptId && d.essential && d.remainingLakh > 0)
      .reduce((a, d) => a + d.minFloorLakh, 0);
    const fillerSlots = Math.max(0, ts.slots - 1 - budget.departments.filter((d) => d.id !== deptId && d.remainingLakh > 0).length);
    const portfolioCap = Math.max(0, ts.purse - strategy.unallocatedReserveLakh - otherEssentialFloor - fillerSlots * 30);

    const franchiseValLakh = Math.round(mk.p50 * (fit?.entersBestSide ? 1.35 : 1.15));
    const maxFeasibleBidLakh = floorToLadder(Math.min(strategicCap, deptCap, portfolioCap, Math.max(franchiseValLakh * 1.25, deptCap)));

    // Rivals with genuine open need & purse
    const rivals: { team: Team; demandType: string; remainingPurseLakh: number }[] = [];
    for (const rt of TEAMS) {
      if (rt === team) continue;
      const rts = st.teams[rt];
      if (rts.slots < 1 || (p.overseas && rts.overseasSlots < 1) || rts.purse < p.reservePriceLakh) continue;
      const rReqs = c.reqs.get(rt) ?? [];
      const matchingReq = rReqs.find((q) => rts.filled[q.mandateId] == null && (c.suit.get(q.mandateId)?.get(p.listSrNo)?.score ?? 0) >= 55);
      if (matchingReq) {
        rivals.push({
          team: rt,
          demandType: matchingReq.priority === "P0" ? "First-choice need" : "Secondary preference",
          remainingPurseLakh: rts.purse,
        });
      }
    }

    const tacticalScore = Math.round((fit?.entersBestSide ? 82 : 62) + (tac?.hasUsableT20Sample ? 10 : 6));
    const valueScore = Math.round((tacticalScore / Math.max(30, mk.p50)) * 100);
    const isRegular = isRegularWindowLot(p.listSrNo, strategy.regularWindowMaxLot);
    const executionScore = Math.round(tacticalScore * (isRegular ? 1.15 : 0.85) + rivals.length * 6);
    const complementaryScore = Math.round(
      tacticalScore +
      (deptId === "pace_pair" && pacePairs ? (pacePairs.routeA.indianPool.concat(pacePairs.routeA.overseasPool, pacePairs.routeB.indianPool, pacePairs.routeB.overseasPool).find((x) => x.srNo === p.listSrNo)?.overallScore ?? 0) * 0.25 : 0),
    );
    const nominationScore = Math.round(
      (isRegular ? 20 : 75) +
      (p.reservePriceLakh <= maxFeasibleBidLakh ? 20 : -50) +
      tacticalScore * 0.3 -
      rivals.length * 4,
    );

    const starterOrBackup: RankedPlayerDecision["starterOrBackup"] =
      fit?.entersBestSide || deptId === "pace_pair" || deptId === "ind_spin_ar"
        ? (tacticalScore >= 72 ? "Starter" : "Alternative Starter")
        : (p.age ?? 25) <= 22 && !tac?.hasUsableT20Sample ? "Developmental" : "Backup";

    rawEntries.push({
      p,
      deptId,
      deptLabel: deptState.label,
      tacticalScore,
      valueScore,
      executionScore,
      complementaryScore,
      nominationScore,
      maxFeasibleBidLakh,
      franchiseValLakh,
      rivals,
      starterOrBackup,
    });
  }

  // Assign per-department 1..N ranks across all 5 dimensions
  const byDeptEntries = new Map<string, typeof rawEntries>();
  for (const e of rawEntries) {
    const arr = byDeptEntries.get(e.deptId) ?? [];
    arr.push(e);
    byDeptEntries.set(e.deptId, arr);
  }

  const rankings: RankedPlayerDecision[] = [];
  for (const [deptKey, list] of byDeptEntries) {
    const sortRank = (fn: (x: (typeof list)[number]) => number) => {
      const sorted = [...list].sort((a, b) => fn(b) - fn(a));
      return new Map(sorted.map((x, idx) => [x.p.listSrNo, idx + 1]));
    };
    // Tactical rank is the department's approved-board order (own board by rank, then the other orientation, then fit), not a generic score.
    const tacR = (() => {
      const order = new Map(departmentPool(team, st, deptKey, list[0]!.deptLabel, "P1").pool.map((e) => [e.srNo, e.availableRank]));
      const sorted = [...list].sort((a, b) => (order.get(a.p.listSrNo) ?? 1e9) - (order.get(b.p.listSrNo) ?? 1e9));
      return new Map(sorted.map((x, idx) => [x.p.listSrNo, idx + 1]));
    })();
    const valR = sortRank((x) => x.valueScore);
    const exeR = sortRank((x) => x.executionScore);
    const cmpR = sortRank((x) => x.complementaryScore);
    const nomR = sortRank((x) => x.nominationScore);

    const feasibleCount = list.filter((x) => x.p.reservePriceLakh <= x.maxFeasibleBidLakh).length;

    for (const x of list.sort((a, b) => (tacR.get(a.p.listSrNo) ?? 99) - (tacR.get(b.p.listSrNo) ?? 99)).slice(0, 50)) {
      const mk = marketOf(x.p);
      const baseFeasible = x.p.reservePriceLakh <= x.maxFeasibleBidLakh;
      const headroom = x.maxFeasibleBidLakh - x.p.reservePriceLakh;
      const isRegular = isRegularWindowLot(x.p.listSrNo, strategy.regularWindowMaxLot);
      const compText = x.deptId === "pace_pair" && pacePairs
        ? (pacePairs.feasiblePairs.find((pr) => pr.indian.srNo === x.p.listSrNo || pr.overseas.srNo === x.p.listSrNo)?.explanation ?? "Pairs with opposite-phase pacer.")
        : "Complements retained batting core and Noor Ahmad.";

      rankings.push({
        srNo: x.p.listSrNo,
        name: x.p.displayName,
        set: x.p.setCode,
        setNo: x.p.setNo,
        country: x.p.country,
        overseas: x.p.overseas,
        reserveLakh: x.p.reservePriceLakh,
        departmentId: x.deptId,
        departmentLabel: x.deptLabel,
        tacticalRank: tacR.get(x.p.listSrNo)!,
        valueRank: valR.get(x.p.listSrNo)!,
        executionRank: exeR.get(x.p.listSrNo)!,
        complementaryRank: cmpR.get(x.p.listSrNo)!,
        nominationRank: nomR.get(x.p.listSrNo)!,
        expectedRangeLakh: [mk.p10, mk.p90],
        expectedMedianLakh: mk.p50,
        franchiseValuationLakh: x.franchiseValLakh,
        maxFeasibleBidLakh: x.maxFeasibleBidLakh,
        basePriceFeasible: baseFeasible,
        biddingHeadroomLakh: headroom,
        starterOrBackup: x.starterOrBackup,
        recruitmentWindow: isRegular ? "Regular (Sets 1–12)" : "Accelerated",
        competingFranchises: x.rivals,
        alternativesRemaining: Math.max(0, feasibleCount - 1),
        prioritisationReason: !baseFeasible
          ? `Base price ₹${(x.p.reservePriceLakh / 100).toFixed(2)} Cr exceeds remaining feasible ceiling ₹${(x.maxFeasibleBidLakh / 100).toFixed(2)} Cr.`
          : `${x.starterOrBackup} for ${x.deptLabel}; ${x.p.tactical?.tacticalSkillset.slice(0, 2).join(", ") || x.p.specialism}.`,
        decisionExplanation: {
          requirementFulfilled: x.deptLabel,
          roleTier: `${x.starterOrBackup} · ${x.p.tactical?.t20SampleCoverage ?? "Tactical profile"}`,
          franchiseFit: x.p.tactical?.scoutingStrengths ?? `${x.p.tactical?.primarySkill ?? x.p.specialism} fitting ${strategy.team} structure.`,
          complements: compText,
          basePrice: `₹${(x.p.reservePriceLakh / 100).toFixed(2)} Cr (${baseFeasible ? "feasible" : "above budget"})`,
          expectedRange: `₹${(mk.p10 / 100).toFixed(2)}–${(mk.p90 / 100).toFixed(2)} Cr (median ₹${(mk.p50 / 100).toFixed(2)} Cr)`,
          maxFeasibleBid: `₹${(x.maxFeasibleBidLakh / 100).toFixed(2)} Cr (headroom ₹${(headroom / 100).toFixed(2)} Cr)`,
          buyNowVsWait: !baseFeasible
            ? "Pass — unaffordable under current portfolio constraints."
            : isRegular && feasibleCount <= 2
              ? "Buy now within ceiling — credible alternatives are scarce."
              : "Bid up to ceiling; withdraw if rivals push past replacement value.",
          remainingAlternatives: `${Math.max(0, feasibleCount - 1)} feasible alternatives remain in this department.`,
          strategyImpact: budget.roadmapTrigger,
          nominationWorthwhile: isRegular
            ? "Regular window (Sets 1–12) — no nomination card required unless recalled."
            : baseFeasible && (nomR.get(x.p.listSrNo) ?? 99) <= 4
              ? "Yes — high-value accelerated nomination target."
              : "Hold nomination card unless higher-priority targets are exhausted.",
        },
      });
    }
  }

  const assuranceReport = buildAssuranceStrategyReport(strategy, st, budget, rankings, opts);

  // Accelerated nominations: dynamic prospects per unresolved department, requests allocated jointly (see nominations.ts).
  const cutoff = opts.regularCutoff ?? strategy.regularWindowMaxLot;
  const allowance = opts.nominationAllowance ?? strategy.nominationAllowance;
  const CSK_CARD_DEPT: Record<string, string> = { card_spin_ar: "ind_spin_ar", card_seam_ar: "ind_flex_ar", card_batting_cover: "lhb_backup", card_os_pp: "pace_pair", card_death_pace: "pace_pair", card_flex_os: "flex_os" };
  const conditionFor = (deptId: string) =>
    strategy.nominationCards.find((card) => card.id === `card_${deptId}` || CSK_CARD_DEPT[card.id] === deptId)?.condition;
  const nomDepts = assuranceReport.departments.map((d) => {
    const bd = budget.departments.find((x) => x.id === d.departmentId);
    const maxBid = d.departmentId === "pace_pair" && paceDept?.filledBy.length === 1 ? budget.partnerBudgetLakh : (bd?.remainingLakh ?? 0);
    const input = {
      id: d.departmentId, label: d.departmentLabel, priority: d.priority, filled: d.status === "Filled",
      openSlots: d.departmentId === "pace_pair" ? Math.max(0, 2 - (paceDept?.filledBy.length ?? 0)) : 1,
      regularSupplyLeft: st.phase === "regular" ? d.regularSupplyCount : 0,
      maxBidLakh: maxBid,
      match: (p: RegistryPlayer) => poolMatchesPlayer(team, d.departmentId, d.departmentLabel, p),
    };
    return { input, pool: input.filled ? [] : nominationPool(team, st, input, cutoff) };
  });
  const requested = allocateNominations(nomDepts, allowance);
  const nominations: AcceleratedNominationStatus[] = nomDepts.map(({ input, pool }) => {
    const mine = requested.get(input.id) ?? [];
    return {
      id: `card_${input.id}`,
      department: input.label,
      assignedRequests: mine.length,
      priority: input.filled ? "Fulfilled" : mine.length ? (input.priority === "P0" ? "High" : "Medium") : "Standby",
      condition: conditionFor(input.id) ?? `Activate if ${input.label} remains open entering accelerated rounds.`,
      candidates: pool.map((c) => {
        const requested = mine.some((m) => m.srNo === c.srNo);
        const requestNote = requested
          ? `Own request: ${c.tier === "exact" ? "approved board" : c.tier === "secondary" ? "other-orientation board" : "off-board"} #${c.availableRank} for ${input.label}, within the ₹${(c.bidCapLakh / 100).toFixed(2)} Cr cap`
          : !c.baseFeasible ? "No request: reserve is above this department's cap"
          : c.rivalNominationLikelihood === "high" ? "No own request needed: rivals with the same need will likely call him"
          : c.poolStatus === "unsold_recall" ? "Recall option: earlier unsold, nominable on request"
          : "Held: the limited requests went to higher-value departments or players";
        return { ...c, requested, requestNote };
      }),
      views: {
        bestAvailable: pool.map((c) => c.srNo),
        ownRequests: mine.map((c) => c.srNo),
        rivalLedAndRecalls: pool.filter((c) => !mine.some((m) => m.srNo === c.srNo) && (c.poolStatus === "unsold_recall" || c.poolStatus === "deferred" || c.rivalNominationLikelihood === "high")).map((c) => c.srNo),
      },
      conditional: st.phase !== "accelerated",
    };
  });

  return {
    team,
    phase: st.phase,
    stateMeta: buildStateVersionMeta(st),
    strategy,
    budget,
    pacePairs,
    rankings,
    nominations,
    nominationRequestsRemaining: opts.nominationAllowance ?? strategy.nominationAllowance,
    assuranceReport,
  };
}
