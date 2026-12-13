// Strategic Bidding, Rival Purse Depletion & Intelligent Withdrawal Engine (Section 15)
// Evaluates presented players in real time using:
//   1. Three separate valuations (Intrinsic tactical, Portfolio-adjusted, Strategic continuation)
//   2. Probabilistic rival bidder intentions
//   3. Competitor purse depletion, demand reduction & demand migration
//   4. Three-outcome comparison (Win, Withdraw & Rival Wins, Continue & Lose)
//   5. Portfolio-level look-ahead branch simulation (without mutating confirmed state)

import { buildState, ctx, floorToLadder, marketOf, TEAMS, type AuctionEvent, type State, type Team } from "./plan";
import { buildWarRoomState, type WarRoomOptions } from "./war-room-engine";

export type BidderIntention =
  | "first_choice"
  | "secondary"
  | "opportunistic_value"
  | "scarcity_aggressive"
  | "tactical_price_check"
  | "defensive";

export type WithdrawalAction =
  | "Continue bidding"
  | "Continue within a revised ceiling"
  | "Withdraw and activate an alternative"
  | "Withdraw and preserve purse"
  | "Withdraw and change the recruitment combination"
  | "Stretch selectively because credible alternatives are disappearing";

export interface RivalCompetitorRead {
  team: Team;
  remainingPurseLakh: number;
  slotsLeft: number;
  overseasSlotsLeft: number;
  intention: BidderIntention;
  estimatedCeilingLakh: number;
  demandReductionIfWins: string;
  demandMigrationIfWins: string;
}

export interface MarketPressureRead {
  category: string;
  remainingSupply: number;
  credibleStarterAlternatives: number;
  franchisesWithUnresolvedDemand: number;
  marketTrend: "cheaper_demand_falling" | "expensive_supply_scarce" | "demand_migrating" | "balanced";
  summary: string;
}

export interface LookAheadBranch {
  id: string;
  label: string;
  expectedSquadQualityScore: number;
  remainingPurseAfterLakh: number;
  keyOutcome: string;
}

export interface WithdrawalIntelligence {
  team: Team;
  srNo: number;
  playerName: string;
  currentBidLakh: number;
  // Three separate valuations
  intrinsicTacticalValueLakh: number;
  portfolioAdjustedValueLakh: number;
  strategicContinuationValueLakh: number;
  maxFeasibleBidLakh: number;
  recommendedWithdrawalThresholdLakh: number;
  // Decision
  recommendedAction: WithdrawalAction;
  withdrawalAdvantageScore: number; // positive = withdrawing is better than overbidding
  expectedSavingsLakh: number;
  fulfillLaterConfidence: "High" | "Moderate" | "Low";
  missAllAlternativesRisk: "Low" | "Moderate" | "High";
  // Competitive landscape
  activeCompetitors: RivalCompetitorRead[];
  expectedRivalConsequences: string;
  remainingAlternatives: { srNo: number; name: string; set: string; expectedLakh: number; reserveLakh: number }[];
  revisedRecruitmentRoute: string;
  marketPressure: MarketPressureRead;
  lookAheadBranches: LookAheadBranch[];
  explanation: string;
}

