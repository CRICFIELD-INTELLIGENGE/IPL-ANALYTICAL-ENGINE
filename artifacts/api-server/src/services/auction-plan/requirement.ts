// Mandate → structured requirement → per-player suitability. A player is judged by the problem he solves
// (powerplay pacer vs death specialist), not by his registered auction set. Pure: no I/O.
import type { RegistryPlayer } from "../auction-2027/registry";

export type Priority = "P0" | "P1" | "P2";
/** Mandate priority weights, shared by Squad HQ budgets, Scout Lab need and Nexus agents. */
export const PRIO_W = { P0: 1, P1: 0.75, P2: 0.5 } as const;
export interface Mandate { id: string; role: string; nationality: string; priority: string; replacing?: string; deployment: string; gapType: string }
export interface Requirement {
  mandateId: string; team: string; priority: Priority; role: string; deployment: string; gapType: string;
  overseas: boolean;
  discipline: "bat" | "bowl" | "ar" | "wk";
  bowl: "pace" | "spin" | null;
  spin: "leg" | "wrist" | "off" | "left" | null;
  leftArm: boolean;
  phase: "pp" | "mid" | "death" | "multi" | null;
  phaseFlexible: boolean;     // "death or all-phase": the named phase is preferred, any other is acceptable
  bat: "opener" | "top" | "middle" | "finisher" | null;
  wkCapable: boolean;
  young: boolean;
  startingXi: boolean;        // Starting XI hole vs backup / rotation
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
  const bat = /opener|opening/.test(r) ? "opener" : /finish|power hitter|lower-order/.test(r) ? "finisher" : /no\. 3\/4|top\/middle|no\. 1/.test(r) ? "top" : /middle-order|no\. 4|batter/.test(r) && discipline !== "bowl" ? "middle" : null;
  return {
    mandateId: m.id, team, priority: (["P0", "P1", "P2"].includes(m.priority) ? m.priority : "P2") as Priority, role: m.role, deployment: m.deployment, gapType: m.gapType,
    overseas: m.nationality === "OS", discipline, bowl, spin, leftArm: /left-arm/.test(r), phase, phaseFlexible, bat, wkCapable, young: /young/.test(r),
    startingXi: /starting xi|no\. ?\d/.test(d) && !/backup|cover|rotation|competition/.test(d),
  };
}

const style = (p: RegistryPlayer) => (p.bowlingStyle ?? "").toLowerCase();
export const isPace = (p: RegistryPlayer) => /fast|medium/.test(style(p));
export const isSpin = (p: RegistryPlayer) => /spin|orthodox|unorthodox/.test(style(p));

/** The official category, corrected only when 8+ logged T20s clearly contradict it: a listed batter who bowls
 * in half his matches (2+ overs a game) also counts as an all-rounder; a listed all-rounder who bowls in under a fifth counts as a batter. */
export function playingSpecialism(p: RegistryPlayer): string {
  const log = p.form?.log ?? [];
  if (log.length < 8 || (p.specialism !== "BATTER" && p.specialism !== "ALL-ROUNDER")) return p.specialism;
  const bowled = log.filter((m) => (m.bowling?.balls ?? 0) > 0).length / log.length;
  const overs = log.reduce((a, m) => a + (m.bowling?.balls ?? 0), 0) / 6 / log.length;
  if (p.specialism === "BATTER" && bowled >= 0.5 && overs >= 2 && p.bowlingStyle) return "ALL-ROUNDER";
  if (p.specialism === "ALL-ROUNDER" && bowled < 0.2) return "BATTER";
  return p.specialism;
}

