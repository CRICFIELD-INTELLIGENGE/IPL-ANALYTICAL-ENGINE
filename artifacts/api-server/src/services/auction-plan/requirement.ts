// Mandate → structured requirement → per-player suitability. A player is judged by the problem he solves
// (powerplay pacer vs death specialist), not by his registered auction set. Pure: no I/O.
import { NOT_RECOMMENDED } from "./not-recommended";
import { benchmarkFor, notPreferred } from "../auction-2027/benchmark";
import { getRegistry, type RegistryPlayer } from "../auction-2027/registry";
import { ownerRoleScore } from "../auction-2027/showcase";
import { boardKeysForRequirement, boardSplitForRequirement, getV10Board, getV10Rank, isV10Added, isV10Removed } from "../auction-2027/v10-rankings";

type Season = { batting?: { runs: number; balls: number } | null; bowling?: { balls: number; runs: number; wickets: number } | null } | null | undefined;
/** Pooled whole-match benchmarks of the owner's 122-player audit (same competitions), built once per registry. */
let auditBench: { version: string; economy: number; strikeRate: number } | null = null;
function benchmarks() {
  const reg = getRegistry();
  if (!reg) return null;
  if (auditBench?.version !== reg.version) {
    let br = 0, bb = 0, rr = 0, rb = 0;
    for (const x of reg.players) { const s1 = x.external?.season1 as Season; if (s1?.bowling) { br += s1.bowling.runs; bb += s1.bowling.balls; } if (s1?.batting) { rr += s1.batting.runs; rb += s1.batting.balls; } }
    auditBench = { version: reg.version, economy: bb ? (br / bb) * 6 : 0, strikeRate: rb ? (rr / rb) * 100 : 0 };
  }
  return auditBench;
}

export type Priority = "P0" | "P1" | "P2" | "P3";
/** Mandate priority weights, shared by Squad HQ budgets, Scout Lab need and Nexus agents. */
/** Nationality-flexible requirements: one role that an Indian or an overseas player can fill (DC_MASTER_SPEC §3–4:
 *  Indian starting opener, or an overseas opener as the XI alternative). Buying for either route closes the other. */
export const ALTERNATIVE_MANDATE_ROUTES: readonly (readonly string[])[] = [["DC-01", "DC-02"]];
export const alternativeRoutesOf = (mandateId: string): string[] =>
  ALTERNATIVE_MANDATE_ROUTES.find((g) => g.includes(mandateId))?.filter((id) => id !== mandateId) ?? [];

export const PRIO_W = { P0: 1, P1: 0.75, P2: 0.5, P3: 0.25 } as const;
export interface Mandate { id: string; role: string; nationality: string; priority: string; replacing?: string; deployment: string; gapType: string }
export interface Requirement {
  mandateId: string; team: string; priority: Priority; role: string; deployment: string; gapType: string;
  overseas: boolean;
  discipline: "bat" | "bowl" | "ar" | "wk";
  bowl: "pace" | "spin" | null;
  spin: "leg" | "wrist" | "off" | "left" | null;
  leftArm: boolean;
  /** "left-handed" batting requirement: the batter must bat left-handed. */
  leftHand?: boolean;
  phase: "pp" | "mid" | "death" | "multi" | null;
  phaseFlexible: boolean;     // "death or all-phase": the named phase is preferred, any other is acceptable
  bat: "opener" | "top" | "middle" | "finisher" | null;
  wkCapable: boolean;
  young: boolean;
  startingXi: boolean;        // Starting XI hole vs backup / rotation
  specialist?: boolean;       // "specialist" bowling role: a front-line bowler, not an all-rounder (unless it asks for batting)
  either?: boolean;           // "finisher / pace AR": a specialist batter for the batting job is a direct answer too
}

