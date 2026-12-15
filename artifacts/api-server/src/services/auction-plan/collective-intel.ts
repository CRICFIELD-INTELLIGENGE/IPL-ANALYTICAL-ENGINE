// Collective 10-Franchise Competition, 4-Layer Price Lab Calibration, 6-Axis Acquisition Rankings,
// Buy-Now vs Wait Opportunity Engine & Shared State Versioning.
import { AUCTION_PROCEDURE } from "./auction-procedure";
import { nextBid } from "../auction-nexus/engine";
import { getTacticalMasterVersion } from "../auction-2027/tactical-master";
import { boardKeysForRequirement, getV10Meta, getV10Rank } from "../auction-2027/v10-rankings";
import { available, ctx, marketAt, TEAMS, type State, type Team } from "./plan";
import { AUCTION_AVAILABILITY_OVERRIDES } from "./baseline";
import { getFranchiseStrategy } from "./franchise-strategy";
import { candidateGroup, type Requirement } from "./requirement";

export type BidderClassification =
  | "primary_bidder"
  | "strong_secondary"
  | "conditional"
  | "opportunistic"
  | "unlikely"
  | "structurally_eliminated"
  | "financially_eliminated"
  | "overseas_eliminated";

export type DemandLevel =
  | "active_bidding"
  | "feasible_bidding"
  | "genuine_priority"
  | "potential_interest"
  | "tactical_compatibility"
  | "eliminated";

export interface FranchiseCompetitionEntry {
  team: Team;
  classification: BidderClassification;
  demandLevel: DemandLevel;
  department: string | null;
  matchedDepartmentsCount: number;
  suitabilityScore: number;
  remainingPurseLakh: number;
  remainingSlots: number;
  remainingOverseasSlots: number;
  valueCeilingLakh: number;
  strategicCeilingLakh: number;
  stretchCeilingLakh: number;
  willingnessToPayLakh: number;
  maxFeasibleBidLakh: number;
  acquisitionProbability: number;
  reason: string;
}

export interface PriceLabCollectiveProfile {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  basePriceLakh: number;
  universalValuationLakh: number;
  conservativeValuationLakh: number;
  centralEstimateLakh: number;
  competitiveUpsideLakh: number;
  expectedPriceIfSoldLakh: number;
  expectedRangeLakh: [number, number];
  presentationProbability: number;
  conditionalSaleProbability: number;
  overallSaleProbability: number;
  competitionIntensity: "High" | "Moderate" | "Low" | "Minimal";
  valuationConfidence: "High" | "Moderate" | "Scenario-based";
  principalFactors: string[];
  probabilityBasis: "scenario_based_estimate";
  v10BestRank: number | null;
  bidders: FranchiseCompetitionEntry[];
}

export interface FranchiseCandidateRanking {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  overseas: boolean;
  basePriceLakh: number;
  universalRank: number | null;
  tacticalFitRank: number;
  recruitmentPreferenceRank: number;
  setOpportunityRank: number;
  valueRank: number;
  dynamicAcquisitionRank: number;
  /** Original approved Tactical Rank on this mandate's board. Never recalculated. */
  tacticalRank: number | null;
  /** Suitability for this franchise requirement (fit), 1 = best. */
  recruitmentRank: number;
  /** Price, budget, set timing and availability, 1 = act first. */
  acquisitionPriority: number;
  /** Accelerated-round nomination order for this unresolved requirement; null for regular-window players. */
  nominationPriority: number | null;
  tacticalFitScore: number;
  expectedMarketLakh: number;
  valueCeilingLakh: number;
  strategicCeilingLakh: number;
  stretchCeilingLakh: number;
  decision:
    | "Must target"
    | "Buy if available"
    | "Value bid"
    | "Conditional bid"
    | "Wait for preferred alternative"
    | "Nominate later"
    | "Recall"
    | "Pass"
    | "Eliminate";
  decisionReason: string;
}

export interface SharedStateVersionMeta {
  stateVersion: string;
  officialHash: string;
  lastConfirmedUpdate: string | null;
  baselineVersion: string;
  tacticalMasterVersion: string;
  v10Version: string;
  latestEventSeq: number;
  activePoolCount: number;
  totals: State["baseline"]["totals"];
}