function classifyRivalIntention(
  rival: Team,
  srNo: number,
  currentBidLakh: number,
  st: State,
): RivalCompetitorRead | null {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) return null;
  const rts = st.teams[rival];
  if (rts.slots < 1 || (p.overseas && rts.overseasSlots < 1) || rts.purse < currentBidLakh) return null;

  const reqs = c.reqs.get(rival) ?? [];
  const openReqs = reqs.filter((q) => rts.filled[q.mandateId] == null);
  let bestScore = 0;
  let bestPriority = "P2";
  let bestRole = "Depth";

  for (const q of openReqs) {
    const s = c.suit.get(q.mandateId)?.get(srNo)?.score ?? 0;
    if (s > bestScore) {
      bestScore = s;
      bestPriority = q.priority;
      bestRole = q.role;
    }
  }

  const mk = marketOf(p);
  if (bestScore < 45 && currentBidLakh > mk.p50 * 1.1) return null;

  const intention: BidderIntention =
    bestPriority === "P0" && bestScore >= 70 ? "first_choice"
    : bestPriority === "P0" ? "defensive"
    : bestScore >= 60 ? "secondary"
    : currentBidLakh <= mk.p50 * 0.9 ? "opportunistic_value"
    : rts.purse > 2000 && openReqs.length <= 2 ? "scarcity_aggressive"
    : "tactical_price_check";

  const ceilingMult =
    intention === "first_choice" ? 1.35
    : intention === "scarcity_aggressive" ? 1.25
    : intention === "defensive" ? 1.15
    : intention === "secondary" ? 1.0
    : 0.85;

  const estimatedCeilingLakh = floorToLadder(Math.min(rts.purse - Math.max(0, rts.slots - 1) * 30, Math.round(mk.p50 * ceilingMult)));
  if (estimatedCeilingLakh < p.reservePriceLakh) return null;

  const isIndPace = !p.overseas && /fast|medium/i.test(p.bowlingStyle ?? "");
  const hasOsPaceNeed = openReqs.some((q) => q.overseas && q.bowl === "pace");

  return {
    team: rival,
    remainingPurseLakh: rts.purse,
    slotsLeft: rts.slots,
    overseasSlotsLeft: rts.overseasSlots,
    intention,
    estimatedCeilingLakh,
    demandReductionIfWins: `Fulfills ${rival}'s ${bestRole} need and depletes purse by ₹${(Math.max(currentBidLakh, p.reservePriceLakh) / 100).toFixed(2)} Cr.`,
    demandMigrationIfWins: isIndPace && hasOsPaceNeed
      ? `${rival}'s Indian pace demand drops, but remaining overseas pace demand may migrate upward.`
      : `Reduces ${rival}'s bidding capacity on subsequent shared targets.`,
  };
}