export function parseMandate(m: Mandate, team: string): Requirement {
  const r = m.role.toLowerCase();
  const d = m.deployment.toLowerCase();
  const wkCapable = /\bwk\b|keeper/.test(r);
  const isAr = /all-rounder|\bar\b/.test(r);
  const batWords = /batter|opener|opening|finisher|hitter/.test(r);
  // "Overseas death-over specialist" names no bowling word, but a phase specialist without batting words is a bowler.
  const isBowl = /pacer|fast bowler|spinner|specialist bowler|leg-spinner|off-spinner/.test(r) || (/powerplay|death/.test(r) && /specialist/.test(r) && !batWords);
  const discipline: Requirement["discipline"] = isAr ? "ar" : isBowl ? "bowl" : wkCapable && /batter/.test(r) ? "wk" : "bat";
  const spinWord = /spin/.test(r), paceWord = /pace|pacer|fast|seam/.test(r);
  const bowl = spinWord && paceWord ? null : spinWord ? "spin" : paceWord || (isBowl && /powerplay|death/.test(r)) ? "pace" : null;
  const spin = /leg-spin/.test(r) ? "leg" : /wrist/.test(r) ? "wrist" : /off-spin/.test(r) ? "off" : null;
  const phase = /powerplay/.test(r) ? "pp" : /death/.test(r) ? "death" : /multi-phase|all-phase/.test(r) ? "multi" : null;
  const phaseFlexible = /death (or|\/) all-phase|death \/ multi-phase|preferred/.test(r);
  const bat = /opener|opening/.test(r) ? "opener" : /finish|lower-order/.test(r) || (/power hitter/.test(r) && !/middle-order/.test(r)) ? "finisher" : /no\. 3\/4|top\/middle|no\. 1/.test(r) ? "top" : /middle-order|no\. 4|batter/.test(r) && discipline !== "bowl" ? "middle" : null;
  return {
    mandateId: m.id, team, priority: (["P0", "P1", "P2", "P3"].includes(m.priority) ? m.priority : "P2") as Priority, role: m.role, deployment: m.deployment, gapType: m.gapType,
    overseas: m.nationality === "OS", discipline, bowl, spin, leftArm: /left-arm/.test(r), leftHand: /left-hand|left hand|\blhb\b/.test(r), phase, phaseFlexible, bat, wkCapable, young: /young/.test(r),
    startingXi: /starting xi|no\. ?\d/.test(d) && !/backup|cover|rotation|competition/.test(d),
    specialist: discipline === "bowl" && r.includes("specialist") && !r.includes("/bat"),
    either: isAr && /\//.test(r) && batWords && r.split("/").some((part) => /batter|opener|finisher|hitter/.test(part) && !/all-rounder|\bar\b/.test(part)),
  };
}

const style = (p: RegistryPlayer) => (p.bowlingStyle ?? "").toLowerCase();
export const isPace = (p: RegistryPlayer) => /fast|medium/.test(style(p));
export const isSpin = (p: RegistryPlayer) => /spin|orthodox|unorthodox/.test(style(p));

/** The official category, corrected only when 8+ logged T20s clearly contradict it: a listed batter who bowls
 * in half his matches (2+ overs a game) also counts as an all-rounder; a listed all-rounder who bowls in under a fifth counts as a batter. */
export type Functional = "Specialist batter" | "Batter with secondary bowling" | "Batting-first all-rounder" | "Balanced all-rounder" | "Bowling-first all-rounder" | "Bowler with secondary batting" | "Specialist bowler" | "Unverified secondary skill";
export interface FunctionalRole { type: Functional; overs: number; facedPerInnings: number; battedShare: number; matches: number; text: string }
/**
 * What he actually does, from his last logged T20s (8+): overs a match, and balls faced per innings he batted
 * (so a lower-order player whose side rarely needs him is not marked down for it), independent of the auction category.
 */
export function functionalRole(p: RegistryPlayer): FunctionalRole | null {
  const log = p.form?.log ?? [];
  if (log.length < 8) return null;
  const overs = log.reduce((a, m) => a + (m.bowling?.balls ?? 0), 0) / 6 / log.length;
  const batted = log.filter((m) => (m.batting?.balls ?? 0) > 0);
  const faced = batted.reduce((a, m) => a + (m.batting?.balls ?? 0), 0);
  // Batting depth from the 36-month ball-by-ball record when he has 8+ innings there (10 matches can mislead).
  const inn36 = p.role?.battingPositions?.innings ?? 0, balls36 = (p.role?.phases ?? []).reduce((a, x) => a + (x.batting?.balls ?? 0), 0);
  const facedPerInnings = inn36 >= 8 ? balls36 / inn36 : batted.length ? faced / batted.length : 0, battedShare = batted.length / log.length;
  const bats = facedPerInnings >= 12 && (battedShare >= 0.5 || inn36 >= 8), partBats = facedPerInnings >= 7;
  const listedAr = p.specialism === "ALL-ROUNDER";
  const type: Functional =
    overs >= 1 && bats ? (overs >= 2 ? "Balanced all-rounder" : "Batting-first all-rounder")
    : overs >= 1.5 && partBats ? "Bowling-first all-rounder"
    : overs >= 1.5 ? (listedAr ? "Bowler with secondary batting" : "Specialist bowler")
    : overs >= 0.3 && bats ? "Batter with secondary bowling"
    : bats || (!listedAr && p.specialism !== "BOWLER") ? "Specialist batter"
    : p.specialism === "BOWLER" ? "Specialist bowler" : "Unverified secondary skill";
  return { type, overs, facedPerInnings, battedShare, matches: log.length,
    text: `${type} (${overs.toFixed(1)} overs a match in his last ${log.length}; ${facedPerInnings.toFixed(0)} balls an innings${inn36 >= 8 ? ` over ${inn36} innings` : `, batted in ${batted.length} of ${log.length}`})` };
}
/** Kept for callers that show the lean of a listed all-rounder. */
export function arLean(p: RegistryPlayer): string | null {
  return p.specialism === "ALL-ROUNDER" ? functionalRole(p)?.text ?? null : null;
}