export function buildStateVersionMeta(st: State): SharedStateVersionMeta {
  return {
    stateVersion: `${st.version}|${st.officialHash}|ev:${st.events.length}|${st.phase}`,
    officialHash: st.officialHash,
    lastConfirmedUpdate: st.lastConfirmedUpdate,
    baselineVersion: st.baseline.version,
    tacticalMasterVersion: getTacticalMasterVersion(),
    v10Version: getV10Meta().version,
    latestEventSeq: st.events.length,
    activePoolCount: st.baseline.activePoolCount,
    totals: st.baseline.totals,
  };
}

/**
 * Protected minimum completion cost for a franchise's other open mandates + minimum ₹30L per remaining slot.
 */
function protectedOtherCostLakh(team: Team, st: State, excludeMandateId?: string): number {
  const c = ctx();
  const ts = st.teams[team];
  const strat = getFranchiseStrategy(team, st.baseline.contingencies);
  const openReqs = (c.reqs.get(team) ?? []).filter((q) => ts.filled[q.mandateId] == null && q.mandateId !== excludeMandateId);
  const p0Floor = openReqs.reduce((acc, q) => acc + (q.priority === "P0" ? 100 : q.priority === "P1" ? 50 : 30), 0);
  const minSlotFloor = Math.max(0, (ts.slots - 1) * 30);
  return strat.unallocatedReserveLakh + Math.max(p0Floor, minSlotFloor);
}

