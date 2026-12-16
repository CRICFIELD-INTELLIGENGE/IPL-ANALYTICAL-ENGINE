// Recruitment Assurance & Conditional Execution Builder (Sections A–I)
// Powers the unified Auction Strategy tab for all 10 franchises using each franchise's
// dedicated FranchiseStrategyProfile, the 282-player tactical master, and live auction State.

import { NOT_RECOMMENDED } from "./not-recommended";
import { isRegularWindowLot } from "./auction-procedure";
import type { RegistryPlayer } from "../auction-2027/registry";
import type { FranchiseStrategyProfile } from "./franchise-strategy";
import { available, ctx, floorToLadder, marketOf, TEAMS, type State, type Team } from "./plan";
import { isPace, isSpin } from "./requirement";
import { departmentEligibility, departmentRequirements } from "./mandate-pool";
import type { DynamicBudgetSnapshot, RankedPlayerDecision, WarRoomOptions } from "./war-room-engine";

export interface TopPreferenceCandidate {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  country: string;
  overseas: boolean;
  tacticalFit: number;
  competition: { team: Team; demandType: string; remainingPurseLakh: number }[];
  window: "Regular" | "Accelerated";
  availabilityTag: "Early (Sets 1–12)" | "Late / Accelerated" | "Recalled";
  replacementQuality: string;
  // 4 distinct financial metrics (Requirement 4)
  marketValuationRangeLakh: [number, number];
  expectedAcquisitionLakh: number;
  departmentAllocationLakh: number;
  conditionalMaxBidLakh: number;
  basePriceLakh: number;
  baseFeasible: boolean;
  scoutingSummary: string;
  /** exact = on the department's own approved board; secondary = other orientation's board; alternative = off the boards; null = custom department matched by its label rules. */
  tier: "exact" | "secondary" | "alternative" | null;
  board: string | null;
  /** The founder's original rank on that board. Never changed by fit, price or competition. */
  approvedRank: number | null;
  /** Position in this department's available pool. */
  availableRank: number;
}

export interface DepartmentPreferenceGroup {
  departmentId: string;
  departmentLabel: string;
  priority: string;
  nationality: "IND" | "OS" | "ANY";
  status: "Open" | "Filled" | "Recovery";
  filledBy: { srNo: number; name: string; priceLakh: number }[];
  // Budget transfer rules
  originalBracketLakh: number;
  currentAllocationLakh: number;
  minRealisticRecoveryLakh: number;
  transferableSurplusLakh: number;
  remainingLakh: number;
  // Section E supply & attainability
  regularSupplyCount: number;
  acceleratedSupplyCount: number;
  credibleTotal: number;
  attainability: "High" | "Moderate" | "Scarce";
  dropOffNote: string;
  // Section D top 5 (a display cut of `pool`)
  topFive: TopPreferenceCandidate[];
  /** The complete eligible pool in approved-board order: the same list Playbook, Sets and nominations use. */
  pool: TopPreferenceCandidate[];
}

export interface ConditionalRoadmapStep {
  setNo: number;
  setCode: string;
  stance: string;
  headline: string;
  status: "Active" | "Triggered" | "Passed" | "Upcoming";
  relevantTargets: { srNo: number; name: string; status: string; expectedLakh: number }[];
  conditionalAction: string;
}

export interface FeasiblePortfolio {
  id: string;
  name: string;
  strategyNote: string;
  totalExpectedSpendLakh: number;
  remainingPurseAfterLakh: number;
  overseasUsed: number;
  indianUsed: number;
  feasible: boolean;
  picks: {
    departmentId: string;
    departmentLabel: string;
    srNo: number;
    name: string;
    setCode: string;
    overseas: boolean;
    expectedLakh: number;
    maxBidLakh: number;
  }[];
  playingXII: { pos: number; player: string; role: string; overseas: boolean; source: "Retained" | "Auction" | "Impact" }[];
}

export interface AssuranceStrategyReport {
  team: Team;
  regularCutoffLot: number;
  nominationAllowance: number;
  regularEnvelopeLakh: number;
  acceleratedReserveLakh: number;
  generalReserveLakh: number;
  availabilityContext: {
    withCarse: boolean;
    cumminsAvailable: boolean;
    ellisAvailable: boolean;
    malingaAvailable: boolean;
    note: string;
  };
  mandates: {
    id: string;
    role: string;
    priority: string;
    nationality: "IND" | "OS" | "ANY";
    deployment: string;
    status: "Open" | "Filled";
    filledBy: { srNo: number; name: string; priceLakh: number }[];
  }[];
  departments: DepartmentPreferenceGroup[];
  conditionalRoadmap: ConditionalRoadmapStep[];
  feasiblePortfolios: FeasiblePortfolio[];
}

