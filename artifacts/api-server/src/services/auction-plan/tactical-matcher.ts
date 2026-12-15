// Shared Tactical Recruitment Matching Engine
// Single backend candidate retrieval & tactical filtering function used by:
// Live Room, Recruitment Navigator, Role Matrix, Strategy Playbook, AI Advisor, and Auction Pulse.
//
// Guarantees:
// 1. Hard franchise constraints (Indian/OS slots, squad slots, purse feasibility) are applied BEFORE ranking.
// 2. Approved Tactical Rank is preserved intact; Filtered Rank and Mandate-Fit Rank are returned separately.
// 3. Primary tactical role vs secondary/alternative capability are explicitly distinguished.

import { AUCTION_PROCEDURE } from "./auction-procedure";
import { getPlayerV10Profile, getV10Rank } from "../auction-2027/v10-rankings";
import { available, ctx, marketAt, TEAMS, type State, type Team } from "./plan";
import { classifyTenTeamCompetition } from "./collective-intel";
import type { RegistryPlayer } from "../auction-2027/registry";

export type TacticalTag =
  // Batting
  | "opener"
  | "no3"
  | "middle_order"
  | "no4"
  | "no5"
  | "finisher"
  | "no6"
  | "no7"
  | "left_handed"
  | "right_handed"
  | "wicketkeeper"
  | "specialist_batter"
  | "batting_all_rounder"
  | "spin_hitting"
  | "pace_hitting"
  // Bowling
  | "powerplay_pace"
  | "middle_pace"
  | "death_pace"
  | "left_arm_pace"
  | "right_arm_pace"
  | "leg_spin"
  | "off_spin"
  | "left_arm_orthodox"
  | "left_arm_wrist_spin"
  | "multi_phase_bowling"
  // All-rounders
  | "pace_all_rounder"
  | "spin_all_rounder"
  | "batting_first_ar"
  | "bowling_first_ar"
  | "balanced_ar";

export interface TacticalMatchQuery {
  tags?: TacticalTag[];
  matchMode?: "all" | "any";
  nationality?: "IND" | "OS" | "ASSOC" | "ALL";
  capped?: "Capped" | "Uncapped" | "ALL";
  minAge?: number;
  maxAge?: number;
  maxBaseLakh?: number;
  maxExpectedLakh?: number;
  withinTeamMaxBid?: boolean;
  team?: Team;
  mandateId?: string;
  openMandatesOnly?: boolean;
  availability?: "available" | "regular_upcoming" | "accelerated" | "recall_eligible" | "all";
  setNo?: number;
  fitMode?: "primary" | "secondary" | "all";
  evidenceQuality?: "record" | "profile" | "owner" | "all";
  search?: string;
  limit?: number;
  respectFranchiseConstraints?: boolean;
}

export interface TacticalMatchResult {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  country: string;
  overseas: boolean;
  cappedStatus: string;
  age: number | null;
  specialism: string;
  battingHand: string | null;
  bowlingStyle: string | null;
  reservePriceLakh: number;
  expectedMarketLakh: number;
  expectedRangeLakh: [number, number];
  availabilityStatus: "not_presented" | "sold" | "unsold" | "withdrawn" | "deferred";
  recallEligible: boolean;
  acceleratedEligible: boolean;
  /** Original approved tactical board rank (never overwritten by filtering). */
  approvedTacticalRank: number | null;
  approvedBoardKey: string | null;
  /** Sequential rank within the filtered result set (1 = best match). */
  filteredRank: number;
  /** Rank among currently available candidates in this filtered set. */
  availableCandidateRank: number | null;
  /** Mandate-fit score (0-100) for the selected franchise, if a team is given. */
  mandateFitScore: number | null;
  matchedMandateId: string | null;
  matchedMandateRole: string | null;
  fitTier: "primary" | "secondary" | "none";
  matchedTags: TacticalTag[];
  evidenceQuality: "record" | "profile" | "owner";
  competingTeams: { team: Team; demandLevel: string }[];
  maxFeasibleBidLakh: number | null;
}

