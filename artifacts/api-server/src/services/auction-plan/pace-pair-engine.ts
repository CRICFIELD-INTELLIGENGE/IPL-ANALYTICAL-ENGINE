import { isRegularWindowLot } from "./auction-procedure";
// Complementary Pace-Pair Selection Engine (Section 5)
// Evaluates Route A (Indian Powerplay + Overseas Death) vs Route B (Indian Death + Overseas Powerplay)
// continuously against live auction state, partner budget, tactical master profiles, and market depth.

import type { RegistryPlayer } from "../auction-2027/registry";
import type { FranchiseStrategyProfile, PaceRouteConfig } from "./franchise-strategy";
import { available, ctx, marketOf, type State } from "./plan";
import { departmentPool } from "./mandate-pool";
import { NOT_RECOMMENDED } from "./not-recommended";

export interface PaceCandidateEval {
  srNo: number;
  name: string;
  set: string;
  setNo: number;
  overseas: boolean;
  bowlingArm: "left" | "right";
  reserveLakh: number;
  expectedLakh: number;
  p10Lakh: number;
  p90Lakh: number;
  baseFeasible: boolean;
  expectedAffordable: boolean;
  /** p90 (contested price) within the cap. */
  competitiveAffordable: boolean;
  ppQuality: number;
  midCoverage: number;
  deathReliability: number;
  chepaukSuitability: number;
  battingDepthBonus: number;
  fitnessRisk: "low" | "moderate" | "high";
  window: "regular" | "accelerated";
  overallScore: number;
  notes: string;
}

export interface ComplementaryPair {
  route: "route_a" | "route_b";
  indian: PaceCandidateEval;
  overseas: PaceCandidateEval;
  combinedExpectedLakh: number;
  combinedReserveLakh: number;
  combinedCompetitiveLakh: number;
  /** Kept for callers: same as reserveAffordable. */
  fitsBudget: boolean;
  /** Three separate tests: both at reserve, both at expected price, both at contested (p90) price. */
  reserveAffordable: boolean;
  expectedAffordable: boolean;
  competitiveAffordable: boolean;
  varietyBonus: number; // left + right arm mix
  pairScore: number;
  explanation: string;
}

export interface RouteEvaluation {
  id: "route_a" | "route_b";
  label: string;
  score: number;
  indianPool: PaceCandidateEval[];
  overseasPool: PaceCandidateEval[];
  affordablePartners: PaceCandidateEval[];
  marketDepth: number;
  summary: string;
}

export interface PacePairAnalysis {
  activeRoute: "route_a" | "route_b" | "both_open";
  recommendedRoute: "route_a" | "route_b";
  acquiredPacers: { srNo: number; name: string; overseas: boolean; priceLakh: number; role: string }[];
  remainingPaceBudgetLakh: number;
  partnerBudgetLakh: number;
  routeA: RouteEvaluation;
  routeB: RouteEvaluation;
  feasiblePairs: ComplementaryPair[];
}

const FITNESS_WATCH = new Set(["Matheesha Pathirana", "Spencer Johnson", "Anrich Nortje", "Shivam Mavi", "Kuldeep Sen", "Will O'Rourke"]);
const CHEPAUK_VARIATION = /cutter|slower|knuckle|yorker|variation|swing/i;

function phaseScore(p: RegistryPlayer, phase: "pp" | "mid" | "death"): number {
  const tac = p.tactical;
  const phases = p.role?.phases ?? [];
  const ph = phases.find((x) => (phase === "pp" ? /powerplay|pp/i : phase === "mid" ? /mid/i : /death/i).test(x.phase));
  let base = tac?.primaryBowlPhases.includes(phase) ? 72 : tac?.altBowlPhases.includes(phase) ? 54 : 32;
  if (ph?.bowling && ph.bowling.balls >= 24) {
    const econDiff = ph.bowling.leagueEconomy - ph.bowling.economy;
    const wktRate = (ph.bowling.wickets / ph.bowling.balls) * 24;
    base += Math.max(-15, Math.min(20, econDiff * 5 + wktRate * 4));
  }
  return Math.round(Math.max(15, Math.min(98, base)));
}