export function classifyTenTeamCompetition(st: State, srNo: number): FranchiseCompetitionEntry[] {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) return [];
  const mk = marketAt(st, p);
  const isAvail = available(st, srNo) && !p.tactical?.identitySafeguard.quarantined;

  const entries: FranchiseCompetitionEntry[] = TEAMS.map((team) => {
    const ts = st.teams[team];
    const strat = getFranchiseStrategy(team, st.baseline.contingencies);

    if (ts.slots <= 0) {
      return {
        team,
        classification: "structurally_eliminated",
        demandLevel: "eliminated",
        department: null,
        matchedDepartmentsCount: 0,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        valueCeilingLakh: 0,
        strategicCeilingLakh: 0,
        stretchCeilingLakh: 0,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh: 0,
        acquisitionProbability: 0,
        reason: `${team} has filled all squad vacancies.`,
      };
    }

    if (p.overseas && ts.overseasSlots <= 0) {
      return {
        team,
        classification: "overseas_eliminated",
        demandLevel: "eliminated",
        department: null,
        matchedDepartmentsCount: 0,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        valueCeilingLakh: 0,
        strategicCeilingLakh: 0,
        stretchCeilingLakh: 0,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh: 0,
        acquisitionProbability: 0,
        reason: `${team} has exhausted its overseas slot capacity.`,
      };
    }

    const reqs = c.reqs.get(team) ?? [];
    const openReqs = reqs.filter((q) => ts.filled[q.mandateId] == null);
    const matchedReqs: { q: Requirement; score: number }[] = [];
    for (const q of openReqs) {
      const su = c.suit.get(q.mandateId)?.get(srNo);
      // A structural alternative does a different job: it never counts as demand for this mandate.
      if (su && su.score >= 40 && candidateGroup(p, q, su).group !== "structural") matchedReqs.push({ q, score: su.score });
    }
    matchedReqs.sort((a, b) => b.score - a.score);
    const bestMatch = matchedReqs[0] ?? null;

    const minOtherCost = protectedOtherCostLakh(team, st, bestMatch?.q.mandateId);
    const maxFeasibleBidLakh = Math.max(0, ts.purse - minOtherCost);

    if (!isAvail || maxFeasibleBidLakh < p.reservePriceLakh) {
      return {
        team,
        classification: "financially_eliminated",
        demandLevel: "eliminated",
        department: bestMatch ? `${bestMatch.q.mandateId}: ${bestMatch.q.role}` : null,
        matchedDepartmentsCount: matchedReqs.length,
        suitabilityScore: bestMatch ? Math.round(bestMatch.score) : 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        valueCeilingLakh: 0,
        strategicCeilingLakh: 0,
        stretchCeilingLakh: 0,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh,
        acquisitionProbability: 0,
        reason: !isAvail
          ? `${p.displayName} is currently unavailable.`
          : `Max feasible bid ₹${(maxFeasibleBidLakh / 100).toFixed(2)} Cr is below reserve ₹${(p.reservePriceLakh / 100).toFixed(2)} Cr.`,
      };
    }

    if (!bestMatch) {
      const anyFilledMatch = reqs.some((q) => ts.filled[q.mandateId] != null && (c.suit.get(q.mandateId)?.get(srNo)?.score ?? 0) >= 55);
      return {
        team,
        classification: anyFilledMatch ? "structurally_eliminated" : "unlikely",
        demandLevel: anyFilledMatch ? "eliminated" : "tactical_compatibility",
        department: null,
        matchedDepartmentsCount: 0,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        valueCeilingLakh: 0,
        strategicCeilingLakh: 0,
        stretchCeilingLakh: 0,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh,
        acquisitionProbability: 0,
        reason: anyFilledMatch
          ? `${team} already fulfilled this tactical department.`
          : `No open tactical mandate matched for ${team}.`,
      };
    }

    const capRule = strat.playerCapsLakh[p.displayName];
    const stretchCeilingLakh = capRule ? Math.min(maxFeasibleBidLakh, capRule.maxLakh) : maxFeasibleBidLakh;
    const prioMult = bestMatch.q.priority === "P0" ? 1.25 : bestMatch.q.priority === "P1" ? 1.05 : 0.85;
    const rawWtp = Math.round(Math.max(p.reservePriceLakh, mk.p50 * prioMult * (bestMatch.score / 75)));
    const strategicCeilingLakh = Math.max(p.reservePriceLakh, Math.min(stretchCeilingLakh, rawWtp));
    const valueCeilingLakh = Math.max(p.reservePriceLakh, Math.min(strategicCeilingLakh, Math.round(strategicCeilingLakh * 0.78)));

    let classification: BidderClassification = "unlikely";
    let demandLevel: DemandLevel = "potential_interest";

    if (bestMatch.q.priority === "P0" && bestMatch.score >= 65 && strategicCeilingLakh >= mk.p50 * 0.9) {
      classification = "primary_bidder";
      demandLevel = "active_bidding";
    } else if ((bestMatch.q.priority === "P0" || bestMatch.q.priority === "P1") && bestMatch.score >= 55) {
      classification = "strong_secondary";
      demandLevel = strategicCeilingLakh >= p.reservePriceLakh ? "feasible_bidding" : "genuine_priority";
    } else if (bestMatch.score >= 50) { // 50 = credible fit line; unproven records sit at 48 and are not actionable demand
      classification = "conditional";
      demandLevel = "feasible_bidding";
    } else {
      classification = "opportunistic";
      demandLevel = "potential_interest";
    }

    return {
      team,
      classification,
      demandLevel,
      department: `${bestMatch.q.mandateId}: ${bestMatch.q.role}`,
      matchedDepartmentsCount: matchedReqs.length,
      suitabilityScore: Math.round(bestMatch.score),
      remainingPurseLakh: ts.purse,
      remainingSlots: ts.slots,
      remainingOverseasSlots: ts.overseasSlots,
      valueCeilingLakh,
      strategicCeilingLakh,
      stretchCeilingLakh,
      willingnessToPayLakh: strategicCeilingLakh,
      maxFeasibleBidLakh,
      acquisitionProbability: 0,
      reason: `${classification.replace("_", " ")} for ${bestMatch.q.role} (${bestMatch.q.priority}, fit ${Math.round(bestMatch.score)}, ${matchedReqs.length} dept match${matchedReqs.length > 1 ? "es" : ""} counted once).`,
    };
  });

  const active = entries.filter((e) => e.demandLevel === "active_bidding" || e.demandLevel === "feasible_bidding");
  const presProb = p.listSrNo <= AUCTION_PROCEDURE.regularThroughLot ? 0.98 : Math.min(0.9, 0.35 + active.length * 0.12);
  const v10Best = demandRank(srNo, active);
  const condSaleProb =
    active.length === 0
      ? 0
      : Math.min(
          0.96,
          0.42 +
            active.filter((x) => x.classification === "primary_bidder" || x.classification === "strong_secondary").length * 0.15 +
            (v10Best != null && v10Best <= 5 ? 0.06 : 0),
        );
  const overallSale = Number((presProb * condSaleProb).toFixed(3));

  const totalWeight = active.reduce((a, b) => a + b.suitabilityScore * (b.classification === "primary_bidder" ? 1.5 : 1), 0) || 1;
  for (const e of active) {
    const w = e.suitabilityScore * (e.classification === "primary_bidder" ? 1.5 : 1);
    e.acquisitionProbability = Number(((overallSale * w) / totalWeight).toFixed(3));
  }

  return entries;
}

