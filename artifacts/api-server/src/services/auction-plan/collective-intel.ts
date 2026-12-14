// Collective 10-Franchise Competition, Price Lab Calibration & Shared State Versioning (Phases 6, 8, 9, 15).
// Evaluates all 10 franchises simultaneously using the shared event-sourced State and baseline contingencies.
import { getTacticalMasterVersion } from "../auction-2027/tactical-master";
import { getPlayerV10Profile, getV10Meta } from "../auction-2027/v10-rankings";
import { available, ctx, marketOf, TEAMS, type State, type Team } from "./plan";
import { getFranchiseStrategy } from "./franchise-strategy";

export type BidderClassification =
  | "primary_bidder"
  | "strong_secondary"
  | "conditional"
  | "opportunistic"
  | "unlikely"
  | "structurally_eliminated"
  | "financially_eliminated"
  | "overseas_eliminated";

export interface FranchiseCompetitionEntry {
  team: Team;
  classification: BidderClassification;
  department: string | null;
  suitabilityScore: number;
  remainingPurseLakh: number;
  remainingSlots: number;
  remainingOverseasSlots: number;
  willingnessToPayLakh: number;
  maxFeasibleBidLakh: number;
  acquisitionProbability: number;
  reason: string;
}

export interface PriceLabCollectiveProfile {
  srNo: number;
  name: string;
  basePriceLakh: number;
  universalValuationLakh: number;
  expectedRangeLakh: [number, number];
  centralEstimateLakh: number;
  presentationProbability: number;
  conditionalSaleProbability: number;
  overallSaleProbability: number;
  probabilityBasis: "scenario_based_estimate";
  bidders: FranchiseCompetitionEntry[];
}

export interface SharedStateVersionMeta {
  stateVersion: string;
  baselineVersion: string;
  tacticalMasterVersion: string;
  v10Version: string;
  latestEventSeq: number;
  activePoolCount: number;
  totals: State["baseline"]["totals"];
}

export function buildStateVersionMeta(st: State): SharedStateVersionMeta {
  return {
    stateVersion: `${st.version}|ev:${st.events.length}|${st.phase}`,
    baselineVersion: st.baseline.version,
    tacticalMasterVersion: getTacticalMasterVersion(),
    v10Version: getV10Meta().version,
    latestEventSeq: st.events.length,
    activePoolCount: st.baseline.activePoolCount,
    totals: st.baseline.totals,
  };
}

