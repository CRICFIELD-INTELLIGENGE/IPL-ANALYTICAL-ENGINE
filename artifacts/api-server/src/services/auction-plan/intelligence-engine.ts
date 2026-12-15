// Central Auction Intelligence Engine
// Single source of derived auction intelligence for every Auction Nexus module and public Auction Pulse.
// Strictly separates static research (registry, approved role rankings, franchise strategies) from
// dynamic event-driven state (available players, purses, slots, mandates, competition, live prices).

import {
  available,
  buildState,
  ctx,
  marketAt,
  TEAMS,
  type AuctionEvent,
  type BaselineContingencies,
  type State,
  type Team,
} from "./plan";
import {
  buildStateVersionMeta,
  classifyTenTeamCompetition,
  priceLabCollectiveProfile,
  rankFranchiseCandidates,
  type SharedStateVersionMeta,
} from "./collective-intel";
import { buildWarRoomState } from "./war-room-engine";
import { evaluateWithdrawal } from "./withdrawal-engine";
import { matchTacticalCandidates, type TacticalMatchQuery, type TacticalMatchResult } from "./tactical-matcher";
import { loadOfficialAuctionState } from "./official-state";
import { AUCTION_PROCEDURE } from "./auction-procedure";

export type EngineMode = "official" | "scenario";

export interface EngineContext {
  mode: EngineMode;
  state: State;
  meta: SharedStateVersionMeta;
}

export function createEngineContext(
  mode: EngineMode,
  scenarioEvents: AuctionEvent[] = [],
  contingencies?: BaselineContingencies,
): EngineContext {
  // Official mode NEVER accepts simulated or scenario events.
  const effectiveEvents = mode === "official" ? [] : scenarioEvents;
  const state = buildState(effectiveEvents, contingencies);
  const meta = buildStateVersionMeta(state);
  return { mode, state, meta };
}

export function queryTacticalMatches(
  engine: EngineContext,
  query: TacticalMatchQuery,
): { stateMeta: SharedStateVersionMeta; mode: EngineMode; results: TacticalMatchResult[] } {
  return {
    stateMeta: engine.meta,
    mode: engine.mode,
    results: matchTacticalCandidates(engine.state, query),
  };
}

export interface PulseOnBlockIntel {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  country: string;
  overseas: boolean;
  role: string;
  basePriceLakh: number;
  status: "on-block" | "sold" | "unsold" | "withdrawn" | "deferred" | "not_presented";
  currentBidLakh: number | null;
  currentBidder: Team | null;
  expectedRangeLakh: [number, number];
  expectedMedianLakh: number;
  competitionIntensity: "High" | "Moderate" | "Low" | "Minimal";
  likelyBidders: {
    team: Team;
    classification: string;
    demandLevel: string;
    strategicCeilingLakh: number;
    reason: string;
  }[];
  keyReasons: string[];
}

export interface PulsePostSaleIntel {
  srNo: number;
  name: string;
  setCode: string;
  team: Team;
  priceLakh: number;
  expectedMedianLakh: number;
  expectedRangeLakh: [number, number];
  priceDeltaLakh: number;
  assessment: "Value Buy" | "Fair Market" | "Strategic Premium" | "Above Projection";
  mandateFulfilled: string | null;
  teamPurseAfterLakh: number;
  teamSlotsAfter: number;
  affectedRivals: {
    team: Team;
    nextBestAlternative: { srNo: number; name: string; setCode: string; expectedMarketLakh: number } | null;
  }[];
}

export interface PulseFranchiseIntel {
  team: Team;
  startingPurseLakh: number;
  spentLakh: number;
  remainingPurseLakh: number;
  acquiredCount: number;
  remainingSlots: number;
  remainingOverseasSlots: number;
  fulfilledRoles: string[];
  unresolvedRoles: string[];
  activeRouteLabel: string;
  nextRelevantSet: string | null;
  recruitmentDirection: string;
  acceleratedOutlook: string;
  topNextTargets: {
    srNo: number;
    name: string;
    setCode: string;
    expectedMarketLakh: number;
    strategicCeilingLakh: number;
    decision: string;
  }[];
}