/** Best Tactical Rank on the boards of the mandates actually bidding for him: never his best rank on an unrelated board. */
function demandRank(srNo: number, bidders: { department: string | null }[]): number | null {
  const c = ctx();
  const ranks = bidders.flatMap((b) => { const r = b.department ? c.suit.get(b.department.split(":")[0])?.get(srNo)?.v10?.rank : null; return r == null ? [] : [r]; });
  return ranks.length ? Math.min(...ranks) : null;
}

export function priceLabCollectiveProfile(st: State, srNo: number): PriceLabCollectiveProfile | null {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) return null;
  const mk = marketAt(st, p);
  const bidders = classifyTenTeamCompetition(st, srNo);
  const active = bidders.filter((b) => b.demandLevel === "active_bidding" || b.demandLevel === "feasible_bidding");
  const primaryCount = active.filter((b) => b.classification === "primary_bidder").length;

  const v10Best = demandRank(srNo, active);

  const availOv = AUCTION_AVAILABILITY_OVERRIDES[srNo];
  const isPulledOut = !available(st, srNo) || availOv?.status === "pulled_out";
  const availFactor = isPulledOut ? 0 : (availOv?.factor ?? 1);

  const presProb = isPulledOut ? 0 : p.listSrNo <= AUCTION_PROCEDURE.regularThroughLot ? 0.98 : Math.min(0.9, 0.35 + active.length * 0.12);
  const condSaleProb =
    isPulledOut || active.length === 0
      ? 0
      : Math.min(0.96, (0.42 + active.filter((b) => b.classification !== "conditional").length * 0.15 + (v10Best != null && v10Best <= 5 ? 0.06 : 0)) * (availFactor < 1 ? Math.max(0.12, availFactor * 1.15) : 1));
  const overallSale = Number((presProb * condSaleProb).toFixed(3));

  // English auction among the franchises with genuine, financially feasible demand (same rule as the mock engine):
  // the winner pays one ladder step above the runner-up's ceiling, or the reserve if bidding alone.
  // Each ceiling already reflects that franchise's mandate, fit, purse, protected budgets and player caps.
  const clear = (vals: number[]) => {
    const v = [...vals].sort((a, b) => b - a);
    return v.length < 2 ? p.reservePriceLakh : Math.max(p.reservePriceLakh, Math.min(v[0], nextBid(v[1])));
  };
  const conservative = Math.round(clear(active.map((b) => b.valueCeilingLakh)));
  const central = Math.round(Math.max(conservative, clear(active.map((b) => b.strategicCeilingLakh))));
  // One modelled bidder clears at reserve; the upside shows what an unmodelled rival could push him to (up to the historical median).
  const competitive = Math.round(Math.max(central, active.length === 1 ? Math.min(active[0].stretchCeilingLakh, mk.p50) : clear(active.map((b) => b.stretchCeilingLakh))));

  const competitionIntensity: PriceLabCollectiveProfile["competitionIntensity"] =
    primaryCount >= 3 || active.length >= 5 ? "High" : primaryCount >= 2 || active.length >= 3 ? "Moderate" : active.length >= 1 ? "Low" : "Minimal";

  const principalFactors: string[] = [
    ...(availOv && availOv.status !== "available" ? [`Availability adjustment: ${availOv.note}`] : []),
    `${active.length} financially feasible bidder${active.length === 1 ? "" : "s"} (${primaryCount} primary): price = runner-up's ceiling + one bid step${active.length < 2 ? ", or reserve when alone" : ""}`,
    `Historical valuation model (2026 backtest): ₹${(mk.p50 / 100).toFixed(2)} Cr median, shown separately and not scaled by bidder count`,
    "Presentation and sale probabilities are scenario estimates, not empirically calibrated",
    v10Best != null ? `CricField Tactical Rank #${v10Best}` : "Not in the Tactical Role Rankings (reserve-anchored)",
    p.listSrNo <= AUCTION_PROCEDURE.regularThroughLot ? `Regular window (Set ${p.setNo}, lot #${p.listSrNo})` : `Accelerated window (Set ${p.setNo}, lot #${p.listSrNo})`,
  ];

  return {
    srNo: p.listSrNo,
    name: p.displayName,
    setCode: p.setCode,
    setNo: p.setNo,
    basePriceLakh: p.reservePriceLakh,
    universalValuationLakh: Math.round(mk.p50),
    conservativeValuationLakh: conservative,
    centralEstimateLakh: central,
    competitiveUpsideLakh: competitive,
    expectedPriceIfSoldLakh: central,
    expectedRangeLakh: [conservative, competitive],
    presentationProbability: Number(presProb.toFixed(3)),
    conditionalSaleProbability: Number(condSaleProb.toFixed(3)),
    overallSaleProbability: overallSale,
    competitionIntensity,
    valuationConfidence: mk.source === "forecast" && active.length >= 2 ? "High" : active.length >= 1 ? "Moderate" : "Scenario-based",
    principalFactors,
    probabilityBasis: "scenario_based_estimate",
    v10BestRank: v10Best,
    bidders,
  };
}