/** Hard eligibility: wrong nationality slot, discipline or bowling type means the player cannot fill the mandate. */
export function eligible(p: RegistryPlayer, q: Requirement): boolean {
  if (p.overseas !== q.overseas || p.retentionConflict) return false;
  const s = playingSpecialism(p);
  const bowlsRightType = () => {
    if (q.bowl === "pace" && !isPace(p)) return false;
    if (q.bowl === "spin" && !isSpin(p)) return false;
    if (q.bowl === null && q.discipline !== "bat" && q.discipline !== "wk" && !isPace(p) && !isSpin(p)) return false;
    const st = style(p);
    if (q.spin === "leg" && !/leg spin/.test(st)) return false;
    if (q.spin === "wrist" && !/leg spin|unorthodox/.test(st)) return false;
    if (q.spin === "off" && !/off spin/.test(st)) return false;
    if (q.leftArm && !/^left arm/.test(st)) return false;
    return true;
  };
  if (q.discipline === "bowl") return (s === "BOWLER" || s === "ALL-ROUNDER") && bowlsRightType();
  if (q.discipline === "ar") return s === "ALL-ROUNDER" && bowlsRightType();
  if (q.discipline === "wk") return s === "WICKETKEEPER";
  if (q.wkCapable && s !== "WICKETKEEPER") return false;
  if (q.young && (p.age ?? 99) > 24) return false;
  return s === "BATTER" || s === "WICKETKEEPER" || (s === "ALL-ROUNDER" && (q.bat === "finisher" || q.bat === "middle"));
}

const PHASE_ROW = { pp: "Overs 1-6", mid: "Overs 7-15", death: "Overs 16-20" } as const;
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export interface Suitability { score: number; evidence: "record" | "profile"; reasons: string[] }

/** 0–100 suitability for one requirement, from the player's own phase record. Null when ineligible. */
export function suitability(p: RegistryPlayer, q: Requirement): Suitability | null {
  if (!eligible(p, q)) return null;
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
  const batsInReq = q.discipline !== "bowl";
  if (batsInReq && q.bat) {
    const k = q.bat === "opener" ? "pp" : q.bat === "finisher" ? "death" : "mid";
    const b = row(k)?.batting;
    if (b && b.balls >= 60) {
      parts.push(clamp(55 + (b.strikeRate / b.leagueStrikeRate - 1) * (b.balls / (b.balls + 150)) * 200)); // shrunk like bowling
      reasons.push(`${PHASE_ROW[k]}: SR ${b.strikeRate} vs league ${b.leagueStrikeRate} (${b.balls} balls)`);
    }
  }
  const jobs = p.role?.jobs.main ?? [];
  const jobWanted = q.phase === "pp" ? "New ball" : q.phase === "death" ? "Death" : q.bat === "finisher" ? "Finisher" : q.bat === "opener" ? "Top order" : q.bat === "middle" ? "Middle order" : q.bowl === "spin" ? "Middle overs" : null;
  let bonus = 0;
  if (jobWanted && jobs.includes(jobWanted)) { bonus += 8; reasons.push(`Main job: ${jobWanted}`); }
  if (p.pressure.status === "computed") {
    const pr = bowlsInReq && q.discipline !== "ar" ? p.pressure.bowling : batsInReq && q.discipline === "bat" ? p.pressure.batting : p.pressure.bowling.status === "qualified" ? p.pressure.bowling : p.pressure.batting;
    if (pr.status === "qualified") { parts.push(clamp(55 + pr.adjustedPer100 * 1.5)); reasons.push(`Under pressure: ${pr.adjustedPer100 > 0 ? "+" : ""}${pr.adjustedPer100} per 100 balls vs expected`); }
  }
  const fit = p.fit?.teams.find((t) => t.team === q.team);
  if (fit?.entersBestSide) { bonus += 10; reasons.push(`Enters ${q.team}'s best XI on the composition model`); }
  if (!parts.length) return { score: clamp(38 + bonus), evidence: "profile", reasons: reasons.length ? reasons : ["Profile match only: too little phase record to judge"] };
  return { score: clamp(parts.reduce((a, b) => a + b, 0) / parts.length + bonus), evidence: "record", reasons };
}