function evaluateCandidate(
  p: RegistryPlayer,
  targetPhase: "pp" | "death",
  budgetCapLakh: number,
  regularMaxLot: number,
  isSeeded: boolean,
): PaceCandidateEval {
  const mk = marketOf(p);
  const tac = p.tactical;
  const arm: "left" | "right" = /left/i.test(p.bowlingStyle ?? "") ? "left" : "right";
  const ppQ = phaseScore(p, "pp");
  const midC = phaseScore(p, "mid");
  const deathR = phaseScore(p, "death");
  const skillText = [...(tac?.tacticalSkillset ?? []), tac?.scoutingStrengths ?? ""].join(" ");
  const chepauk = CHEPAUK_VARIATION.test(skillText) ? 78 : 60;
  const batBonus = (tac?.primaryBatPositions.some((s) => /7|8/.test(s)) || /batting/i.test(tac?.secondarySkill ?? "")) ? 10 : 0;
  const fitnessRisk: PaceCandidateEval["fitnessRisk"] = FITNESS_WATCH.has(p.displayName) ? "high" : (p.age ?? 25) >= 35 ? "moderate" : "low";

  const primaryPhaseScore = targetPhase === "pp" ? ppQ : deathR;
  const overall = Math.round(
    primaryPhaseScore * 0.45 +
    midC * 0.15 +
    (targetPhase === "pp" ? deathR : ppQ) * 0.15 +
    chepauk * 0.15 +
    batBonus * 0.6 +
    (isSeeded ? 6 : 0) -
    (fitnessRisk === "high" ? 6 : 0),
  );

  return {
    srNo: p.listSrNo,
    name: p.displayName,
    set: p.setCode,
    setNo: p.setNo,
    overseas: p.overseas,
    bowlingArm: arm,
    reserveLakh: p.reservePriceLakh,
    expectedLakh: mk.p50,
    p10Lakh: mk.p10,
    p90Lakh: mk.p90,
    baseFeasible: p.reservePriceLakh <= budgetCapLakh,
    expectedAffordable: mk.p50 <= budgetCapLakh,
    competitiveAffordable: mk.p90 <= budgetCapLakh,
    ppQuality: ppQ,
    midCoverage: midC,
    deathReliability: deathR,
    chepaukSuitability: chepauk,
    battingDepthBonus: batBonus,
    fitnessRisk,
    window: isRegularWindowLot(p.listSrNo, regularMaxLot) ? "regular" : "accelerated",
    overallScore: overall,
    notes: tac?.tacticalSkillset.slice(0, 2).join("; ") || p.bowlingStyle || "Pace option",
  };
}