export function playingSpecialism(p: RegistryPlayer): string {
  if (p.tactical?.excludeFromBowlingPools) {
    return p.specialism === "ALL-ROUNDER" ? "BATTER" : p.specialism;
  }
  const log = p.form?.log ?? [];
  if (log.length < 8 || (p.specialism !== "BATTER" && p.specialism !== "ALL-ROUNDER")) return p.specialism;
  const bowled = log.filter((m) => (m.bowling?.balls ?? 0) > 0).length / log.length;
  const overs = log.reduce((a, m) => a + (m.bowling?.balls ?? 0), 0) / 6 / log.length;
  if (p.specialism === "BATTER" && bowled >= 0.5 && overs >= 2 && p.bowlingStyle) return "ALL-ROUNDER";
  // Listed all-rounders who bowl under an over a match are batters in practice (e.g. part-time spinners).
  if (p.specialism === "ALL-ROUNDER" && (bowled < 0.2 || overs < 1)) return "BATTER";
  return p.specialism;
}

/** Hard eligibility: wrong nationality slot, discipline or bowling type means the player cannot fill the mandate. */
export function eligible(p: RegistryPlayer, q: Requirement): boolean {
  if (p.overseas !== q.overseas || p.retentionConflict) return false;
  if (q.leftHand && !/^l/i.test(p.battingHand ?? "")) return false;
  const bKeys = boardKeysForRequirement(q);
  if (bKeys.length > 0 && bKeys.every((k) => isV10Removed(p.listSrNo, k))) return false;
  // A user addition to the mandate's approved board is a classification override (e.g. a listed batter approved as a
  // pacer): it lifts only the playing-specialism gate. Arm, bowling/spin type, keeping, age and "specialist" still apply.
  // Membership of any approved board for this mandate is the founder's classification (it is how a listed batter is approved
  // as a pace all-rounder), so it lifts the playing-specialism gate. It never lifts nationality, arm, bowling type, keeping or age.
  const added = bKeys.some((k) => getV10Rank(p.listSrNo, k) != null);
  const s = playingSpecialism(p);
  const bowlsRightType = () => {
    if (q.bowl === "pace" && !isPace(p)) return false;
    if (q.bowl === "spin" && !isSpin(p)) return false;
    if (q.bowl === null && q.discipline !== "bat" && q.discipline !== "wk" && !isPace(p) && !isSpin(p)) return false;
    const st = style(p);
    if (q.spin === "leg" && !/leg spin/.test(st)) return false;
    if (q.spin === "wrist" && !/leg spin|unorthodox/.test(st)) return false;
    if (q.spin === "off" && !/off spin/.test(st)) return false;
    if (q.spin === "left" && !/^left arm/.test(st)) return false;
    if (q.leftArm && !/^left arm/.test(st)) return false;
    return true;
  };
  if (q.discipline === "bowl") return !p.tactical?.excludeFromBowlingPools && (q.specialist ? s === "BOWLER" : added || s === "BOWLER" || s === "ALL-ROUNDER") && bowlsRightType();
  if (q.discipline === "ar") return (!p.tactical?.excludeFromBowlingPools && (added || s === "ALL-ROUNDER") && bowlsRightType()) || (!!q.either && (s === "BATTER" || s === "WICKETKEEPER"));
  if (q.discipline === "wk") return s === "WICKETKEEPER";
  if (q.wkCapable && s !== "WICKETKEEPER") return false;
  if (q.young && (p.age ?? 99) > 24) return false;
  if (added) return true;
  // A top-order all-rounder (most of 10+ innings at No. 1-3, e.g. Rachin Ravindra) answers opener and top-order roles too.
  const bp = p.role?.battingPositions, topOrder = !!bp && bp.innings >= 10 && bp.top / bp.innings >= 0.5;
  return s === "BATTER" || s === "WICKETKEEPER" || (s === "ALL-ROUNDER" && (q.bat === "finisher" || q.bat === "middle" || topOrder));
}