function isDependableAllRounder(p: RegistryPlayer): boolean {
  const tac = p.tactical;
  if (tac?.excludeFromBowlingPools) return false;
  if (p.specialism === "ALL-ROUNDER" || tac?.arOrientation) return true;
  const bowlBalls = p.form?.windows?.season3?.bowling.balls ?? p.external?.form?.windows?.season3?.bowling.balls ?? 0;
  return bowlBalls >= 120;
}

export function mandateForPool(team: Team, poolId: string) {
  const reqs = ctx().reqs.get(team) ?? [];
  return reqs.find((q) => q.mandateId === poolId) ?? null;
}

export interface PoolMatch { eligible: boolean; fitScore: number; tier?: "exact" | "secondary" | "alternative"; board?: string | null; approvedRank?: number | null }
/** Departments of the ten franchise profiles are matched through the approved boards; custom (CSK-style) departments keep the label rules below. */
export function poolMatchesPlayer(
  team: Team,
  poolId: string,
  poolLabel: string,
  p: RegistryPlayer,
): PoolMatch {
  if (departmentRequirements(team, poolId, poolLabel).length > 0) {
    if (p.tactical?.identitySafeguard.quarantined) return { eligible: false, fitScore: 0 };
    const hit = departmentEligibility(team, poolId, poolLabel, ctx().reqs.get(team)?.find((x) => x.mandateId === poolId)?.priority ?? "P1", p.listSrNo);
    return hit ? { eligible: true, fitScore: hit.fit, tier: hit.tier, board: hit.board, approvedRank: hit.approvedRank } : { eligible: false, fitScore: 0 };
  }
  const c = ctx();
  const tac = p.tactical;
  if (tac?.identitySafeguard.quarantined) return { eligible: false, fitScore: 0 };

  const low = poolLabel.toLowerCase();
  // "flexible" opens both nationalities only when the label names neither ("Flexible overseas acquisition" is overseas).
  const natFlexible = /indian\s*\/\s*os|os\s*\/\s*indian/i.test(low) || (/flexible/i.test(low) && !/\boverseas\b|\bos\b|\bindian\b|\bind\b/i.test(low));
  if (!natFlexible) {
    if (/\boverseas\b|\bos\b/i.test(low) && !p.overseas) return { eligible: false, fitScore: 0 };
    if (/\bindian\b|\bind\b|\blhb\b/i.test(low) && p.overseas) return { eligible: false, fitScore: 0 };
  }

  const styleAll = [p.bowlingStyle, ...(tac?.functionalBowlingStyles ?? [])].filter(Boolean).join(" ").toLowerCase();
  const hasPace = isPace(p) || /fast|medium|pace|seam/.test(styleAll);
  const hasSpin = isSpin(p) || /spin|orthodox|unorthodox|leg|off/.test(styleAll);
  const isBowlOnlyPool = /pacer|bowler|wrist|spinner|spin\b/i.test(low) && !/all-rounder|\bar\b/i.test(low);
  const isArPool = /all-rounder|spin ar|seam ar|pace ar|jadeja|krunal|jansen|holder/i.test(low);

  if (tac?.excludeFromBowlingPools && (isBowlOnlyPool || isArPool)) {
    return { eligible: false, fitScore: 0 };
  }

  const asksPace = /pace|pacer|fast|seam|jansen|holder/i.test(low) && !/spin/i.test(low) && !/pace.*or.*spin|spin.*or.*pace/i.test(low);
  if (asksPace) {
    if (!hasPace) return { eligible: false, fitScore: 0 };
    if (isBowlOnlyPool && p.specialism !== "BOWLER" && tac?.arOrientation !== "bowling-first") {
      return { eligible: false, fitScore: 0 };
    }
    if (/left-arm/i.test(low) && !/left/.test(styleAll)) return { eligible: false, fitScore: 0 };
    if (/death/i.test(low) && !/all-phase|multi-phase/i.test(low)) {
      const hasDeath = tac?.primaryBowlPhases.includes("death") || tac?.altBowlPhases.includes("death") || (p.role?.phases[2]?.bowling?.balls ?? 0) >= 60;
      if (!hasDeath) return { eligible: false, fitScore: 0 };
    }
    if (/powerplay|\bpp\b/i.test(low) && !/all-phase|multi-phase/i.test(low)) {
      const hasPp = tac?.primaryBowlPhases.includes("pp") || tac?.altBowlPhases.includes("pp") || (p.role?.phases[0]?.bowling?.balls ?? 0) >= 60;
      if (!hasPp) return { eligible: false, fitScore: 0 };
    }
  }

  const asksSpin = /spin|spinner|wrist|mystery|leg-spin|off-spin|orthodox|jadeja|krunal/i.test(low) && !/pace.*or.*spin|spin.*or.*pace/i.test(low);
  if (asksSpin) {
    if (!hasSpin) return { eligible: false, fitScore: 0 };
    if (/wrist|leg/i.test(low) && !/off|orthodox/i.test(low) && !/leg|wrist|unorthodox/.test(styleAll)) {
      return { eligible: false, fitScore: 0 };
    }
    if (/orthodox/i.test(low) && !/orthodox/.test(styleAll)) return { eligible: false, fitScore: 0 };
  }

  if (/wicketkeeper|\bwk\b/i.test(low) && !/batter\s*&\s*wk|batting\s*&\s*wk/i.test(low)) {
    const isWk = p.specialism === "WICKETKEEPER" || tac?.wicketkeeping === "Wicketkeeper" || tac?.wicketkeeping === "Occasional keeping";
    if (!isWk) return { eligible: false, fitScore: 0 };
  }

  if (/\blhb\b|left-handed/i.test(low) && !(p.battingHand ?? "").toUpperCase().startsWith("L")) {
    return { eligible: false, fitScore: 0 };
  }

  if (/opener|opening/i.test(low) && !isBowlOnlyPool && !isArPool) {
    const isOpener = tac?.primaryBatPositions.some((x) => /\b1\b|\b2\b|1[–-]2|opener/i.test(x)) || tac?.altBatPositions.some((x) => /\b1\b|\b2\b|1[–-]2|opener/i.test(x)) || (p.role?.battingPositions?.top ?? 0) >= 5;
    if (!isOpener) return { eligible: false, fitScore: 0 };
  }

  if (/batting\s*&\s*wk|batting depth|middle-order|finisher/i.test(low) && !isBowlOnlyPool && !isArPool) {
    const isBatOrWk = p.specialism === "BATTER" || p.specialism === "WICKETKEEPER" || tac?.arOrientation === "batting-first";
    if (!isBatOrWk) return { eligible: false, fitScore: 0 };
  }

  if (isArPool && !isDependableAllRounder(p)) {
    return { eligible: false, fitScore: 0 };
  }

  const q = mandateForPool(team, poolId);
  const qCompatible = q && (
    (asksPace && q.discipline === "bowl" && q.bowl === "pace") ||
    (asksSpin && q.discipline === "bowl" && q.bowl === "spin") ||
    (isArPool && q.discipline === "ar") ||
    (!asksPace && !asksSpin && !isArPool && (q.discipline === "bat" || q.discipline === "wk"))
  );
  if (q && qCompatible) {
    if (!natFlexible && q.overseas !== p.overseas) return { eligible: false, fitScore: 0 };
    if (q.discipline === "ar" && !isDependableAllRounder(p)) return { eligible: false, fitScore: 0 };
    const s = c.suit.get(q.mandateId)?.get(p.listSrNo)?.score ?? 0;
    if (s >= 35) return { eligible: true, fitScore: Math.round(s) };
    return { eligible: false, fitScore: 0 };
  }

  const fit = p.fit?.teams.find((t) => t.team === team);
  let score = fit?.entersBestSide ? 70 : 54;
  if (asksPace && hasPace) score += 16;
  if (asksSpin && hasSpin) score += 16;
  if (/opener/i.test(low) && tac?.primaryBatPositions.some((x) => /1|2/.test(x))) score += 16;
  if (/middle-order|batting\s*&\s*wk|batting depth/i.test(low) && (p.specialism === "BATTER" || p.specialism === "WICKETKEEPER" || tac?.arOrientation === "batting-first")) score += 14;
  if (/finisher/i.test(low) && tac?.primaryBatPositions.some((x) => /6|7/.test(x))) score += 16;
  if (/wicketkeeper|\bwk\b/i.test(low) && p.specialism === "WICKETKEEPER") score += 14;
  if (isArPool && isDependableAllRounder(p)) score += 14;
  return { eligible: score >= 62, fitScore: Math.min(96, score) };
}