function playerTags(p: RegistryPlayer): Set<TacticalTag> {
  const tags = new Set<TacticalTag>();
  const spec = (p.specialism || "").toLowerCase();
  const batHand = (p.battingHand || "").toLowerCase();
  const bowl = (p.bowlingStyle || "").toLowerCase();
  const t = p.tactical;

  if (batHand.includes("left") || batHand === "lhb") tags.add("left_handed");
  if (batHand.includes("right") || batHand === "rhb") tags.add("right_handed");

  if (spec.includes("wicket") || spec.includes("keeper") || t?.wicketkeeping === "Wicketkeeper" || t?.wicketkeeping === "Occasional keeping") {
    tags.add("wicketkeeper");
  }
  if (spec === "batter" || (spec.includes("batter") && !spec.includes("all"))) {
    tags.add("specialist_batter");
  }
  if (spec.includes("all-rounder") || spec.includes("allrounder")) {
    if (bowl.includes("fast") || bowl.includes("medium") || bowl.includes("seam")) tags.add("pace_all_rounder");
    if (bowl.includes("spin") || bowl.includes("break") || bowl.includes("orthodox") || bowl.includes("chinaman")) tags.add("spin_all_rounder");
  }

  // Tactical profile roles, batting positions, bowling phases & AR orientation
  const skills = [t?.primarySkill, t?.secondarySkill, ...(t?.tacticalSkillset ?? [])].filter(Boolean).map((r) => String(r).toLowerCase());
  const slots = [...(t?.primaryBatPositions ?? []), ...(t?.altBatPositions ?? [])].map((s) => String(s).toLowerCase());
  const phases = [...(t?.primaryBowlPhases ?? []), ...(t?.altBowlPhases ?? [])].map((ph) => ph.toLowerCase());
  const styles = [bowl, ...(t?.functionalBowlingStyles ?? []).map((s) => s.toLowerCase())].join(" ");

  if (skills.some((r) => r.includes("opener")) || slots.some((s) => s === "1" || s === "2" || s.includes("open"))) tags.add("opener");
  if (skills.some((r) => r.includes("top") || r.includes("no.3") || r.includes("#3")) || slots.includes("3")) tags.add("no3");
  if (skills.some((r) => r.includes("middle")) || slots.some((s) => s === "4" || s === "5" || s.includes("mid"))) tags.add("middle_order");
  if (slots.includes("4")) tags.add("no4");
  if (slots.includes("5")) tags.add("no5");
  if (skills.some((r) => r.includes("finish")) || slots.some((s) => s === "6" || s === "7" || s.includes("finish"))) tags.add("finisher");
  if (slots.includes("6")) tags.add("no6");
  if (slots.includes("7")) tags.add("no7");

  if (t?.arOrientation === "batting-first" || skills.some((r) => r.includes("batting all-rounder"))) {
    tags.add("batting_all_rounder");
    tags.add("batting_first_ar");
  }
  if (t?.arOrientation === "bowling-first" || skills.some((r) => r.includes("bowling all-rounder"))) {
    tags.add("bowling_first_ar");
  }
  if (t?.arOrientation === "dual-skill" || skills.some((r) => r.includes("balanced all-rounder"))) {
    tags.add("balanced_ar");
  }

  const isPace = styles.includes("fast") || styles.includes("medium") || styles.includes("seam") || skills.some((r) => r.includes("pace"));
  if (isPace) {
    if (styles.includes("left")) tags.add("left_arm_pace");
    if (styles.includes("right")) tags.add("right_arm_pace");
    if (phases.includes("pp") || skills.some((r) => r.includes("powerplay"))) tags.add("powerplay_pace");
    if (phases.includes("mid") || skills.some((r) => r.includes("middle-overs pace"))) tags.add("middle_pace");
    if (phases.includes("death") || skills.some((r) => r.includes("death"))) tags.add("death_pace");
  }

  if (styles.includes("leg") && styles.includes("break")) tags.add("leg_spin");
  if (styles.includes("off") && styles.includes("break")) tags.add("off_spin");
  if (styles.includes("slow left-arm orthodox") || (styles.includes("left") && styles.includes("orthodox"))) tags.add("left_arm_orthodox");
  if (styles.includes("left-arm wrist") || styles.includes("chinaman")) tags.add("left_arm_wrist_spin");
  if (phases.length >= 2) tags.add("multi_phase_bowling");

  if (skills.some((s) => /spin[- ]?hit|vs spin/i.test(s))) tags.add("spin_hitting");
  if (skills.some((s) => /pace[- ]?hit|vs pace/i.test(s))) tags.add("pace_hitting");

  // Also infer from approved tactical board memberships
  const v10 = getPlayerV10Profile(p.listSrNo);
  for (const e of v10.memberships) {
    const bk = e.boardKey.toLowerCase();
    if (bk.startsWith("open-")) tags.add("opener");
    if (bk.startsWith("three-")) tags.add("no3");
    if (bk.startsWith("middle-")) tags.add("middle_order");
    if (bk.startsWith("finish-")) tags.add("finisher");
    if (bk.startsWith("pp-")) tags.add("powerplay_pace");
    if (bk.startsWith("midpace-")) tags.add("middle_pace");
    if (bk.startsWith("death-")) tags.add("death_pace");
    if (bk.startsWith("spin-")) tags.add("leg_spin");
    if (bk.startsWith("pbat-") || bk.startsWith("pbowl-")) tags.add("pace_all_rounder");
    if (bk.startsWith("sbat-") || bk.startsWith("sbowl-")) tags.add("spin_all_rounder");
  }

  return tags;
}