export function evaluateWithdrawal(
  team: Team,
  st: State,
  srNo: number,
  currentBidLakh: number,
  opts: WarRoomOptions = {},
): WithdrawalIntelligence {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) throw new Error(`Unknown player #${srNo}`);

  const wr = buildWarRoomState(team, st, opts);
  const ranked = wr.rankings.find((r) => r.srNo === srNo);
  const mk = marketOf(p);

  const maxFeasibleBidLakh = ranked?.maxFeasibleBidLakh ?? Math.min(wr.budget.actualRemainingPurseLakh, p.reservePriceLakh);
  const intrinsicTacticalValueLakh = ranked?.franchiseValuationLakh ?? mk.p50;

  // Remaining alternatives in the same department
  const sameDept = wr.rankings
    .filter((r) => r.srNo !== srNo && r.departmentId === ranked?.departmentId && r.basePriceFeasible)
    .sort((a, b) => a.tacticalRank - b.tacticalRank);

  const credibleAlts = sameDept.filter((r) => r.starterOrBackup === "Starter" || r.starterOrBackup === "Alternative Starter");
  const bestAlt = sameDept[0];

  // Portfolio-adjusted value discounts intrinsic value when strong affordable alternatives exist
  const altDiscount = credibleAlts.length >= 3 ? 0.9 : credibleAlts.length >= 1 ? 0.96 : 1.08;
  const portfolioAdjustedValueLakh = floorToLadder(Math.min(maxFeasibleBidLakh, Math.round(intrinsicTacticalValueLakh * altDiscount)));

  // Active competitors & purse depletion read
  const activeCompetitors = TEAMS
    .filter((t) => t !== team)
    .map((t) => classifyRivalIntention(t, srNo, currentBidLakh, st))
    .filter((x): x is RivalCompetitorRead => x !== null && x.estimatedCeilingLakh >= currentBidLakh)
    .sort((a, b) => b.estimatedCeilingLakh - a.estimatedCeilingLakh);

  const topRival = activeCompetitors[0];
  const rivalOverspendingBonus = topRival && currentBidLakh >= mk.p50 * 0.95 ? Math.round((currentBidLakh - mk.p10) * 0.15) : 0;

  // Strategic continuation value: if continuing leaves worse squad than withdrawing + buying bestAlt
  const strategicContinuationValueLakh = floorToLadder(
    Math.min(
      maxFeasibleBidLakh,
      Math.max(p.reservePriceLakh, portfolioAdjustedValueLakh - (bestAlt ? Math.round(rivalOverspendingBonus * 0.5) : 0)),
    ),
  );

  // Recommended withdrawal threshold can sit below hard maxFeasibleBidLakh
  const recommendedWithdrawalThresholdLakh = Math.min(
    maxFeasibleBidLakh,
    credibleAlts.length >= 2 ? Math.max(p.reservePriceLakh, strategicContinuationValueLakh) : maxFeasibleBidLakh,
  );

  // Market pressure read
  const unresolvedRivals = TEAMS.filter((t) => t !== team && st.teams[t].slots > 0).length;
  const marketTrend: MarketPressureRead["marketTrend"] =
    credibleAlts.length <= 1 ? "expensive_supply_scarce"
    : activeCompetitors.length <= 1 ? "cheaper_demand_falling"
    : topRival?.demandMigrationIfWins.includes("migrate") ? "demand_migrating"
    : "balanced";

  const marketPressure: MarketPressureRead = {
    category: ranked?.departmentLabel ?? p.specialism,
    remainingSupply: sameDept.length,
    credibleStarterAlternatives: credibleAlts.length,
    franchisesWithUnresolvedDemand: unresolvedRivals,
    marketTrend,
    summary:
      marketTrend === "expensive_supply_scarce"
        ? "Credible starting alternatives are disappearing; market is tightening."
        : marketTrend === "cheaper_demand_falling"
          ? "Competitor demand and purchasing capacity have softened."
          : marketTrend === "demand_migrating"
            ? "Rival purchases are shifting demand across nationality/phase pools."
            : "Balanced supply and competitor demand.",
  };

  // Three-outcome & withdrawal advantage score
  const expectedSavingsLakh = Math.max(0, currentBidLakh - (bestAlt?.expectedMedianLakh ?? currentBidLakh));
  const withdrawalAdvantageScore = Math.round(
    (currentBidLakh > recommendedWithdrawalThresholdLakh ? 25 : -10) +
    (credibleAlts.length >= 2 ? 20 : -25) +
    (topRival ? 15 : -10) +
    (currentBidLakh > maxFeasibleBidLakh ? 50 : 0),
  );

  let recommendedAction: WithdrawalAction;
  if (currentBidLakh > maxFeasibleBidLakh) {
    recommendedAction = bestAlt ? "Withdraw and activate an alternative" : "Withdraw and preserve purse";
  } else if (currentBidLakh > recommendedWithdrawalThresholdLakh && bestAlt) {
    recommendedAction = ranked?.departmentId === "pace_pair" && wr.pacePairs?.activeRoute === "both_open"
      ? "Withdraw and change the recruitment combination"
      : "Withdraw and activate an alternative";
  } else if (credibleAlts.length === 0 && currentBidLakh <= maxFeasibleBidLakh && currentBidLakh > portfolioAdjustedValueLakh) {
    recommendedAction = "Stretch selectively because credible alternatives are disappearing";
  } else if (recommendedWithdrawalThresholdLakh < maxFeasibleBidLakh) {
    recommendedAction = "Continue within a revised ceiling";
  } else {
    recommendedAction = "Continue bidding";
  }

  // Portfolio-level look-ahead branches (non-mutating simulation on cloned event arrays)
  const lookAheadBranches: LookAheadBranch[] = [];
  if (currentBidLakh <= wr.budget.actualRemainingPurseLakh && (!p.overseas || wr.budget.remainingOverseasVacancies > 0) && wr.budget.remainingVacancies > 0) {
    const winPrice = Math.max(p.reservePriceLakh, currentBidLakh);
    const winEvents: AuctionEvent[] = [
      ...st.events.filter((e) => e.source === "scenario"),
      { type: "sold", srNo, team, priceLakh: winPrice },
    ];
    try {
      const stWin = buildState(winEvents);
      const wrWin = buildWarRoomState(team, stWin, opts);
      lookAheadBranches.push({
        id: "branch_win",
        label: `Win ${p.displayName} at ₹${(winPrice / 100).toFixed(2)} Cr`,
        expectedSquadQualityScore: Math.round(78 + (ranked?.tacticalRank === 1 ? 8 : 4) - (winPrice > portfolioAdjustedValueLakh ? 6 : 0)),
        remainingPurseAfterLakh: wrWin.budget.actualRemainingPurseLakh,
        keyOutcome: wrWin.budget.roadmapTrigger,
      });
    } catch {
      // Unaffordable or illegal branch excluded cleanly
    }
  }

  if (topRival) {
    const rivalPrice = Math.max(p.reservePriceLakh, currentBidLakh);
    const loseEvents: AuctionEvent[] = [
      ...st.events.filter((e) => e.source === "scenario"),
      { type: "sold", srNo, team: topRival.team, priceLakh: rivalPrice },
    ];
    if (bestAlt && bestAlt.expectedMedianLakh <= wr.budget.actualRemainingPurseLakh) {
      loseEvents.push({ type: "sold", srNo: bestAlt.srNo, team, priceLakh: Math.max(bestAlt.reserveLakh, bestAlt.expectedMedianLakh) });
    }
    try {
      const stLose = buildState(loseEvents);
      const wrLose = buildWarRoomState(team, stLose, opts);
      lookAheadBranches.push({
        id: "branch_withdraw_alt",
        label: `Withdraw → ${topRival.team} pays ₹${(rivalPrice / 100).toFixed(2)} Cr; ${team} pivots to ${bestAlt?.name ?? "purse preservation"}`,
        expectedSquadQualityScore: Math.round(74 + (bestAlt ? 8 : 2) + (rivalPrice > mk.p50 ? 4 : 0)),
        remainingPurseAfterLakh: wrLose.budget.actualRemainingPurseLakh,
        keyOutcome: `${topRival.team} purse drops to ₹${(stLose.teams[topRival.team].purse / 100).toFixed(2)} Cr; ${wrLose.budget.roadmapTrigger}`,
      });
    } catch {
      // Skip if rival branch invalid
    }
  }

  const fulfillLaterConfidence: WithdrawalIntelligence["fulfillLaterConfidence"] =
    credibleAlts.length >= 3 ? "High" : credibleAlts.length >= 1 ? "Moderate" : "Low";
  const missAllAlternativesRisk: WithdrawalIntelligence["missAllAlternativesRisk"] =
    credibleAlts.length === 0 ? "High" : credibleAlts.length <= 2 ? "Moderate" : "Low";

  const revisedRecruitmentRoute =
    ranked?.departmentId === "pace_pair" && wr.pacePairs
      ? (p.displayName === "Deepak Chahar"
          ? "Switch to Route B (target Avesh Khan / Indian death + affordable OS powerplay partner)"
          : p.displayName === "Avesh Khan"
            ? "Switch to Route A (target Deepak Chahar / Indian PP + OS death) or Set 9–12 recovery"
            : `Pivot to ${bestAlt?.name ?? "Set 9–12 recovery"}`)
      : `Pivot to ${bestAlt?.name ?? "accelerated nomination pool"}`;

  const expectedRivalConsequences = topRival
    ? `${topRival.demandReductionIfWins} ${topRival.demandMigrationIfWins}`
    : "No rival franchise is projected to stretch above current bid.";

  const explanation = recommendedAction.startsWith("Withdraw")
    ? `Withdraw at ₹${(currentBidLakh / 100).toFixed(2)} Cr. ${expectedRivalConsequences} ${team} can preserve ₹${(expectedSavingsLakh / 100).toFixed(2)} Cr, ${revisedRecruitmentRoute.toLowerCase()}, and protect remaining essential department budgets.`
    : recommendedAction === "Stretch selectively because credible alternatives are disappearing"
      ? `Stretch selectively up to ₹${(maxFeasibleBidLakh / 100).toFixed(2)} Cr: only ${credibleAlts.length} credible starting alternative(s) remain.`
      : `${recommendedAction} up to ₹${(recommendedWithdrawalThresholdLakh / 100).toFixed(2)} Cr (hard portfolio ceiling ₹${(maxFeasibleBidLakh / 100).toFixed(2)} Cr). ${credibleAlts.length} alternative(s) remain if rivals overpay.`;

  return {
    team,
    srNo,
    playerName: p.displayName,
    currentBidLakh,
    intrinsicTacticalValueLakh,
    portfolioAdjustedValueLakh,
    strategicContinuationValueLakh,
    maxFeasibleBidLakh,
    recommendedWithdrawalThresholdLakh,
    recommendedAction,
    withdrawalAdvantageScore,
    expectedSavingsLakh,
    fulfillLaterConfidence,
    missAllAlternativesRisk,
    activeCompetitors,
    expectedRivalConsequences,
    remainingAlternatives: sameDept.slice(0, 5).map((r) => ({
      srNo: r.srNo,
      name: r.name,
      set: r.set,
      expectedLakh: r.expectedMedianLakh,
      reserveLakh: r.reserveLakh,
    })),
    revisedRecruitmentRoute,
    marketPressure,
    lookAheadBranches,
    explanation,
  };
}