export function buildAssuranceStrategyReport(
  strategy: FranchiseStrategyProfile,
  st: State,
  budget: DynamicBudgetSnapshot,
  rankings: RankedPlayerDecision[],
  opts: WarRoomOptions = {},
): AssuranceStrategyReport {
  const c = ctx();
  const team = strategy.team;
  const ts = st.teams[team];
  const regularCutoffLot = opts.regularCutoff ?? strategy.regularWindowMaxLot;
  const nominationAllowance = opts.nominationAllowance ?? strategy.nominationAllowance;

  const withCarse = opts.withCarse ?? true;
  const cumminsAvailable = opts.cumminsAvailable ?? st.baseline?.contingencies.cumminsAvailable ?? true;
  const ellisAvailable = opts.ellisAvailable ?? true;
  const malingaAvailable = opts.malingaAvailable ?? true;

  const availabilityNotes: string[] = [];
  if (team === "SRH") {
    if (!withCarse) availabilityNotes.push("Without Brydon Carse: SRH-04 (OS finishing pace AR) elevates in priority to protect No. 8 balance.");
    if (!cumminsAvailable) availabilityNotes.push("Pat Cummins unavailable: SRH-04 becomes essential starting pace AR coverage.");
    if (!ellisAvailable || !malingaAvailable) {
      availabilityNotes.push(
        `${!ellisAvailable ? "Ellis" : ""}${!ellisAvailable && !malingaAvailable ? " & " : ""}${!malingaAvailable ? "Malinga" : ""} unavailable: Indian death-pace / all-phase cover required.`,
      );
    }
    if (availabilityNotes.length === 0) {
      availabilityNotes.push("Cummins, Carse, Ellis & Malinga available: Indian finisher at No. 6/7 keeps Ellis/Malinga in the XII.");
    }
  }

  const rankBySr = new Map<number, RankedPlayerDecision>();
  for (const r of rankings) rankBySr.set(r.srNo, r);

  // Build per-department top 5, supply, and realistic recovery floor
  const departments: DepartmentPreferenceGroup[] = budget.departments.map((dept) => {
    const q = mandateForPool(team, dept.id);
    // The pool's own label decides nationality: an intelligence mandate with the same id is a different role.
    const nats = new Set(departmentRequirements(team, dept.id, dept.label).map((r) => r.overseas));
    const nat: "IND" | "OS" | "ANY" = nats.size ? (nats.size > 1 ? "ANY" : nats.has(true) ? "OS" : "IND")
      : /overseas|flex_os/i.test(dept.id + " " + dept.label) ? "OS"
      : /ind|lhb/i.test(dept.id + " " + dept.label) ? "IND" : "ANY";
    const priority = q?.priority ?? (dept.essential ? "P0" : "P1");

    const candidates: TopPreferenceCandidate[] = [];
    for (const p of c.players) {
      if (!available(st, p.listSrNo) || NOT_RECOMMENDED.has(p.listSrNo)) continue;
      if (ts.slots <= 0) continue;
      if (p.overseas && ts.overseasSlots <= 0) continue;
      if (p.reservePriceLakh > ts.purse) continue; // never offer a player the team can no longer open for
      if (strategy.departmentExclusions[dept.id]?.includes(p.displayName)) continue;

      const match = poolMatchesPlayer(team, dept.id, dept.label, p);
      const { eligible, fitScore } = match;
      if (!eligible) continue;

      const mk = marketOf(p);
      const rk = rankBySr.get(p.listSrNo);
      const isReg = isRegularWindowLot(p.listSrNo, regularCutoffLot);
      const status = st.status.get(p.listSrNo);
      const availabilityTag: TopPreferenceCandidate["availabilityTag"] =
        status === "unsold" || status === "deferred" ? "Recalled" : isReg ? "Early (Sets 1–12)" : "Late / Accelerated";

      // Rivals with genuine need
      const competition: { team: Team; demandType: string; remainingPurseLakh: number }[] = [];
      for (const rt of TEAMS) {
        if (rt === team) continue;
        const rts = st.teams[rt];
        if (rts.slots < 1 || (p.overseas && rts.overseasSlots < 1) || rts.purse < p.reservePriceLakh) continue;
        const rq = (c.reqs.get(rt) ?? []).find((x) => rts.filled[x.mandateId] == null && (c.suit.get(x.mandateId)?.get(p.listSrNo)?.score ?? 0) >= 55);
        if (rq) {
          competition.push({
            team: rt,
            demandType: rq.priority === "P0" ? "First-choice need" : "Secondary preference",
            remainingPurseLakh: rts.purse,
          });
        }
      }

      const otherMinFloor = budget.departments
        .filter((d) => d.id !== dept.id && d.filledBy.length === 0)
        .reduce((a, d) => a + d.minFloorLakh, 0);
      const portfolioCap = Math.max(0, ts.purse - strategy.unallocatedReserveLakh - otherMinFloor);
      const scarcityMult = competition.length >= 2 && isReg ? 1.15 : 1.0;
      const tacticalCeiling = Math.round(mk.p50 * (fitScore >= 75 ? 1.35 : 1.15) * scarcityMult);
      const rawMaxBid = rk?.maxFeasibleBidLakh ?? floorToLadder(Math.min(portfolioCap, Math.max(dept.remainingLakh, tacticalCeiling)));
      const conditionalMaxBid = Math.min(portfolioCap, rawMaxBid);

      candidates.push({
        srNo: p.listSrNo,
        name: p.displayName,
        setCode: p.setCode,
        setNo: p.setNo,
        country: p.country,
        overseas: p.overseas,
        tacticalFit: fitScore,
        competition,
        window: isReg ? "Regular" : "Accelerated",
        availabilityTag,
        replacementQuality: fitScore >= 75 ? "Starter quality" : fitScore >= 60 ? "Credible alternative" : "Depth / recovery",
        marketValuationRangeLakh: [mk.p10, mk.p90],
        expectedAcquisitionLakh: mk.p50,
        departmentAllocationLakh: dept.currentAllocationLakh,
        conditionalMaxBidLakh: conditionalMaxBid,
        basePriceLakh: p.reservePriceLakh,
        baseFeasible: p.reservePriceLakh <= conditionalMaxBid && p.reservePriceLakh <= ts.purse,
        scoutingSummary: p.tactical?.scoutingStrengths ?? p.tactical?.tacticalSkillset.slice(0, 2).join("; ") ?? p.specialism,
        tier: match.tier ?? null, board: match.board ?? null, approvedRank: match.approvedRank ?? null, availableRank: 0,
      });
    }

    // Approved board order first (own board by rank, then the other orientation's board); affordability and fit only order what the boards do not.
    const TIER = { exact: 0, secondary: 1, alternative: 2 } as const;
    candidates.sort((a, b) => a.tier && b.tier
      ? TIER[a.tier] - TIER[b.tier] || (a.approvedRank ?? 1e9) - (b.approvedRank ?? 1e9) || b.tacticalFit - a.tacticalFit
      : Number(b.baseFeasible) - Number(a.baseFeasible) || b.tacticalFit - a.tacticalFit || a.expectedAcquisitionLakh - b.expectedAcquisitionLakh);
    candidates.forEach((cd, i) => { cd.availableRank = i + 1; });

    const topFive = candidates.slice(0, 5);
    const regCount = candidates.filter((x) => x.window === "Regular").length;
    const accCount = candidates.filter((x) => x.window === "Accelerated").length;

    // Budget transfer rule: protect minimum realistic recovery cost of unresolved department
    const isFilled = dept.filledBy.length > 0 && !(dept.id === "pace_pair" && dept.filledBy.length < 2);
    const cheapestCredible = candidates.filter((x) => x.tacticalFit >= 50).sort((a, b) => a.expectedAcquisitionLakh - b.expectedAcquisitionLakh)[0];
    const minRealisticRecoveryLakh = isFilled
      ? 0
      : Math.min(dept.currentAllocationLakh, Math.max(dept.minFloorLakh, cheapestCredible?.basePriceLakh ?? dept.minFloorLakh));
    const transferableSurplusLakh = isFilled
      ? Math.max(0, dept.originalLakh - dept.spentLakh)
      : Math.max(0, dept.remainingLakh - minRealisticRecoveryLakh);

    const attainability: "High" | "Moderate" | "Scarce" = regCount >= 4 ? "High" : candidates.length >= 3 ? "Moderate" : "Scarce";
    const dropOffNote = topFive.length >= 2
      ? `Top-to-2nd fit delta: ${topFive[0].tacticalFit - topFive[1].tacticalFit} pts (${topFive[0].name} vs ${topFive[1].name}).`
      : topFive.length === 1
        ? `Single credible option (${topFive[0].name}); high scarcity risk if missed.`
        : "No available candidate within current constraints.";

    return {
      departmentId: dept.id,
      departmentLabel: dept.label,
      priority,
      nationality: nat,
      status: isFilled ? "Filled" : dept.spentLakh > 0 ? "Recovery" : "Open",
      filledBy: dept.filledBy,
      originalBracketLakh: dept.originalLakh,
      currentAllocationLakh: dept.currentAllocationLakh,
      minRealisticRecoveryLakh,
      transferableSurplusLakh,
      remainingLakh: dept.remainingLakh,
      regularSupplyCount: regCount,
      acceleratedSupplyCount: accCount,
      credibleTotal: candidates.length,
      attainability,
      dropOffNote,
      topFive,
      pool: candidates,
    };
  });

  // Conditional set roadmap from actual player availability & prior outcomes
  const conditionalRoadmap: ConditionalRoadmapStep[] = strategy.roadmap.map((rule) => {
    const targetObjs = rule.targets.map((name) => {
      const p = c.players.find((x) => x.displayName.toLowerCase() === name.toLowerCase());
      if (!p) return { srNo: -1, name, status: "Not listed", expectedLakh: 0 };
      const stStatus = st.status.get(p.listSrNo) ?? "not_presented";
      return { srNo: p.listSrNo, name: p.displayName, status: stStatus, expectedLakh: marketOf(p).p50 };
    });
    const anySold = targetObjs.some((t) => t.status === "sold");
    const allMissed = targetObjs.length > 0 && targetObjs.every((t) => t.status === "sold" || t.status === "unsold");
    return {
      setNo: rule.setNo,
      setCode: rule.setCode,
      stance: rule.stance,
      headline: rule.headline,
      status: allMissed ? "Triggered" : anySold ? "Active" : "Upcoming",
      relevantTargets: targetObjs,
      conditionalAction: rule.notes,
    };
  });

  // Construct 3 feasible alternative portfolios with no duplicate players
  const buildPortfolio = (id: string, name: string, strategyNote: string, pickMode: "top" | "value" | "accelerated"): FeasiblePortfolio => {
    const used = new Set<number>();
    let spend = 0;
    let osUsed = 0;
    let indUsed = 0;
    const picks: FeasiblePortfolio["picks"] = [];

    for (const d of departments) {
      if (d.status === "Filled") continue;
      const pool = d.topFive.filter((cand) => {
        if (used.has(cand.srNo)) return false;
        if (cand.overseas && osUsed >= ts.overseasSlots) return false;
        if (osUsed + indUsed >= ts.slots) return false;
        if (pickMode === "accelerated" && cand.window === "Regular" && d.acceleratedSupplyCount > 0) return false;
        return spend + cand.expectedAcquisitionLakh <= ts.purse - strategy.unallocatedReserveLakh;
      });
      const chosen = pickMode === "value"
        ? [...pool].sort((a, b) => a.expectedAcquisitionLakh - b.expectedAcquisitionLakh)[0] ?? d.topFive.find((x) => !used.has(x.srNo) && (!x.overseas || osUsed < ts.overseasSlots))
        : pool[0] ?? d.topFive.find((x) => !used.has(x.srNo) && (!x.overseas || osUsed < ts.overseasSlots));
      if (!chosen) continue;
      if (spend + chosen.expectedAcquisitionLakh > ts.purse) continue;
      used.add(chosen.srNo);
      spend += chosen.expectedAcquisitionLakh;
      if (chosen.overseas) osUsed++;
      else indUsed++;
      picks.push({
        departmentId: d.departmentId,
        departmentLabel: d.departmentLabel,
        srNo: chosen.srNo,
        name: chosen.name,
        setCode: chosen.setCode,
        overseas: chosen.overseas,
        expectedLakh: chosen.expectedAcquisitionLakh,
        maxBidLakh: chosen.conditionalMaxBidLakh,
      });
    }

    // Build Playing XII reflecting filled slots + portfolio picks + SRH Carse/Cummins/Ellis/Malinga availability
    const playingXII: FeasiblePortfolio["playingXII"] = strategy.preferredXI.map((slot) => {
      let player = slot.player;
      let source: "Retained" | "Auction" | "Impact" = "Retained";
      let overseas = /overseas|dewald|livingstone|overton|noor|klaasen|cummins|carse|ellis|malinga/i.test(slot.player + " " + slot.role);

      if (team === "SRH" && slot.pos === 8) {
        if (!cumminsAvailable && !withCarse) {
          const p4 = picks.find((x) => x.departmentId === "SRH-04");
          player = p4 ? p4.name : "Overseas pace AR needed";
          source = p4 ? "Auction" : "Retained";
        } else if (!withCarse) {
          player = "Pat Cummins (Carse unavailable)";
        } else if (!cumminsAvailable) {
          player = "Brydon Carse (Cummins unavailable)";
        }
      }
      if (team === "SRH" && slot.pos === 11 && !ellisAvailable && !malingaAvailable) {
        player = "T. Natarajan / Indian death option (Ellis & Malinga out)";
        overseas = false;
      }
      if (slot.vacant) {
        const match = picks.find((pk) => slot.role.includes(pk.departmentId) || (pk.overseas === overseas));
        if (match) {
          player = match.name;
          source = "Auction";
          overseas = match.overseas;
        }
      }
      return { pos: slot.pos, player, role: slot.role, overseas, source };
    });

    const impactPick = picks.find((pk) => !playingXII.some((xi) => xi.player === pk.name));
    playingXII.push({
      pos: 12,
      player: impactPick ? impactPick.name : (strategy.impactOptions[0]?.player ?? "Impact substitute"),
      role: impactPick ? `Impact (${impactPick.departmentLabel})` : (strategy.impactOptions[0]?.purpose ?? "Tactical Impact"),
      overseas: impactPick?.overseas ?? false,
      source: impactPick ? "Auction" : "Impact",
    });

    return {
      id,
      name,
      strategyNote,
      totalExpectedSpendLakh: spend,
      remainingPurseAfterLakh: Math.max(0, ts.purse - spend),
      overseasUsed: osUsed,
      indianUsed: indUsed,
      feasible: spend <= ts.purse && osUsed <= ts.overseasSlots && osUsed + indUsed <= ts.slots,
      picks,
      playingXII,
    };
  };

  const feasiblePortfolios: FeasiblePortfolio[] = [
    buildPortfolio("balanced_assurance", "Balanced Assurance (Plan A)", "Targets top tactical fits while protecting realistic recovery floors.", "top"),
    buildPortfolio("value_depth", "Value & Depth Allocation", "Captures lower-median fits to preserve surplus for late scarcity.", "value"),
    buildPortfolio("accelerated_recovery", "Accelerated Recovery Route", "Models late-window & recall acquisitions if regular-window targets slip.", "accelerated"),
  ];

  // Dynamic regular-window envelope vs accelerated reserve
  const openRegularSpend = departments.reduce((a, d) => a + (d.topFive[0]?.window === "Regular" ? Math.min(d.currentAllocationLakh, d.topFive[0].expectedAcquisitionLakh) : 0), 0);
  const regularEnvelopeLakh = team === "SRH" && ts.bought.length === 0
    ? strategy.regularEnvelopeLakh
    : Math.min(ts.purse, Math.max(openRegularSpend, Math.round(ts.purse * 0.7)));
  const acceleratedReserveLakh = Math.max(0, ts.purse - regularEnvelopeLakh);

  return {
    team,
    regularCutoffLot,
    nominationAllowance,
    regularEnvelopeLakh,
    acceleratedReserveLakh,
    generalReserveLakh: strategy.unallocatedReserveLakh,
    availabilityContext: {
      withCarse,
      cumminsAvailable,
      ellisAvailable,
      malingaAvailable,
      note: availabilityNotes.join(" "),
    },
    mandates: departments.map((d) => ({
      id: d.departmentId,
      role: d.departmentLabel,
      priority: d.priority,
      nationality: d.nationality,
      deployment: mandateForPool(team, d.departmentId)?.deployment ?? d.departmentLabel,
      status: d.status === "Filled" ? "Filled" : "Open",
      filledBy: d.filledBy,
    })),
    departments,
    conditionalRoadmap,
    feasiblePortfolios,
  };
}