export function classifyTenTeamCompetition(st: State, srNo: number): FranchiseCompetitionEntry[] {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) return [];
  const mk = marketOf(p);
  const isAvail = available(st, srNo) && !p.tactical?.identitySafeguard.quarantined;

  const entries: FranchiseCompetitionEntry[] = TEAMS.map((team) => {
    const ts = st.teams[team];
    const strat = getFranchiseStrategy(team, st.baseline.contingencies);

    if (ts.slots <= 0) {
      return {
        team,
        classification: "structurally_eliminated",
        department: null,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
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
        department: null,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh: 0,
        acquisitionProbability: 0,
        reason: `${team} has exhausted its overseas slot capacity.`,
      };
    }

    const minOtherSlotsReserve = Math.max(0, (ts.slots - 1) * 30);
    const maxFeasibleBidLakh = Math.max(0, ts.purse - strat.unallocatedReserveLakh - minOtherSlotsReserve);

    if (!isAvail || maxFeasibleBidLakh < p.reservePriceLakh) {
      return {
        team,
        classification: "financially_eliminated",
        department: null,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh,
        acquisitionProbability: 0,
        reason: !isAvail
          ? `${p.displayName} is currently unavailable.`
          : `Max feasible bid ₹${(maxFeasibleBidLakh / 100).toFixed(2)} Cr is below reserve ₹${(p.reservePriceLakh / 100).toFixed(2)} Cr.`,
      };
    }

    const reqs = c.reqs.get(team) ?? [];
    const openReqs = reqs.filter((q) => ts.filled[q.mandateId] == null);
    let bestReq: { mandateId: string; role: string; priority: string; score: number } | null = null;
    for (const q of openReqs) {
      const s = c.suit.get(q.mandateId)?.get(srNo)?.score ?? 0;
      if (s >= 40 && (!bestReq || s > bestReq.score)) {
        bestReq = { mandateId: q.mandateId, role: q.role, priority: q.priority, score: s };
      }
    }

    if (!bestReq) {
      const anyFilledMatch = reqs.some((q) => ts.filled[q.mandateId] != null && (c.suit.get(q.mandateId)?.get(srNo)?.score ?? 0) >= 55);
      return {
        team,
        classification: anyFilledMatch ? "structurally_eliminated" : "unlikely",
        department: null,
        suitabilityScore: 0,
        remainingPurseLakh: ts.purse,
        remainingSlots: ts.slots,
        remainingOverseasSlots: ts.overseasSlots,
        willingnessToPayLakh: 0,
        maxFeasibleBidLakh,
        acquisitionProbability: 0,
        reason: anyFilledMatch
          ? `${team} already fulfilled this tactical department.`
          : `No open tactical mandate matched for ${team}.`,
      };
    }

    const capRule = strat.playerCapsLakh[p.displayName];
    const strategicCap = capRule ? Math.min(maxFeasibleBidLakh, capRule.maxLakh) : maxFeasibleBidLakh;
    const prioMult = bestReq.priority === "P0" ? 1.25 : bestReq.priority === "P1" ? 1.05 : 0.85;
    const rawWtp = Math.round(Math.max(p.reservePriceLakh, mk.p50 * prioMult * (bestReq.score / 75)));
    const willingnessToPayLakh = Math.min(strategicCap, rawWtp);

    let classification: BidderClassification = "unlikely";
    if (bestReq.priority === "P0" && bestReq.score >= 65 && willingnessToPayLakh >= mk.p50 * 0.9) {
      classification = "primary_bidder";
    } else if ((bestReq.priority === "P0" || bestReq.priority === "P1") && bestReq.score >= 55) {
      classification = "strong_secondary";
    } else if (bestReq.score >= 48) {
      classification = "conditional";
    } else {
      classification = "opportunistic";
    }

    return {
      team,
      classification,
      department: `${bestReq.mandateId}: ${bestReq.role}`,
      suitabilityScore: Math.round(bestReq.score),
      remainingPurseLakh: ts.purse,
      remainingSlots: ts.slots,
      remainingOverseasSlots: ts.overseasSlots,
      willingnessToPayLakh,
      maxFeasibleBidLakh,
      acquisitionProbability: 0,
      reason: `${classification.replace("_", " ")} for ${bestReq.role} (${bestReq.priority}, fit ${Math.round(bestReq.score)}).`,
    };
  });

  // Reconcile franchise acquisition probabilities with overall sale probability
  const active = entries.filter(
    (e) =>
      e.classification === "primary_bidder" ||
      e.classification === "strong_secondary" ||
      e.classification === "conditional" ||
      e.classification === "opportunistic",
  );
  const presProb = p.listSrNo <= 87 ? 0.98 : Math.min(0.9, 0.35 + active.length * 0.12);
  const condSaleProb = active.length === 0 ? 0 : Math.min(0.96, 0.45 + active.filter((x) => x.classification === "primary_bidder" || x.classification === "strong_secondary").length * 0.16);
  const overallSale = Number((presProb * condSaleProb).toFixed(3));

  const totalWeight = active.reduce((a, b) => a + b.suitabilityScore * (b.classification === "primary_bidder" ? 1.5 : 1), 0) || 1;
  for (const e of active) {
    const w = e.suitabilityScore * (e.classification === "primary_bidder" ? 1.5 : 1);
    e.acquisitionProbability = Number(((overallSale * w) / totalWeight).toFixed(3));
  }

  return entries;
}

export function priceLabCollectiveProfile(st: State, srNo: number): PriceLabCollectiveProfile | null {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) return null;
  const mk = marketOf(p);
  const bidders = classifyTenTeamCompetition(st, srNo);
  const active = bidders.filter(
    (b) => b.classification === "primary_bidder" || b.classification === "strong_secondary" || b.classification === "conditional",
  );
  const presProb = p.listSrNo <= 87 ? 0.98 : Math.min(0.9, 0.35 + active.length * 0.12);
  const v10Best = getPlayerV10Profile(p.listSrNo).bestRank;
  const condSaleProb = active.length === 0 ? 0 : Math.min(0.96, 0.45 + active.filter((b) => b.classification !== "conditional").length * 0.16 + (v10Best != null && v10Best <= 5 ? 0.06 : 0));
  const overallSale = Number((presProb * condSaleProb).toFixed(3));

  return {
    srNo: p.listSrNo,
    name: p.displayName,
    basePriceLakh: p.reservePriceLakh,
    universalValuationLakh: Math.round(mk.p50),
    expectedRangeLakh: [Math.round(Math.max(p.reservePriceLakh, mk.p10)), Math.round(Math.max(p.reservePriceLakh, mk.p90))],
    centralEstimateLakh: Math.round(Math.max(p.reservePriceLakh, mk.p50)),
    presentationProbability: Number(presProb.toFixed(3)),
    conditionalSaleProbability: Number(condSaleProb.toFixed(3)),
    overallSaleProbability: overallSale,
    probabilityBasis: "scenario_based_estimate",
    bidders,
  };
}