/** Where an unproven record is held: just under the fit line (50), so thin evidence never makes a player a fit on its own. */
export const RELIABILITY_PRIOR = 48;
const PHASE_ROW = { pp: "Overs 1-6", mid: "Overs 7-15", death: "Overs 16-20" } as const;
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export type Slot = "top" | "middle" | "finisher";
export const SLOT_LABEL: Record<Slot, string> = { top: "No. 1-3", middle: "No. 4-5", finisher: "No. 6-8" };
export interface Slots { innings: number; best: Slot[]; also: Slot[]; counts: Record<Slot, number>; recentBest: Slot[]; recent: { innings: number; counts: Record<Slot, number>; from: string | null } | null }
/** Where he actually bats (last 36 months): best slot(s) = within 80% of his most common one; also = 25%+ of innings. Null under 5 innings. */
export function battingSlots(p: RegistryPlayer): Slots | null {
  const b = p.role?.battingPositions;
  if (!b || b.innings < 5) return null;
  const counts: Record<Slot, number> = { top: b.top, middle: b.middle, finisher: b.finisher };
  const max = Math.max(counts.top, counts.middle, counts.finisher);
  const order: Slot[] = ["top", "middle", "finisher"];
  const best = order.filter((k) => counts[k] > 0 && counts[k] >= 0.8 * max);
  const also = order.filter((k) => !best.includes(k) && counts[k] >= 3 && counts[k] >= 0.25 * b.innings);
  // Last 10 innings: a slot he has taken in 5+ of them is his current role even if the 36 months say otherwise.
  const r = b.recent, rc = r ? { top: r.top, middle: r.middle, finisher: r.finisher } : null;
  const recentBest = r && rc && r.innings >= 5 ? order.filter((k) => rc[k] >= 5 && !best.includes(k)) : [];
  return { innings: b.innings, best, also, counts, recentBest, recent: r && rc ? { innings: r.innings, counts: rc, from: r.from } : null };
}
export const slotOf = (q: Requirement): Slot | null => (q.bat === "opener" || q.bat === "top" ? "top" : q.bat === "middle" ? "middle" : q.bat === "finisher" ? "finisher" : null);
export function slotText(s: Slots): string {
  const part = (k: Slot) => `${SLOT_LABEL[k]} (${s.counts[k]} of ${s.innings})`;
  const recent = s.recentBest.length && s.recent ? `; recently moved to ${s.recentBest.map((k) => `${SLOT_LABEL[k]} (${s.recent!.counts[k]} of his last ${s.recent!.innings})`).join(", ")}` : "";
  return `best at ${s.best.map(part).join(" and ")}${s.also.length ? `; can also bat ${s.also.map(part).join(", ")}` : ""}${recent}`;
}

/** The record figure a role is judged on, beside the league figure for the same overs. */
export interface Metric { label: string; value: number; league: number | null; balls: number; lowerIsBetter: boolean; source: "record" | "audit" }