export function evaluatePacePairs(
  strategy: FranchiseStrategyProfile,
  st: State,
  remainingPaceBudgetLakh: number,
  partnerBudgetLakh: number,
): PacePairAnalysis | null {
  if (!strategy.paceRoutes) return null;
  const c = ctx();
  const ts = st.teams[strategy.team];
  const [routeACfg, routeBCfg] = strategy.paceRoutes;

  // Order comes from the approved boards (the department pool); the phase score only separates players off them.
  const order = new Map(departmentPool(strategy.team, st, "pace_pair", "Complementary frontline pace pair", "P0").pool.map((e, i) => [e.srNo, i]));
  const pos = (sr: number) => order.get(sr) ?? 999;

  // Identify pace bowlers already acquired by this franchise in confirmed/scenario state
  const acquiredPacers = ts.bought
    .map((b) => ({ b, p: c.bySr.get(b.srNo)! }))
    .filter(({ p }) => p && (p.specialism === "BOWLER" || p.specialism === "ALL-ROUNDER") && /fast|medium/i.test(p.bowlingStyle ?? ""))
    .map(({ b, p }) => {
      const pp = phaseScore(p, "pp");
      const death = phaseScore(p, "death");
      const role = p.displayName === "Trent Boult" ? "OS Powerplay"
        : p.displayName === "Deepak Chahar" ? "Indian Powerplay"
        : p.displayName === "Avesh Khan" ? "Indian Death"
        : p.overseas ? (death >= pp ? "OS Death" : "OS Powerplay")
        : (pp >= death ? "Indian Powerplay" : "Indian Death");
      return { srNo: p.listSrNo, name: p.displayName, overseas: p.overseas, priceLakh: b.priceLakh, role };
    });

  // Determine which route is active based on acquired pacers
  let activeRoute: PacePairAnalysis["activeRoute"] = "both_open";
  const hasIndPP = acquiredPacers.some((x) => !x.overseas && x.role === "Indian Powerplay");
  const hasIndDeath = acquiredPacers.some((x) => !x.overseas && x.role === "Indian Death");
  const hasOsPP = acquiredPacers.some((x) => x.overseas && x.role === "OS Powerplay");
  const hasOsDeath = acquiredPacers.some((x) => x.overseas && x.role === "OS Death");

  if (hasIndPP || hasOsDeath) activeRoute = "route_a";
  else if (hasIndDeath || hasOsPP) activeRoute = "route_b";

  const buildRoute = (cfg: PaceRouteConfig): RouteEvaluation => {
    const indNames = new Set(cfg.indianCandidates.map((n) => n.toLowerCase()));
    const osNames = new Set(cfg.overseasCandidates.map((n) => n.toLowerCase()));
    const isPaceEligible = (p: RegistryPlayer) =>
      available(st, p.listSrNo) &&
      !NOT_RECOMMENDED.has(p.listSrNo) &&
      !p.tactical?.identitySafeguard.quarantined &&
      !p.tactical?.excludeFromBowlingPools &&
      /fast|medium/i.test(p.bowlingStyle ?? "") &&
      (p.specialism === "BOWLER" || p.tactical?.arOrientation === "bowling-first");

    const indPool = c.players
      .filter((p) => !p.overseas && isPaceEligible(p) && (indNames.has(p.displayName.toLowerCase()) || p.tactical?.primaryBowlPhases.includes(cfg.indianPhase)))
      .map((p) => evaluateCandidate(p, cfg.indianPhase, acquiredPacers.length ? partnerBudgetLakh : remainingPaceBudgetLakh, strategy.regularWindowMaxLot, indNames.has(p.displayName.toLowerCase())))
      .sort((a, b) => Number(b.baseFeasible) - Number(a.baseFeasible) || pos(a.srNo) - pos(b.srNo) || b.overallScore - a.overallScore)
      .slice(0, 12);

    const osPool = ts.overseasSlots > 0
      ? c.players
          .filter((p) => p.overseas && isPaceEligible(p) && (osNames.has(p.displayName.toLowerCase()) || p.tactical?.primaryBowlPhases.includes(cfg.overseasPhase)))
          .map((p) => evaluateCandidate(p, cfg.overseasPhase, acquiredPacers.length ? partnerBudgetLakh : remainingPaceBudgetLakh, strategy.regularWindowMaxLot, osNames.has(p.displayName.toLowerCase())))
          .sort((a, b) => Number(b.baseFeasible) - Number(a.baseFeasible) || pos(a.srNo) - pos(b.srNo) || b.overallScore - a.overallScore)
          .slice(0, 15)
      : [];

    const affordablePartners = (acquiredPacers.some((x) => !x.overseas) ? osPool : acquiredPacers.some((x) => x.overseas) ? indPool : [...indPool, ...osPool])
      .filter((x) => x.baseFeasible);

    const bestInd = indPool[0]?.overallScore ?? 0;
    const bestOs = osPool.find((x) => x.baseFeasible)?.overallScore ?? osPool[0]?.overallScore ?? 0;
    const depth = indPool.filter((x) => x.baseFeasible).length + osPool.filter((x) => x.baseFeasible).length;
    const score = Math.round(bestInd * 0.45 + bestOs * 0.45 + Math.min(10, depth));

    return {
      id: cfg.id,
      label: cfg.label,
      score,
      indianPool: indPool,
      overseasPool: osPool,
      affordablePartners,
      marketDepth: depth,
      summary: `${indPool.filter((x) => x.baseFeasible).length} Indian ${cfg.indianPhase.toUpperCase()} & ${osPool.filter((x) => x.baseFeasible).length} OS ${cfg.overseasPhase.toUpperCase()} options feasible within ₹${(partnerBudgetLakh / 100).toFixed(2)} Cr partner cap.`,
    };
  };

  const routeA = buildRoute(routeACfg);
  const routeB = buildRoute(routeBCfg);

  const pairs: ComplementaryPair[] = [];
  const addPairs = (r: RouteEvaluation) => {
    for (const ind of r.indianPool.slice(0, 5)) {
      for (const os of r.overseasPool.slice(0, 6)) {
        const combinedExp = ind.expectedLakh + os.expectedLakh;
        const combinedRes = ind.reserveLakh + os.reserveLakh;
        const combinedComp = ind.p90Lakh + os.p90Lakh;
        const fitsBudget = combinedRes <= remainingPaceBudgetLakh && (acquiredPacers.length === 0 || (os.baseFeasible && ind.baseFeasible));
        const expectedAffordable = fitsBudget && combinedExp <= remainingPaceBudgetLakh;
        const competitiveAffordable = expectedAffordable && combinedComp <= remainingPaceBudgetLakh;
        const afford = competitiveAffordable ? "Affordable even if contested." : expectedAffordable ? "Affordable at expected prices, not if contested." : fitsBudget ? "Affordable only near reserve prices." : "Over budget even at reserve.";
        const varietyBonus = ind.bowlingArm !== os.bowlingArm ? 8 : 0;
        const pairScore = Math.round((ind.overallScore + os.overallScore) / 2 + varietyBonus + (combinedExp <= remainingPaceBudgetLakh ? 6 : -8));
        pairs.push({
          route: r.id,
          indian: ind,
          overseas: os,
          combinedExpectedLakh: combinedExp,
          combinedReserveLakh: combinedRes,
          combinedCompetitiveLakh: combinedComp,
          fitsBudget,
          reserveAffordable: fitsBudget,
          expectedAffordable,
          competitiveAffordable,
          varietyBonus,
          pairScore,
          explanation: `${ind.name} (${ind.bowlingArm}-arm, ₹${(ind.expectedLakh / 100).toFixed(2)} Cr) + ${os.name} (${os.bowlingArm}-arm, ₹${(os.expectedLakh / 100).toFixed(2)} Cr)${varietyBonus ? " — left/right-arm variety" : ""}. ${afford}`,
        });
      }
    }
  };
  if (activeRoute !== "route_b") addPairs(routeA);
  if (activeRoute !== "route_a") addPairs(routeB);
  const seen = new Set<string>();
  for (let i = pairs.length - 1; i >= 0; i--) { const k = `${pairs[i]!.indian.srNo}-${pairs[i]!.overseas.srNo}`; if (seen.has(k)) pairs.splice(i, 1); else seen.add(k); }
  const tier = (x: ComplementaryPair) => Number(x.reserveAffordable) + Number(x.expectedAffordable) + Number(x.competitiveAffordable);
  const rank = (x: ComplementaryPair) => pos(x.indian.srNo) + pos(x.overseas.srNo);
  pairs.sort((a, b) => tier(b) - tier(a) || rank(a) - rank(b) || b.pairScore - a.pairScore);

  const recommendedRoute: "route_a" | "route_b" =
    activeRoute === "route_a" ? "route_a"
    : activeRoute === "route_b" ? "route_b"
    : routeA.score >= routeB.score ? "route_a" : "route_b";

  return {
    activeRoute,
    recommendedRoute,
    acquiredPacers,
    remainingPaceBudgetLakh,
    partnerBudgetLakh,
    routeA,
    routeB,
    feasiblePairs: pairs.slice(0, 12),
  };
}