export function rankFranchiseCandidates(team: Team, st: State, mandateId?: string): FranchiseCandidateRanking[] {
  const c = ctx();
  const ts = st.teams[team];
  const reqs = (c.reqs.get(team) ?? []).filter((q) => ts.filled[q.mandateId] == null && (!mandateId || q.mandateId === mandateId));
  const targetReq = reqs[0];
  if (!targetReq) return [];

  const boardKeys = boardKeysForRequirement(targetReq);
  const minOtherCost = protectedOtherCostLakh(team, st, targetReq.mandateId);
  const maxFeasible = Math.max(0, ts.purse - minOtherCost);

  const raw: Omit<
    FranchiseCandidateRanking,
    "tacticalFitRank" | "recruitmentPreferenceRank" | "setOpportunityRank" | "valueRank" | "dynamicAcquisitionRank" | "tacticalRank" | "recruitmentRank" | "acquisitionPriority" | "nominationPriority"
  >[] = [];

  for (const p of c.players) {
    if (!available(st, p.listSrNo) && st.status.get(p.listSrNo) !== "unsold") continue;
    if (p.tactical?.identitySafeguard.quarantined) continue;
    if (p.overseas && ts.overseasSlots <= 0) continue;
    if (ts.slots <= 0) continue;

    const fit = c.suit.get(targetReq.mandateId)?.get(p.listSrNo);
    if (!fit || fit.score < 40) continue;

    let universalRank: number | null = null;
    for (const k of boardKeys) {
      const rk = getV10Rank(p.listSrNo, k);
      if (rk != null) {
        universalRank = rk;
        break;
      }
    }

    const mk = marketAt(st, p);
    const expected = Math.round(Math.max(p.reservePriceLakh, mk.p50));
    const stretchCeilingLakh = maxFeasible;
    const strategicCeilingLakh = Math.min(stretchCeilingLakh, Math.max(p.reservePriceLakh, Math.round(expected * 1.15)));
    const valueCeilingLakh = Math.min(strategicCeilingLakh, Math.max(p.reservePriceLakh, Math.round(expected * 0.85)));

    const isUnsold = st.status.get(p.listSrNo) === "unsold";
    const isReg = p.listSrNo <= AUCTION_PROCEDURE.regularThroughLot;

    let decision: FranchiseCandidateRanking["decision"] = "Conditional bid";
    let decisionReason = `Fits ${targetReq.role} (score ${Math.round(fit.score)}); strategic cap ₹${(strategicCeilingLakh / 100).toFixed(2)} Cr.`;

    if (p.reservePriceLakh > stretchCeilingLakh) {
      decision = "Eliminate";
      decisionReason = `Base price ₹${(p.reservePriceLakh / 100).toFixed(2)} Cr exceeds feasible stretch ceiling ₹${(stretchCeilingLakh / 100).toFixed(2)} Cr.`;
    } else if (isUnsold) {
      decision = "Recall";
      decisionReason = `Previously unsold in regular window; eligible for accelerated recall within ₹${(strategicCeilingLakh / 100).toFixed(2)} Cr.`;
    } else if (!isReg) {
      decision = "Nominate later";
      decisionReason = `Set ${p.setNo} accelerated candidate; preserve nomination slot if unresolved after lot ${AUCTION_PROCEDURE.regularThroughLot}.`;
    } else if (expected > strategicCeilingLakh) {
      decision = "Wait for preferred alternative";
      decisionReason = `Expected market ₹${(expected / 100).toFixed(2)} Cr exceeds strategic ceiling ₹${(strategicCeilingLakh / 100).toFixed(2)} Cr; preserve purse.`;
    } else if (universalRank != null && universalRank <= 3 && fit.score >= 70) {
      decision = "Must target";
      decisionReason = `Top-3 Tactical Rank (#${universalRank}) with ${Math.round(fit.score)} fit in regular Set ${p.setNo}.`;
    } else if (expected <= valueCeilingLakh) {
      decision = "Value bid";
      decisionReason = `Expected price ₹${(expected / 100).toFixed(2)} Cr sits within value ceiling ₹${(valueCeilingLakh / 100).toFixed(2)} Cr.`;
    } else {
      decision = "Buy if available";
      decisionReason = `Strong regular-window option within strategic ceiling ₹${(strategicCeilingLakh / 100).toFixed(2)} Cr.`;
    }

    raw.push({
      srNo: p.listSrNo,
      name: p.displayName,
      setCode: p.setCode,
      setNo: p.setNo,
      overseas: p.overseas,
      basePriceLakh: p.reservePriceLakh,
      universalRank,
      tacticalFitScore: Math.round(fit.score),
      expectedMarketLakh: expected,
      valueCeilingLakh,
      strategicCeilingLakh,
      stretchCeilingLakh,
      decision,
      decisionReason,
    });
  }

  const byFit = [...raw].sort((a, b) => b.tacticalFitScore - a.tacticalFitScore || a.srNo - b.srNo);
  const byPref = [...raw].sort((a, b) => (a.universalRank ?? 999) - (b.universalRank ?? 999) || b.tacticalFitScore - a.tacticalFitScore);
  const bySet = [...raw].sort((a, b) => a.setNo - b.setNo || b.tacticalFitScore - a.tacticalFitScore);
  const byValue = [...raw].sort((a, b) => b.tacticalFitScore / Math.max(30, b.expectedMarketLakh) - a.tacticalFitScore / Math.max(30, a.expectedMarketLakh));
  const byDyn = [...raw].sort((a, b) => {
    const w = (d: FranchiseCandidateRanking["decision"]) =>
      d === "Must target" ? 0 : d === "Value bid" ? 1 : d === "Buy if available" ? 2 : d === "Conditional bid" ? 3 : d === "Nominate later" ? 4 : d === "Recall" ? 5 : d === "Wait for preferred alternative" ? 6 : d === "Pass" ? 7 : 8;
    return w(a.decision) - w(b.decision) || b.tacticalFitScore - a.tacticalFitScore;
  });

  const rankMap = (arr: typeof raw) => new Map(arr.map((x, i) => [x.srNo, i + 1]));
  const fitR = rankMap(byFit), prefR = rankMap(byPref), setR = rankMap(bySet), valR = rankMap(byValue), dynR = rankMap(byDyn);
  // Nomination: only accelerated or recalled players the team can still afford, best fit first, cheaper reserve breaks ties.
  const nomR = rankMap(raw.filter((x) => (x.decision === "Nominate later" || x.decision === "Recall")).sort((a, b) => b.tacticalFitScore - a.tacticalFitScore || a.basePriceLakh - b.basePriceLakh));

  return byDyn.map((x) => ({
    ...x,
    tacticalFitRank: fitR.get(x.srNo)!,
    recruitmentPreferenceRank: prefR.get(x.srNo)!,
    setOpportunityRank: setR.get(x.srNo)!,
    valueRank: valR.get(x.srNo)!,
    dynamicAcquisitionRank: dynR.get(x.srNo)!,
    tacticalRank: x.universalRank,
    recruitmentRank: fitR.get(x.srNo)!,
    acquisitionPriority: dynR.get(x.srNo)!,
    nominationPriority: nomR.get(x.srNo) ?? null,
  }));
}