/** One bowling and/or one batting figure for this role: the named phase, or all overs he bowled (ball-weighted). */
export function keyMetrics(p: RegistryPlayer, q: Requirement): Metric[] {
  const out: Metric[] = [];
  const phases = p.role?.phases ?? [];
  const row = (k: keyof typeof PHASE_ROW) => phases.find((x) => x.phase === PHASE_ROW[k]);
  const s1 = p.external?.season1 as Season;
  if (q.discipline === "bowl" || q.discipline === "ar") {
    const named = q.phase && q.phase !== "multi" ? row(q.phase)?.bowling : null;
    if (named && named.balls >= 24) out.push({ label: `${PHASE_ROW[q.phase as keyof typeof PHASE_ROW]} economy`, value: named.economy, league: named.leagueEconomy, balls: named.balls, lowerIsBetter: true, source: "record" });
    else if (!named) {
      const rows = (q.bowl === "spin" ? [row("mid")] : [row("pp"), row("mid"), row("death")]).map((x) => x?.bowling).filter((b): b is NonNullable<typeof b> => !!b && b.balls > 0);
      const balls = rows.reduce((a, b) => a + b.balls, 0);
      if (balls >= 24) out.push({ label: q.bowl === "spin" ? "Overs 7-15 economy" : "Economy, all overs bowled", value: +(rows.reduce((a, b) => a + b.economy * b.balls, 0) / balls).toFixed(2), league: +(rows.reduce((a, b) => a + b.leagueEconomy * b.balls, 0) / balls).toFixed(2), balls, lowerIsBetter: true, source: "record" });
      else if (s1?.bowling && s1.bowling.balls >= 24) out.push({ label: "Economy, whole match (verified audit)", value: +((s1.bowling.runs / s1.bowling.balls) * 6).toFixed(2), league: null, balls: s1.bowling.balls, lowerIsBetter: true, source: "audit" });
    }
  }
  if (q.discipline !== "bowl" && q.bat) {
    const k = q.bat === "opener" ? "pp" : q.bat === "finisher" ? "death" : "mid";
    const b = row(k)?.batting;
    if (b && b.balls >= 24) out.push({ label: `${PHASE_ROW[k]} strike rate`, value: b.strikeRate, league: b.leagueStrikeRate, balls: b.balls, lowerIsBetter: false, source: "record" });
    else if (s1?.batting && s1.batting.balls >= 24) out.push({ label: "Strike rate, whole match (verified audit)", value: +((s1.batting.runs / s1.batting.balls) * 100).toFixed(1), league: null, balls: s1.batting.balls, lowerIsBetter: false, source: "audit" });
  }
  return out;
}

export interface Suitability { score: number; evidence: "record" | "profile" | "owner"; reasons: string[]; slotFit?: "best" | "recent" | "flex"; bench?: number;
  /** Rank on the approved V10 board for THIS mandate (never the player's best rank on an unrelated board). */
  v10?: { board: string; rank: number; userAdded: boolean } }
/** Sort key: fit plus the owner benchmark bonus. Credibility lines (50, 45) still use the fit alone. */
export const rankKey = (s: Suitability) => s.score + (s.bench ?? 0);

/** 0–100 suitability for one requirement, from the player's own phase record. Null when ineligible. */
/** opts.owner false: ignore the owner's showcase evidence (the price simulation does, so valuations are not moved by it). */
/** The owner's role corrections remove a role; the owner's benchmark adds a bounded sort bonus (`bench`), never to the fit. */
export function suitability(p: RegistryPlayer, q: Requirement, opts: { owner?: boolean } = {}): Suitability | null {
  if (NOT_RECOMMENDED.has(p.listSrNo)) return null;
  // A scouting caution ("not automatically a proven finisher") never removes a player the approved board ranks for this mandate.
  const approved = boardKeysForRequirement(q).some((k) => getV10Rank(p.listSrNo, k) != null);
  if (opts.owner !== false && !approved && notPreferred(p.listSrNo, q)) return null;
  const s = fitCore(p, q, opts);
  const b = s && opts.owner !== false ? benchmarkFor(p.listSrNo, q) : null;
  const out = b ? { ...s!, bench: b.bonus, reasons: [b.label, ...s!.reasons] } : s;
  if (!out) return null;
  const bKeys = boardKeysForRequirement(q);
  for (const k of bKeys) {
    const rk = getV10Rank(p.listSrNo, k);
    if (rk != null) {
      const v10Bonus = Math.max(0, 14 - Math.floor((rk - 1) / 3));
      const b = getV10Board(k), addedNote = isV10Added(p.listSrNo, k) ? " · Alternative Role" : "";
      // Board membership decides the pool (mandate-pool.ts); the fit score keeps its meaning as evidence strength, so demand and
      // competition (which treat 50+ as a credible, actionable fit) are not inflated by thin-evidence board members.
      return {
        ...out,
        bench: (out.bench ?? 0) + v10Bonus,
        reasons: [`CricField Tactical Rank #${rk} in ${b ? `${b.role} (${b.nationality})` : k}${addedNote}`, ...out.reasons],
        v10: { board: k, rank: rk, userAdded: isV10Added(p.listSrNo, k) },
      };
    }
  }
  return out;
}