function evidenceOf(p: RegistryPlayer): "record" | "profile" | "owner" {
  if (p.form && p.coverage.status === "current") return "record";
  if (p.external || p.sourced) return "owner";
  return "profile";
}

export function matchTacticalCandidates(st: State, query: TacticalMatchQuery = {}): TacticalMatchResult[] {
  const c = ctx();
  const tags = query.tags ?? [];
  const matchMode = query.matchMode ?? "all";
  const respectConstraints = query.respectFranchiseConstraints !== false;
  const searchLower = query.search?.trim().toLowerCase() ?? "";

  const teamState = query.team ? st.teams[query.team] : null;
  const teamReqs = query.team ? (c.reqs.get(query.team) ?? []) : [];
  const openReqs = teamState ? teamReqs.filter((q) => teamState.filled[q.mandateId] == null) : [];
  const targetReqs = query.mandateId
    ? teamReqs.filter((q) => q.mandateId === query.mandateId)
    : query.openMandatesOnly
      ? openReqs
      : teamReqs;

  const matched: Omit<TacticalMatchResult, "filteredRank" | "availableCandidateRank">[] = [];

  for (const p of c.players) {
    if (p.tactical?.identitySafeguard.quarantined) continue;
    const status = st.status.get(p.listSrNo) ?? "not_presented";
    const isAvail = available(st, p.listSrNo);
    const recallEligible = status === "unsold" || status === "deferred";
    const acceleratedEligible = p.setNo > AUCTION_PROCEDURE.regularThroughSet || recallEligible;

    // Availability filter
    const availMode = query.availability ?? "available";
    if (availMode === "available" && !isAvail) continue;
    if (availMode === "regular_upcoming" && (status !== "not_presented" || p.setNo > AUCTION_PROCEDURE.regularThroughSet)) continue;
    if (availMode === "accelerated" && (!isAvail || !acceleratedEligible)) continue;
    if (availMode === "recall_eligible" && !recallEligible) continue;

    // Nationality & hard franchise overseas/slot constraints BEFORE ranking
    if (query.nationality === "IND" && p.overseas) continue;
    if (query.nationality === "OS" && !p.overseas) continue;
    if (query.nationality === "ASSOC" && (p.overseas === false || ["Australia", "England", "New Zealand", "South Africa", "West Indies", "Sri Lanka", "Bangladesh", "Afghanistan", "India"].includes(p.country))) continue;

    if (query.team && teamState && respectConstraints) {
      if (teamState.slots <= 0) continue;
      if (p.overseas && teamState.overseasSlots <= 0) continue;
      if (p.reservePriceLakh > teamState.purse) continue;
    }

    if (query.capped && query.capped !== "ALL" && p.cappedStatus !== query.capped) continue;
    if (query.minAge != null && (p.age == null || p.age < query.minAge)) continue;
    if (query.maxAge != null && (p.age == null || p.age > query.maxAge)) continue;
    if (query.maxBaseLakh != null && p.reservePriceLakh > query.maxBaseLakh) continue;
    if (query.setNo != null && p.setNo !== query.setNo) continue;
    if (searchLower && !p.displayName.toLowerCase().includes(searchLower) && !p.setCode.toLowerCase().includes(searchLower)) continue;

    const ev = evidenceOf(p);
    if (query.evidenceQuality && query.evidenceQuality !== "all" && ev !== query.evidenceQuality) continue;

    const mk = marketAt(st, p);
    if (query.maxExpectedLakh != null && mk.p50 > query.maxExpectedLakh) continue;

    // Tactical tags filter
    const pTags = playerTags(p);
    const matchedTags = tags.filter((tg) => pTags.has(tg));
    if (tags.length > 0) {
      if (matchMode === "all" && matchedTags.length !== tags.length) continue;
      if (matchMode === "any" && matchedTags.length === 0) continue;
    }

    // Mandate & primary vs secondary fit
    let bestMandateScore: number | null = null;
    let matchedMandateId: string | null = null;
    let matchedMandateRole: string | null = null;
    let fitTier: "primary" | "secondary" | "none" = "none";

    if (query.team && targetReqs.length > 0) {
      for (const req of targetReqs) {
        const s = c.suit.get(req.mandateId)?.get(p.listSrNo);
        if (!s) continue;
        if (bestMandateScore == null || s.score > bestMandateScore) {
          bestMandateScore = s.score;
          matchedMandateId = req.mandateId;
          matchedMandateRole = req.role;
          fitTier = s.score >= 65 ? "primary" : "secondary";
        }
      }
      if ((query.openMandatesOnly || query.mandateId) && bestMandateScore == null) continue;
    } else {
      const v10 = getPlayerV10Profile(p.listSrNo);
      if (v10.memberships.length > 0) {
        fitTier = v10.memberships.some((e) => !e.isUserAdded && e.overrideLabel !== "Alternative Role") ? "primary" : "secondary";
      }
    }

    if (query.fitMode === "primary" && fitTier !== "primary") continue;
    if (query.fitMode === "secondary" && fitTier !== "secondary") continue;

    // Approved Tactical Rank (preserved from approved board without modification)
    const v10 = getPlayerV10Profile(p.listSrNo);
    const primaryEntry = v10.memberships.find((e) => !e.isUserAdded && e.overrideLabel !== "Alternative Role") ?? v10.memberships[0] ?? null;
    const approvedTacticalRank = primaryEntry ? getV10Rank(p.listSrNo, primaryEntry.boardKey) : null;

    // Competition & team max feasible bid
    let maxFeasibleBidLakh: number | null = null;
    const comp = classifyTenTeamCompetition(st, p.listSrNo);
    const competingTeams = comp
      .filter((x) => x.demandLevel === "active_bidding" || x.demandLevel === "feasible_bidding")
      .map((x) => ({ team: x.team, demandLevel: x.demandLevel }));
    if (query.team) {
      const myComp = comp.find((x) => x.team === query.team);
      maxFeasibleBidLakh = myComp?.maxFeasibleBidLakh ?? teamState?.purse ?? null;
      if (query.withinTeamMaxBid && maxFeasibleBidLakh != null && mk.p50 > maxFeasibleBidLakh) continue;
    }

    matched.push({
      srNo: p.listSrNo,
      name: p.displayName,
      setCode: p.setCode,
      setNo: p.setNo,
      country: p.country,
      overseas: p.overseas,
      cappedStatus: p.cappedStatus,
      age: p.age,
      specialism: p.specialism,
      battingHand: p.battingHand,
      bowlingStyle: p.bowlingStyle,
      reservePriceLakh: p.reservePriceLakh,
      expectedMarketLakh: mk.p50,
      expectedRangeLakh: [mk.p10, mk.p90],
      availabilityStatus: status,
      recallEligible,
      acceleratedEligible,
      approvedTacticalRank,
      approvedBoardKey: primaryEntry?.boardKey ?? null,
      mandateFitScore: bestMandateScore != null ? Math.round(bestMandateScore) : null,
      matchedMandateId,
      matchedMandateRole,
      fitTier,
      matchedTags,
      evidenceQuality: ev,
      competingTeams,
      maxFeasibleBidLakh,
    });
  }

  // Sort by mandate fit (if team selected), then approved tactical rank, then expected market price
  matched.sort((a, b) => {
    if (query.team) {
      const fa = a.mandateFitScore ?? -1;
      const fb = b.mandateFitScore ?? -1;
      if (fb !== fa) return fb - fa;
    }
    const ra = a.approvedTacticalRank ?? 9999;
    const rb = b.approvedTacticalRank ?? 9999;
    if (ra !== rb) return ra - rb;
    return a.setNo - b.setNo || a.srNo - b.srNo;
  });

  let availRank = 0;
  const out: TacticalMatchResult[] = matched.map((row, idx) => {
    const isAvailRow = row.availabilityStatus === "not_presented" || (st.phase === "accelerated" && (row.availabilityStatus === "unsold" || row.availabilityStatus === "deferred"));
    if (isAvailRow) availRank++;
    return {
      ...row,
      filteredRank: idx + 1,
      availableCandidateRank: isAvailRow ? availRank : null,
    };
  });

  return query.limit != null && query.limit > 0 ? out.slice(0, query.limit) : out;
}