export interface PulseMarketIntel {
  roleDemand: {
    role: string;
    availableCount: number;
    openMandatesAcrossLeague: number;
    scarcityLevel: "Critical" | "Tight" | "Balanced" | "Deep";
  }[];
  mostContestedUpcoming: {
    srNo: number;
    name: string;
    setCode: string;
    setNo: number;
    expectedRangeLakh: [number, number];
    expectedMedianLakh: number;
    biddersCount: number;
    topBidders: Team[];
    competitionIntensity: string;
  }[];
}

export function buildPulseIntelligence() {
  const engine = createEngineContext("official");
  const st = engine.state;
  const c = ctx();
  const official = loadOfficialAuctionState();

  // 1. On-block or latest active lot intelligence
  let onBlockIntel: PulseOnBlockIntel | null = null;
  const focusSrNo =
    st.onBlock?.srNo ??
    [...st.events].reverse().find((e): e is AuctionEvent & { srNo: number; seq: number; source: "official" | "scenario" } => "srNo" in e)?.srNo ??
    null;

  if (focusSrNo != null) {
    const p = c.bySr.get(focusSrNo);
    if (p) {
      const profile = priceLabCollectiveProfile(st, focusSrNo);
      const comp = classifyTenTeamCompetition(st, focusSrNo);
      const likelyBidders = comp
        .filter((b) => b.demandLevel === "active_bidding" || b.demandLevel === "feasible_bidding" || b.demandLevel === "genuine_priority")
        .sort((a, b) => b.strategicCeilingLakh - a.strategicCeilingLakh)
        .slice(0, 4)
        .map((b) => ({
          team: b.team,
          classification: b.classification,
          demandLevel: b.demandLevel,
          strategicCeilingLakh: b.strategicCeilingLakh,
          reason: b.reason,
        }));
      const lotStatus = st.onBlock?.srNo === focusSrNo ? "on-block" : (st.status.get(focusSrNo) ?? "not_presented");
      onBlockIntel = {
        srNo: p.listSrNo,
        name: p.displayName,
        setCode: p.setCode,
        setNo: p.setNo,
        country: p.country,
        overseas: p.overseas,
        role: p.tactical?.primarySkill ?? p.specialism,
        basePriceLakh: p.reservePriceLakh,
        status: lotStatus,
        currentBidLakh: st.onBlock?.srNo === focusSrNo ? st.onBlock.currentBidLakh : null,
        currentBidder: st.onBlock?.srNo === focusSrNo ? st.onBlock.currentBidder : null,
        expectedRangeLakh: profile?.expectedRangeLakh ?? [p.reservePriceLakh, p.reservePriceLakh],
        expectedMedianLakh: profile?.centralEstimateLakh ?? p.reservePriceLakh,
        competitionIntensity: profile?.competitionIntensity ?? "Low",
        likelyBidders,
        keyReasons: profile?.principalFactors.slice(0, 3) ?? [],
      };
    }
  }

  // 2. Post-sale intelligence for most recent confirmed sales
  const soldEvents = st.events.filter((e): e is Extract<AuctionEvent, { type: "sold" }> & { seq: number; source: "official" | "scenario" } => e.type === "sold");
  const postSaleIntel: PulsePostSaleIntel[] = soldEvents
    .slice(-5)
    .reverse()
    .map((sale) => {
      const p = c.bySr.get(sale.srNo)!;
      const mk = marketAt(st, p);
      const delta = sale.priceLakh - mk.p50;
      const assessment: PulsePostSaleIntel["assessment"] =
        sale.priceLakh <= mk.p10
          ? "Value Buy"
          : sale.priceLakh <= mk.p50 * 1.1
            ? "Fair Market"
            : sale.priceLakh <= mk.p90
              ? "Strategic Premium"
              : "Above Projection";
      const ts = st.teams[sale.team];
      const boughtEntry = ts.bought.find((b) => b.srNo === sale.srNo);
      const mandate = boughtEntry?.mandateId ? (c.reqs.get(sale.team) ?? []).find((r) => r.mandateId === boughtEntry.mandateId) : null;

      // Which rivals had open mandates matching this player and what is their next-best alternative?
      const affectedRivals = TEAMS.filter((t) => t !== sale.team && st.teams[t].slots > 0)
        .filter((t) =>
          (c.reqs.get(t) ?? []).some(
            (q) => ts.filled[q.mandateId] == null && (c.suit.get(q.mandateId)?.get(sale.srNo)?.score ?? 0) >= 55,
          ),
        )
        .slice(0, 3)
        .map((rivalTeam) => {
          const nextCands = rankFranchiseCandidates(rivalTeam, st);
          const next = nextCands[0] ?? null;
          return {
            team: rivalTeam,
            nextBestAlternative: next
              ? {
                  srNo: next.srNo,
                  name: next.name,
                  setCode: next.setCode,
                  expectedMarketLakh: next.expectedMarketLakh,
                }
              : null,
          };
        });

      return {
        srNo: sale.srNo,
        name: p.displayName,
        setCode: p.setCode,
        team: sale.team,
        priceLakh: sale.priceLakh,
        expectedMedianLakh: mk.p50,
        expectedRangeLakh: [mk.p10, mk.p90],
        priceDeltaLakh: delta,
        assessment,
        mandateFulfilled: mandate ? `${mandate.priority} ${mandate.role}` : null,
        teamPurseAfterLakh: ts.purse,
        teamSlotsAfter: ts.slots,
        affectedRivals,
      };
    });

  // 3. Franchise-by-franchise intelligence
  const franchiseIntel: PulseFranchiseIntel[] = TEAMS.map((team) => {
    const ts = st.teams[team];
    const reqs = c.reqs.get(team) ?? [];
    const fulfilledRoles = reqs.filter((r) => ts.filled[r.mandateId] != null).map((r) => r.role);
    const openReqs = reqs.filter((r) => ts.filled[r.mandateId] == null);
    const unresolvedRoles = openReqs.map((r) => `${r.priority} ${r.role}`);
    const spentLakh = ts.bought.reduce((a, b) => a + b.priceLakh, 0);
    const topTargets = rankFranchiseCandidates(team, st).slice(0, 3);
    const nextRelevantSet = topTargets[0]?.setCode ?? null;
    const wr = buildWarRoomState(team, st);
    const accCount = wr.nominations.reduce((s, n) => s + n.assignedRequests, 0);

    return {
      team,
      startingPurseLakh: ts.purse + spentLakh,
      spentLakh,
      remainingPurseLakh: ts.purse,
      acquiredCount: ts.bought.length,
      remainingSlots: ts.slots,
      remainingOverseasSlots: ts.overseasSlots,
      fulfilledRoles,
      unresolvedRoles,
      activeRouteLabel: wr.budget.activeRouteLabel,
      nextRelevantSet,
      recruitmentDirection: openReqs[0]
        ? `Prioritising ${openReqs[0].priority} ${openReqs[0].role}${nextRelevantSet ? ` (next window: ${nextRelevantSet})` : ""}`
        : "Core mandates covered; opportunistic depth & value hunting",
      acceleratedOutlook:
        st.phase === "accelerated"
          ? `${accCount} active accelerated nomination priorities`
          : accCount > 0
            ? `${accCount} fallback targets queued if regular-window roles stay open`
            : "No accelerated nominations required at current coverage",
      topNextTargets: topTargets.map((t) => ({
        srNo: t.srNo,
        name: t.name,
        setCode: t.setCode,
        expectedMarketLakh: t.expectedMarketLakh,
        strategicCeilingLakh: t.strategicCeilingLakh,
        decision: t.decision,
      })),
    };
  });

  // 4. Live Market Intelligence (scarcity & contested upcoming players)
  const deptBuckets: { role: string; match: (p: ReturnType<typeof ctx>["players"][number]) => boolean; mandateMatch: (role: string) => boolean }[] = [
    { role: "Opener", match: (p) => /open/i.test(p.tactical?.primarySkill ?? "") || (p.tactical?.primaryBatPositions ?? []).some((s) => s === "1" || s === "2"), mandateMatch: (r) => /open/i.test(r) },
    { role: "Middle Order", match: (p) => /middle/i.test(p.tactical?.primarySkill ?? "") || (p.tactical?.primaryBatPositions ?? []).some((s) => s === "4" || s === "5"), mandateMatch: (r) => /middle|no\.?4|no\.?5/i.test(r) },
    { role: "Finisher", match: (p) => /finish/i.test(p.tactical?.primarySkill ?? "") || (p.tactical?.primaryBatPositions ?? []).some((s) => s === "6" || s === "7"), mandateMatch: (r) => /finish/i.test(r) },
    { role: "Wicketkeeper", match: (p) => /keep|wk/i.test(p.specialism) || p.tactical?.wicketkeeping === "Wicketkeeper", mandateMatch: (r) => /keep|wk/i.test(r) },
    { role: "Powerplay Pace", match: (p) => (p.tactical?.primaryBowlPhases ?? []).includes("pp") && /pace|fast|seam/i.test(p.bowlingStyle ?? ""), mandateMatch: (r) => /powerplay|pace|seamer/i.test(r) },
    { role: "Death Pace", match: (p) => (p.tactical?.primaryBowlPhases ?? []).includes("death") && /pace|fast|seam/i.test(p.bowlingStyle ?? ""), mandateMatch: (r) => /death|pace|seamer/i.test(r) },
    { role: "Spin", match: (p) => /spin|break|orthodox|chinaman/i.test(p.bowlingStyle ?? ""), mandateMatch: (r) => /spin/i.test(r) },
  ];

  const roleDemand: PulseMarketIntel["roleDemand"] = deptBuckets.map((b) => {
    const avail = c.players.filter((p) => available(st, p.listSrNo) && !p.tactical?.identitySafeguard.quarantined && b.match(p)).length;
    let openMandates = 0;
    for (const t of TEAMS) {
      for (const req of c.reqs.get(t) ?? []) {
        if (st.teams[t].filled[req.mandateId] == null && b.mandateMatch(req.role)) openMandates++;
      }
    }
    const ratio = openMandates === 0 ? 10 : avail / openMandates;
    const scarcityLevel = ratio <= 1.2 ? "Critical" : ratio <= 2.2 ? "Tight" : ratio <= 4 ? "Balanced" : "Deep";
    return { role: b.role, availableCount: avail, openMandatesAcrossLeague: openMandates, scarcityLevel };
  });

  const mostContestedUpcoming = c.players
    .filter((p) => available(st, p.listSrNo) && !p.tactical?.identitySafeguard.quarantined && p.setNo <= AUCTION_PROCEDURE.regularThroughSet)
    .slice(0, 90)
    .map((p) => {
      const comp = classifyTenTeamCompetition(st, p.listSrNo);
      const active = comp.filter((b) => b.demandLevel === "active_bidding" || b.demandLevel === "feasible_bidding");
      const mk = marketAt(st, p);
      return {
        srNo: p.listSrNo,
        name: p.displayName,
        setCode: p.setCode,
        setNo: p.setNo,
        expectedRangeLakh: [mk.p10, mk.p90] as [number, number],
        expectedMedianLakh: mk.p50,
        biddersCount: active.length,
        topBidders: active.slice(0, 4).map((b) => b.team),
        competitionIntensity: active.length >= 4 ? "High" : active.length >= 2 ? "Moderate" : "Low",
      };
    })
    .filter((x) => x.biddersCount > 0)
    .sort((a, b) => b.biddersCount - a.biddersCount || b.expectedMedianLakh - a.expectedMedianLakh)
    .slice(0, 6);

  return {
    mode: engine.mode,
    stateMeta: engine.meta,
    auctionStarted: official.auctionStarted,
    auctionCompleted: official.auctionCompleted,
    lastConfirmedUpdate: official.lastConfirmedUpdate,
    onBlockIntel,
    postSaleIntel,
    franchiseIntel,
    marketIntel: {
      roleDemand,
      mostContestedUpcoming,
    },
    recentLog: official.recentLog.slice(0, 15),
  };
}

export function evaluateLiveDecision(st: State, team: Team, srNo: number, currentBidLakh?: number) {
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) return null;
  const bid = currentBidLakh && currentBidLakh > 0 ? currentBidLakh : p.reservePriceLakh;
  const withdrawal = evaluateWithdrawal(team, st, srNo, bid);
  const profile = priceLabCollectiveProfile(st, srNo);
  const candidates = rankFranchiseCandidates(team, st);
  const selfCand = candidates.find((x) => x.srNo === srNo) ?? null;
  const alternatives = candidates.filter((x) => x.srNo !== srNo).slice(0, 4);
  return {
    srNo,
    team,
    bidLakh: bid,
    recommendation: withdrawal.recommendedAction,
    maxBidLakh: withdrawal.recommendedWithdrawalThresholdLakh,
    explanation: withdrawal.explanation,
    revisedRecruitmentRoute: withdrawal.revisedRecruitmentRoute,
    marketProfile: profile,
    candidateRank: selfCand,
    alternatives,
  };
}