function fitCore(p: RegistryPlayer, q: Requirement, opts: { owner?: boolean } = {}): Suitability | null {
  if (!eligible(p, q)) return null;
  // The owner's collected evidence for this role: stands in for a missing record and is the prior a thin record shrinks to.
  const own = opts.owner === false ? null : ownerRoleScore(p.listSrNo, q);
  const ownReason = own?.label ?? "";
  const byOwner = (base: Suitability): Suitability => (own ? { score: clamp(own.fit), evidence: "owner", reasons: [ownReason, ...base.reasons] } : base);
  if (q.either && q.discipline === "ar" && playingSpecialism(p) !== "ALL-ROUNDER") {
    const s = fitCore(p, { ...q, discipline: "bat", bowl: null, spin: null, leftArm: false, phase: null, either: false }, opts);
    return s && { ...s, reasons: [`Batting pathway of an either/or role: judged as a specialist ${q.bat ?? "batter"}`, ...s.reasons] };
  }
  const parts: number[] = [];
  const reasons: string[] = [];
  const phases = p.role?.phases ?? [];
  const row = (k: keyof typeof PHASE_ROW) => phases.find((x) => x.phase === PHASE_ROW[k]);
  const bowlsInReq = q.discipline === "bowl" || q.discipline === "ar";
  if (bowlsInReq) {
    const total = phases.reduce((a, x) => a + (x.bowling?.balls ?? 0), 0);
    const want = q.phase === "multi" || !q.phase ? (["pp", "mid", "death"] as const).filter((k) => q.bowl !== "spin" || k === "mid") : [q.phase];
    for (const k of want) {
      const b = row(k)?.bowling;
      if (!b || b.balls < 48) continue;
      // +10% cheaper than league → +25, shrunk toward league for small samples (half weight at 120 balls).
      const edge = ((b.leagueEconomy - b.economy) / b.leagueEconomy) * (b.balls / (b.balls + 120));
      parts.push(clamp(55 + edge * 250));
      reasons.push(`${PHASE_ROW[k]}: econ ${b.economy} vs league ${b.leagueEconomy} (${b.balls} balls)`);
    }
    if (q.phase && q.phase !== "multi" && total >= 60) {
      const share = (row(q.phase)?.bowling?.balls ?? 0) / total;
      if (share >= 0.3) parts.push(70); else if (share < 0.12 && !q.phaseFlexible) parts.push(35);
      reasons.push(`${Math.round(share * 100)}% of his overs in ${PHASE_ROW[q.phase]}`);
    }
  }
  let bowled = parts.length > 0; // only the bowling block has pushed so far
  const nBowl = parts.length; // parts[0..nBowl) are bowling; the batting part (if any) comes next
  const bowlBalls = phases.reduce((a, x) => a + (x.bowling?.balls ?? 0), 0);
  const batsInReq = q.discipline !== "bowl";
  let batted = false, batBelowLeague = false;
  if (batsInReq && q.bat) {
    const k = q.bat === "opener" ? "pp" : q.bat === "finisher" ? "death" : "mid";
    const b = row(k)?.batting;
    if (b && b.balls >= 60) {
      parts.push(clamp(55 + (b.strikeRate / b.leagueStrikeRate - 1) * (b.balls / (b.balls + 150)) * 200)); // shrunk like bowling
      batted = true;
      batBelowLeague = b.strikeRate < b.leagueStrikeRate;
      reasons.push(`${PHASE_ROW[k]}: SR ${b.strikeRate} vs league ${b.leagueStrikeRate} (${b.balls} balls)`);
    }
  }
  const lean = arLean(p);
  if (lean) reasons.push(lean);
  const jobs = p.role?.jobs.main ?? [];
  const jobWanted = q.phase === "pp" ? "New ball" : q.phase === "death" ? "Death" : q.bat === "finisher" ? "Finisher" : q.bat === "opener" ? "Top order" : q.bat === "middle" ? "Middle order" : q.bowl === "spin" ? "Middle overs" : null;
  let bonus = 0;
  if (jobWanted && jobs.includes(jobWanted)) { bonus += 8; reasons.push(`Main job: ${jobWanted}`); }
  if (p.pressure.status === "computed") {
    const pr = bowlsInReq && q.discipline !== "ar" ? p.pressure.bowling : batsInReq && q.discipline === "bat" ? p.pressure.batting : p.pressure.bowling.status === "qualified" ? p.pressure.bowling : bowled ? p.pressure.batting : p.pressure.bowling;
    if (pr.status === "qualified") { parts.push(clamp(55 + pr.adjustedPer100 * 1.5)); reasons.push(`Under pressure: ${pr.adjustedPer100 > 0 ? "+" : ""}${pr.adjustedPer100} per 100 balls vs expected`); }
  }
  const fit = p.fit?.teams.find((t) => t.team === q.team);
  if (fit?.entersBestSide) { bonus += 10; reasons.push(`Enters ${q.team}'s best XI on the composition model`); }
  // No phase record: the owner's verified audit gives whole-match totals only. Compare them with the audit pool and
  // shrink twice as hard as a phase record, since a whole-match number cannot say which overs he bowled or batted.
  const s1 = p.external?.season1 as Season;
  const bench = s1 && ((bowlsInReq && !bowled) || (batsInReq && q.bat && !batted)) ? benchmarks() : null;
  if (bench && s1) {
    const b = s1.bowling;
    if (bowlsInReq && !bowled && b && b.balls >= 120 && bench.economy) {
      bowled = true;
      const econ = (b.runs / b.balls) * 6;
      parts.push(clamp(55 + ((bench.economy - econ) / bench.economy) * (b.balls / (b.balls + 240)) * 250));
      reasons.push(`Whole-match record (verified audit): econ ${econ.toFixed(2)} vs audit pool ${bench.economy.toFixed(2)}, ${b.wickets} wkts in ${b.balls} balls; no phase split`);
    }
    const t = s1.batting;
    if (batsInReq && q.bat && !batted && t && t.balls >= 60 && bench.strikeRate) {
      const sr = (t.runs / t.balls) * 100;
      parts.push(clamp(55 + (sr / bench.strikeRate - 1) * (t.balls / (t.balls + 300)) * 200));
      batted = true;
      reasons.push(`Whole-match record (verified audit): SR ${sr.toFixed(1)} vs audit pool ${bench.strikeRate.toFixed(1)} (${t.balls} balls); no phase split`);
    }
  }
  // An all-rounder role needs a bowling record: batting alone must not fill it (below 50 = not a fit). Specialist
  // bowler roles keep the profile fallback, since recent domestic T20 is missing from the warehouse.
  if (q.discipline === "ar" && !bowled) return byOwner({ score: Math.min(45, clamp(38 + bonus)), evidence: "profile", reasons: [...reasons, `Too little bowling to judge for an all-rounder role (${bowlBalls} balls in the window)`] });
  // Batting roles: judge him for his best slot only. Batting elsewhere is shown, never scored as a fit.
  const want = q.discipline !== "bowl" ? slotOf(q) : null, sl = want ? battingSlots(p) : null;
  let slotFit: Suitability["slotFit"];
  if (want && sl) {
    const deathBat = row("death")?.batting;
    // A No. 4-5 batter with a real death-overs record can finish; shown as a conditional match, not a specialist.
    const flexFinisher = want === "finisher" && sl.best.includes("middle") && !!deathBat && deathBat.balls >= 60 && deathBat.strikeRate >= deathBat.leagueStrikeRate;
    slotFit = sl.best.includes(want) ? "best" : sl.recentBest.includes(want) ? "recent" : flexFinisher ? "flex" : undefined;
    if (!slotFit) return { score: Math.min(45, clamp(38 + bonus)), evidence: "profile", reasons: [`Bats ${slotText(sl)}: assessed for that slot, not ${SLOT_LABEL[want]}`, ...reasons] };
    reasons.push(`Batting slot: ${slotText(sl)}`);
    if (slotFit === "flex") reasons.push(`Middle-order batter who finishes: death-overs SR ${deathBat!.strikeRate} vs league ${deathBat!.leagueStrikeRate} (${deathBat!.balls} balls)`);
  }
  // A finisher role needs a finishing record (60+ balls at the death, or the verified audit's batting).
  if (q.bat === "finisher" && !batted) return byOwner({ score: Math.min(45, clamp(38 + bonus)), evidence: "profile", reasons: [...reasons, "Too little batting at the death to judge as a finisher"] });
  if (!parts.length) return byOwner({ score: clamp(38 + bonus), evidence: "profile", reasons: reasons.length ? reasons : ["Profile match only: too little phase record to judge"] });
  // Reliability: shrink the whole score toward just under the fit line by how much record backs the role's key figure
  // (half weight at 300 balls bowling / 400 batting; the verified audit counts as half, having no phase split).
  // Share-of-overs, pressure and bonus parts are not sample-adjusted on their own, so a 42-ball spell cannot look proven.
  // All-rounder roles with a batting job: batting is one whole skill, not one part beside up to three bowling parts.
  // Batting-led roles ("batting AR", middle-order) weigh it 65%, finishing ARs 50%.
  const batW = arBattingWeight(q);
  let mean = parts.reduce((a, b) => a + b, 0) / parts.length;
  if (batW != null && nBowl > 0 && parts.length > nBowl && batted && !bench) {
    const bowlMean = parts.slice(0, nBowl).reduce((a, b) => a + b, 0) / nBowl, rest = parts.slice(nBowl + 1);
    mean = (2 * ((1 - batW) * bowlMean + batW * parts[nBowl]) + rest.reduce((a, b) => a + b, 0)) / (2 + rest.length);
  }
  const raw = mean + bonus;
  const ms = keyMetrics(p, q);
  const w = ms.length ? ms.reduce((acc, m) => { const n = m.source === "audit" ? m.balls / 2 : m.balls; return acc + n / (n + (m.lowerIsBetter ? 300 : 400)); }, 0) / ms.length : 0;
  const prior = own?.fit ?? RELIABILITY_PRIOR;
  const score = clamp(prior + (Math.min(100, raw) - prior) * w);
  if (own && w < 0.9) reasons.push(ownReason);
  const n = Math.max(0, ...ms.map((m) => m.balls));
  if (w < 0.5) reasons.push(`Small sample: ${n ? `${n} balls` : "no figure"} for this role's key figure, so the fit leans on ${own ? "the scouting assessment" : "a line just under credible"} until he shows more`);
  // The batting job is why the role exists: below-league batting there cannot be a credible (50+) fit.
  if (batW != null && batBelowLeague && score >= 50) return { score: 49, evidence: "record", reasons: [...reasons, "Batting below the league in the role's overs: held under the fit line for a batting job"], slotFit };
  return { score, evidence: "record", reasons, slotFit };
}

/** Share of an all-rounder role's fit that comes from batting, or null when the role has no batting job. */
export function arBattingWeight(q: Requirement): number | null {
  if (q.discipline !== "ar" || !q.bat || q.either) return null;
  return /batting|batter/.test((q.role ?? "").toLowerCase()) || q.bat === "middle" || q.bat === "top" ? 0.65 : 0.5;
}

export type Group = "direct" | "conditional" | "development" | "structural" | "thin";
export const GROUP_ORDER: Group[] = ["direct", "conditional", "development", "structural", "thin"];
export const GROUP_LABEL: Record<Group, string> = { direct: "Direct role match", conditional: "Conditional match", development: "Development prospect", structural: "Structural alternative", thin: "Insufficient evidence" };
/**
 * Why a candidate is on the list, kept apart so one ranking never mixes them. Structural: does a different job that
 * covers the need another way (a bowling-first all-rounder for a finishing all-rounder role). Never a direct match.
 */
export function candidateGroup(p: RegistryPlayer, q: Requirement, s: Suitability): { group: Group; pathway: string } {
  const f = functionalRole(p);
  const slot = slotOf(q);
  const listed = p.specialism === "WICKETKEEPER" ? "Keeper-batter" : p.specialism.charAt(0) + p.specialism.slice(1).toLowerCase();
  const pathway = [f?.type ?? `Listed ${listed.toLowerCase()} (under 8 logged T20s)`, slot && q.discipline !== "bowl" ? SLOT_LABEL[slot] : null].filter(Boolean).join(" · ");
  const battingJob = q.discipline === "ar" && (q.bat === "finisher" || q.bat === "middle");
  const bowlerType = f && (f.type === "Bowler with secondary batting" || f.type === "Specialist bowler");
  if (q.discipline === "ar" && playingSpecialism(p) === "ALL-ROUNDER" && f && (bowlerType || (battingJob && f.type === "Bowling-first all-rounder")))
    return { group: "structural", pathway: `${f.type}: covers the bowling, not the ${q.bat === "finisher" ? "finishing" : q.bat === "middle" ? "middle-order" : "all-rounder's"} batting` };
  if (q.discipline === "ar" && f && (f.type === "Specialist batter" || f.type === "Batter with secondary bowling") && !q.either)
    return { group: "structural", pathway: `${f.type}: covers the batting, not a bowling quota` };
  if (s.evidence === "profile") return { group: (p.age ?? 99) <= 23 ? "development" : "thin", pathway };
  if (s.score < 50 || s.slotFit === "flex" || s.slotFit === "recent") return { group: (p.age ?? 99) <= 23 && s.score < 55 ? "development" : "conditional", pathway };
  return { group: "direct", pathway };
}

/** The Nexus role group a mandate fills: batter, wicketkeeper, all-rounder, pace or spin. */
export const nexusGroup = (q: Pick<Requirement, "discipline" | "bowl">) =>
  q.discipline === "bat" ? "batter" : q.discipline === "wk" ? "wicketkeeper" : q.discipline === "ar" ? "all-rounder" : q.bowl === "spin" ? "spin" : "pace";
