// Detailed classification of the 282 official auction candidates, and the player × franchise role matrix.
// Every tag carries its basis: "record" (his own match data, 36-month window), "list" (official auction list),
// "adaptation" (a position or job he has not done but his phase record supports — never counted as demonstrated).
// Raw batting evidence comes from data/auction-2027/player-evidence.json (scripts/auction-2027/build-player-evidence.ts).
import { AUCTION_PROCEDURE } from "../auction-plan/auction-procedure";
import fs from "node:fs";
import path from "node:path";
import { getRegistry, registryPath, type RegistryPlayer } from "./registry";
import { functionalRole, isPace, isSpin, suitability } from "../auction-plan/requirement";
import { teamPlans } from "../auction-plan/plan";
import { provenInactive } from "../auction-nexus/build";
import { getAllV10Boards, getPlayerV10Profile, getV10Meta, type PlayerV10Profile } from "./v10-rankings";

export type Basis = "record" | "list" | "adaptation";
export interface Tag { tag: string; basis: Basis; note?: string }
type Split = { balls: number; runs: number; dots: number; fours: number; sixes: number };
interface Evidence { listSrNo: number; key: number | null; pos?: Record<string, number>; careerPos?: Record<string, number>; careerLast?: string | null; recentPos?: number[]; bat?: Record<string, Split>; comps?: { window: Record<string, number>; career: Record<string, number> } }
interface EvidenceFile { registryVersion: string; window: { from: string; to: string }; league: Record<string, Split>; players: Evidence[] }

export const DEFINITIONS = {
  window: "36 months to the registry cutoff, men's T20 and T20I in the warehouse, super overs excluded",
  slots: "Opener = positions 1-2, then No. 3 … No. 6, No. 7 and lower. Demonstrated when ≥25% of his innings (≥3) are there and he has ≥5 innings; occasional at ≥10% (≥2).",
  adaptation: "A slot next to his demonstrated range, suggested only when the matching phase record is ≥10% above league strike rate on enough balls (overs 1-6 ≥60 balls for opener, overs 7-15 ≥120 for No. 3-4, overs 16-20 ≥60 for No. 6-7). Not demonstrated; never counted as his role.",
  tactical: "Needs ≥150 balls. Aggressor: SR ≥115% and boundary rate ≥120% of league. Anchor: ≥20 balls an innings and SR <110% of league. Accumulator: dot rate ≤90% and boundary rate ≤105% of league. Spin basher / pace hitter: SR ≥120% of league against that type on ≥100 balls where the bowler type is known (about 30% of league balls). Finisher: overs 16-20 SR ≥110% of league on ≥60 balls and ≥40% of innings at No. 5-8. Floating: ≥10 innings, no slot over 45%, three slots at ≥15%.",
  bowling: "Phase jobs from balls bowled (≥60): powerplay ≥35%, middle overs ≥35%, death ≥30%, all-phase when each phase is ≥20%. Bowling style comes from the official list. Swing, seam and express pace are not classified: they need ball-tracking data the warehouse does not have.",
  experience: "International proven: ≥20 T20I caps or ≥40 Test+ODI caps. International emerging: 1-19 international caps, age ≤27. IPL proven: ≥30 IPL caps. IPL emerging: 1-29 IPL caps, age ≤27. Domestic experienced: uncapped, age ≥25, ≥25 career T20s in the warehouse. Domestic raw talent: uncapped, age ≤24, <25 career T20s. Age ≤22 prospect: by age only (U19/U23 selections are not in the data). Cross-format prospect: ≥10 Test+ODI caps, <20 T20I and <20 IPL caps, <15 T20s in the window. Comeback: last match ≥365 days ago after ≥20 IPL or T20I caps.",
  evidence: "record: any match data (a linked Cricsheet record or CricField's verified audit scorecards). profile: no match data at all; list data only. Small samples are not a separate label: each fit score shrinks them on its own.",
  matrix: "Deployment = the open P0-P2 mandate he suits best (suitability ≥50, same engine as Auction Strategy). Other suitable mandates are alternatives and are not counted. Ceiling = that mandate's walk-away budget (a model estimate). XI entry and incumbents come from the squad optimiser on IPL record only.",
} as const;

const SLOTS = ["Opener", "No. 3", "No. 4", "No. 5", "No. 6", "No. 7 and lower"] as const;
type Slot = (typeof SLOTS)[number];
const slotOf = (pos: number): Slot => (pos <= 2 ? "Opener" : pos >= 7 ? "No. 7 and lower" : SLOTS[pos - 2]);
const sum = (s: Split[]) => s.reduce((a, x) => ({ balls: a.balls + x.balls, runs: a.runs + x.runs, dots: a.dots + x.dots, fours: a.fours + x.fours, sixes: a.sixes + x.sixes }), { balls: 0, runs: 0, dots: 0, fours: 0, sixes: 0 });
const sr = (s: Split) => (100 * s.runs) / s.balls, bnd = (s: Split) => (s.fours + s.sixes) / s.balls, dot = (s: Split) => s.dots / s.balls;
const pct = (v: number) => `${Math.round(v * 100)}%`;

export interface Classification {
  listSrNo: number; name: string; set: string; evidence: "record" | "profile" | "owner";
  batting: { innings: number; period: "window" | "career"; periodNote: string | null; slots: { slot: Slot; share: number; basis: Basis; level: "primary" | "regular" | "occasional" | "adaptation" }[]; recentShift: string | null; tactical: Tag[] };
  bowling: { balls: number; jobs: Tag[]; style: Tag[] };
  allRounder: Tag | null;
  recruitment: "Indian capped" | "Indian uncapped" | "Overseas capped" | "Overseas uncapped" | "Associate";
  experience: Tag[];
  availability: { lastMatchDaysAgo: number | null; note: string };
  formats: { window: Record<string, number>; career: Record<string, number> };
  v10: PlayerV10Profile;
}

export function classify(p: RegistryPlayer, ev: Evidence | undefined, league: Record<string, Split>): Classification {
  const phases = p.role?.phases ?? [];
  const ph = (i: number) => phases[i];
  // Window positions; for a comeback player with under 5 window innings, his career positions, labelled as such.
  const winInnings = Object.values(ev?.pos ?? {}).reduce((a, b) => a + b, 0);
  const useCareer = winInnings < 5 && Object.values(ev?.careerPos ?? {}).reduce((a, b) => a + b, 0) >= 5;
  const pos = (useCareer ? ev?.careerPos : ev?.pos) ?? {};
  const innings = Object.values(pos).reduce((a, b) => a + b, 0);
  const bowlBalls = phases.reduce((a, x) => a + (x.bowling?.balls ?? 0), 0);

  // Batting slots: demonstrated from exact positions, or tactical-master fallback when Cricsheet < 5 innings.
  const bySlot = new Map<Slot, number>();
  for (const [k, n] of Object.entries(pos)) bySlot.set(slotOf(Number(k)), (bySlot.get(slotOf(Number(k))) ?? 0) + n);
  const slots: Classification["batting"]["slots"] = [];
  if (innings >= 5) {
    const ranked = [...bySlot].sort((a, b) => b[1] - a[1]);
    ranked.forEach(([slot, n], i) => {
      const share = n / innings;
      if (share >= 0.25 && n >= 3) slots.push({ slot, share, basis: "record", level: i === 0 ? "primary" : "regular" });
      else if (share >= 0.1 && n >= 2) slots.push({ slot, share, basis: "record", level: "occasional" });
    });
  } else if (p.tactical) {
    const seenTacSlots = new Set<Slot>();
    const mapTacBat = (list: string[], basis: Basis, level: "primary" | "adaptation") => {
      const text = list.join(" ");
      const addSlot = (slot: Slot) => {
        if (!seenTacSlots.has(slot)) {
          seenTacSlots.add(slot);
          slots.push({ slot, share: 0, basis, level });
        }
      };
      if (/\b1\b|\b2\b|1[–-]2|opener/i.test(text)) addSlot("Opener");
      if (/\b3\b|2[–-]3|1[–-]3|top/i.test(text)) addSlot("No. 3");
      if (/\b4\b|3[–-]4|4[–-]5/i.test(text)) addSlot("No. 4");
      if (/\b5\b|4[–-]5|5[–-]6/i.test(text)) addSlot("No. 5");
      if (/\b6\b|5[–-]7|6[–-]7/i.test(text)) addSlot("No. 6");
      if (/\b7\b|\b8\b|6[–-]8|7[–-]8|lower|finish/i.test(text)) addSlot("No. 7 and lower");
    };
    mapTacBat(p.tactical.primaryBatPositions, "list", "primary");
    mapTacBat(p.tactical.altBatPositions, "adaptation", "adaptation");
  }
  // Adaptations: a neighbouring slot his phase strike rate supports, never his role.
  const shown = new Set(slots.map((s) => s.slot));
  const strong = (i: number, minBalls: number) => { const b = ph(i)?.batting; return !!b && b.balls >= minBalls && b.strikeRate >= b.leagueStrikeRate * 1.1; };
  const idx = slots.length ? Math.min(...slots.filter((s) => s.level !== "occasional").map((s) => SLOTS.indexOf(s.slot))) : -1;
  const adapt = (slot: Slot, ok: boolean) => { if (ok && !shown.has(slot) && idx >= 0 && Math.abs(SLOTS.indexOf(slot) - idx) <= 2) slots.push({ slot, share: 0, basis: "adaptation", level: "adaptation" }); };
  adapt("Opener", strong(0, 60));
  adapt("No. 3", strong(1, 120));
  adapt("No. 4", strong(1, 120));
  adapt("No. 6", strong(2, 60));
  const sr3 = ph(2)?.batting;
  const rec = ev?.recentPos ?? [];
  let recentShift: string | null = null;
  if (rec.length >= 6 && slots[0]?.basis === "record") {
    const counts = new Map<Slot, number>(); for (const x of rec) counts.set(slotOf(x), (counts.get(slotOf(x)) ?? 0) + 1);
    const [top, n] = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (top !== slots[0].slot && n / rec.length >= 0.6) recentShift = `${n} of his last ${rec.length} innings at ${top} (36-month primary: ${slots[0].slot})`;
  }

  // Tactical batting type.
  const tactical: Tag[] = [];
  const all = sum(Object.values(ev?.bat ?? {})), lg = sum(Object.values(league));
  if (all.balls >= 150) {
    if (sr(all) >= sr(lg) * 1.15 && bnd(all) >= bnd(lg) * 1.2) tactical.push({ tag: "Aggressor", basis: "record", note: `SR ${sr(all).toFixed(0)} vs ${sr(lg).toFixed(0)}, boundary ${pct(bnd(all))} vs ${pct(bnd(lg))}` });
    if (innings && all.balls / innings >= 20 && sr(all) < sr(lg) * 1.1) tactical.push({ tag: "Anchor", basis: "record", note: `${(all.balls / innings).toFixed(0)} balls an innings at SR ${sr(all).toFixed(0)}` });
    if (dot(all) <= dot(lg) * 0.9 && bnd(all) <= bnd(lg) * 1.05) tactical.push({ tag: "Accumulator", basis: "record", note: `dot ${pct(dot(all))} vs ${pct(dot(lg))}` });
    for (const [type, label] of [["spin", "Spin basher"], ["pace", "Pace hitter"]] as const) {
      const s = ev?.bat?.[type], l = league[type];
      if (s && l && s.balls >= 100 && sr(s) >= sr(l) * 1.2) tactical.push({ tag: label, basis: "record", note: `SR ${sr(s).toFixed(0)} vs ${type} (league ${sr(l).toFixed(0)}, ${s.balls} balls with known bowler type)` });
    }
  }
  const lowShare = innings ? [5, 6, 7, 8].reduce((a, k) => a + (pos[k] ?? 0), 0) / innings : 0;
  if (sr3 && sr3.balls >= 60 && sr3.strikeRate >= sr3.leagueStrikeRate * 1.1 && lowShare >= 0.4) tactical.push({ tag: "Finisher", basis: "record", note: `overs 16-20 SR ${sr3.strikeRate} vs ${sr3.leagueStrikeRate}` });
  if (innings >= 10) {
    const shares = [...bySlot.values()].map((n) => n / innings);
    if (Math.max(...shares) <= 0.45 && shares.filter((s) => s >= 0.15).length >= 3) tactical.push({ tag: "Floating batter", basis: "record", note: `${bySlot.size} different slots` });
  }
  if (p.specialism === "WICKETKEEPER") {
    const stumped = (p.form?.log ?? []).some((m) => m.stumpings > 0);
    tactical.push({ tag: "Wicketkeeper", basis: stumped ? "record" : "list", note: stumped ? "stumpings in logged matches" : "official list" });
  }
  if (p.tactical?.tacticalSkillset?.length) {
    const existingTags = new Set(tactical.map((t) => t.tag.toLowerCase()));
    for (const sk of p.tactical.tacticalSkillset) {
      if (!existingTags.has(sk.toLowerCase())) {
        existingTags.add(sk.toLowerCase());
        tactical.push({ tag: sk, basis: "list", note: p.tactical.scoutingStrengths ?? "Tactical master skillset" });
      }
    }
  }

  // Bowling.
  const jobs: Tag[] = [];
  if (bowlBalls >= 60) {
    const share = [0, 1, 2].map((i) => (ph(i)?.bowling?.balls ?? 0) / bowlBalls);
    const econ = (i: number) => { const b = ph(i)?.bowling; return b ? `econ ${b.economy} vs league ${b.leagueEconomy}` : ""; };
    if (share.every((s) => s >= 0.2)) jobs.push({ tag: "All-phase", basis: "record", note: share.map(pct).join(" / ") });
    if (share[0] >= 0.35) jobs.push({ tag: "Powerplay", basis: "record", note: `${pct(share[0])} of his balls, ${econ(0)}` });
    if (share[1] >= 0.35) jobs.push({ tag: "Middle overs", basis: "record", note: `${pct(share[1])} of his balls, ${econ(1)}` });
    if (share[2] >= 0.3) jobs.push({ tag: "Death overs", basis: "record", note: `${pct(share[2])} of his balls, ${econ(2)}` });
  } else if (p.tactical && !p.tactical.excludeFromBowlingPools) {
    const seenPh = new Set<string>();
    const addPh = (phTag: string, basis: Basis, note: string) => {
      const label = phTag === "pp" ? "Powerplay" : phTag === "mid" ? "Middle overs" : "Death overs";
      if (!seenPh.has(label)) {
        seenPh.add(label);
        jobs.push({ tag: label, basis, note });
      }
    };
    for (const phTag of p.tactical.primaryBowlPhases) addPh(phTag, "list", p.tactical.scoutingStrengths ?? "Tactical master primary phase");
    for (const phTag of p.tactical.altBowlPhases) addPh(phTag, "adaptation", "Tactical master alternative phase");
  }
  const st = (p.bowlingStyle ?? "").toLowerCase(), style: Tag[] = [];
  if (/leg spin/.test(st)) style.push({ tag: "Leg-spin", basis: "list" }, { tag: "Wrist spin", basis: "list" });
  else if (/unorthodox/.test(st)) style.push({ tag: "Left-arm wrist spin", basis: "list" }, { tag: "Wrist spin", basis: "list" });
  else if (/off spin/.test(st)) style.push({ tag: "Off-spin", basis: "list" });
  else if (/orthodox/.test(st)) style.push({ tag: "Left-arm orthodox", basis: "list" });
  else if (/fast|medium/.test(st)) style.push({ tag: `${/^left/.test(st) ? "Left-arm" : "Right-arm"} ${/fast medium/.test(st) ? "fast-medium" : /medium fast/.test(st) ? "medium-fast" : "fast"}`, basis: "list" });
  if (p.tactical?.functionalBowlingStyles?.length) {
    const seenStyle = new Set(style.map((x) => x.tag.toLowerCase()));
    for (const fsName of p.tactical.functionalBowlingStyles) {
      if (!seenStyle.has(fsName.toLowerCase())) {
        seenStyle.add(fsName.toLowerCase());
        style.push({ tag: fsName, basis: "list", note: p.tactical.identitySafeguard.roleConflict ? "Functional style (role conflict noted)" : "Tactical master style" });
      }
    }
  }

  // All-rounder type: from what he actually does, or tactical-master orientation.
  const fr = functionalRole(p);
  let allRounder: Tag | null = null;
  const arKind = isPace(p) ? "pace" : isSpin(p) ? "spin" : null;
  if (p.tactical?.excludeFromBowlingPools) {
    allRounder = { tag: "Specialist batter (non-bowling)", basis: "list", note: p.tactical.engineGuidance ?? "Excluded from active bowling pools" };
  } else if (fr && /all-rounder/i.test(fr.type)) {
    allRounder = { tag: `${fr.type.replace(" all-rounder", "")} ${arKind ?? ""} all-rounder`.replace(/\s+/g, " "), basis: "record", note: fr.text };
  } else if (p.tactical?.arOrientation) {
    allRounder = { tag: p.tactical.arOrientationDetail ?? `${p.tactical.arOrientation} ${arKind ?? ""} all-rounder`.replace(/\s+/g, " "), basis: "list", note: p.tactical.scoutingStrengths ?? "Tactical master orientation" };
  } else if (fr && p.specialism === "ALL-ROUNDER") {
    allRounder = { tag: `Listed all-rounder, plays as: ${fr.type.toLowerCase()}`, basis: "record", note: fr.text };
  } else if (p.specialism === "ALL-ROUNDER") {
    allRounder = { tag: `${arKind ? `${arKind[0].toUpperCase()}${arKind.slice(1)} ` : ""}all-rounder (list)`, basis: "list", note: fr ? fr.text : "Fewer than 8 logged T20s: list category only" };
  }

  const recruitment: Classification["recruitment"] = p.cappedStatus === "Associate" ? "Associate" : `${p.overseas ? "Overseas" : "Indian"} ${p.cappedStatus === "Capped" ? "capped" : "uncapped"}`;

  // Experience and talent: list caps, age and warehouse appearances.
  const exp: Tag[] = [], age = p.age ?? 99, t20i = p.t20Caps ?? 0, longCaps = (p.testCaps ?? 0) + (p.odiCaps ?? 0), ipl = p.iplCaps ?? 0, intl = t20i + longCaps;
  const career = Object.values(ev?.comps?.career ?? {}).reduce((a, b) => a + b, 0), recentT20 = Object.values(ev?.comps?.window ?? {}).reduce((a, b) => a + b, 0);
  if (t20i >= 20 || longCaps >= 40) exp.push({ tag: "International proven", basis: "list", note: `${t20i} T20I, ${longCaps} Test+ODI caps` });
  else if (intl >= 1 && age <= 27) exp.push({ tag: "International emerging", basis: "list", note: `${intl} international caps` });
  if (ipl >= 30) exp.push({ tag: "IPL proven", basis: "list", note: `${ipl} IPL caps` });
  else if (ipl >= 1 && age <= 27) exp.push({ tag: "IPL emerging", basis: "list", note: `${ipl} IPL caps` });
  if (p.cappedStatus === "Uncapped" && age >= 25 && career >= 25) exp.push({ tag: "Domestic experienced", basis: "record", note: `${career} career T20s in the warehouse` });
  if (p.cappedStatus === "Uncapped" && age <= 24 && career < 25) exp.push({ tag: "Domestic raw talent", basis: ev?.key != null ? "record" : "list", note: `${career} career T20s in the warehouse` });
  if (age <= 22) exp.push({ tag: "Age ≤22 prospect", basis: "list", note: `age ${age}; U19/U23 selection not verified` });
  if (longCaps >= 10 && t20i < 20 && ipl < 20 && recentT20 < 15) exp.push({ tag: "Cross-format prospect", basis: "list", note: `${longCaps} Test+ODI caps, ${recentT20} T20s in the window` });
  const days = p.coverage.daysSinceLastMatch;
  if (days != null && days >= 365 && (ipl >= 20 || t20i >= 20)) exp.push({ tag: "Comeback", basis: "record", note: `last T20 ${days} days ago` });

  // Owner's rule (11 Dec 2026): two labels only. Sample size is handled by each fit score's own shrinkage, not by this label.
  const hasRecord = innings > 0 || bowlBalls > 0 || (p.form?.log.length ?? 0) > 0 || !!p.external?.form || !!p.sourced?.hasNumbers;
  const hasTacticalEv = Boolean(p.tactical?.recentT20Snapshot || p.tactical?.additionalEvidence || p.tactical?.scoutingStrengths);
  const evidence: Classification["evidence"] = hasRecord ? "record" : hasTacticalEv ? "owner" : "profile";
  return {
    listSrNo: p.listSrNo, name: p.displayName, set: p.setCode, evidence,
    batting: { innings, period: useCareer ? "career" : "window", periodNote: useCareer ? `No innings in the window: career positions to ${ev?.careerLast ?? "?"}` : null, slots, recentShift, tactical },
    bowling: { balls: bowlBalls, jobs, style },
    allRounder, recruitment, experience: exp,
    availability: { lastMatchDaysAgo: days, note: days == null ? "No logged match" : days > 180 ? `No T20 for ${days} days: fitness and availability not verified` : "Played in the last six months; no injury data" },
    formats: ev?.comps ?? { window: {}, career: {} },
    v10: getPlayerV10Profile(p.listSrNo),
  };
}

/** Why an adaptation slot was suggested (phase evidence), for the dossier. */
export function adaptationNote(c: Classification, p: RegistryPlayer): Record<string, string> {
  const out: Record<string, string> = {}, ph = p.role?.phases ?? [];
  for (const s of c.batting.slots) if (s.basis === "adaptation") {
    const b = ph[s.slot === "Opener" ? 0 : s.slot === "No. 6" ? 2 : 1]?.batting;
    if (b) out[s.slot] = `Not demonstrated. ${s.slot === "Opener" ? "Overs 1-6" : s.slot === "No. 6" ? "Overs 16-20" : "Overs 7-15"} SR ${b.strikeRate} vs league ${b.leagueStrikeRate} on ${b.balls} balls`;
  }
  return out;
}

export interface MatrixCell { team: string; mandateId: string; role: string; priority: string; score: number; evidence: "record" | "profile" | "owner"; slotFit: string | null; plan: "A" | "B" | "C" | null; ceilingLakh: number | null; alternatives: { role: string; priority: string; score: number }[]; xi: { enters: boolean; replaces: string[]; runsPerMatch: number } | null }

/** His closest open mandate for a team when none reaches 50 (not a deployment). */
export interface NearCell { team: string; role: string; priority: string; score: number }
let memo: { key: string; byId: Map<number, Classification>; matrix: Map<number, MatrixCell[]>; near: Map<number, NearCell[]>; meta: { window: { from: string; to: string }; registryVersion: string } } | null = null;

function evidenceFile(): EvidenceFile | null {
  const fp = path.join(path.dirname(registryPath()), "player-evidence.json");
  return fs.existsSync(fp) ? (JSON.parse(fs.readFileSync(fp, "utf8")) as EvidenceFile) : null;
}

export function classificationState() {
  const reg = getRegistry(), ev = evidenceFile();
  if (!reg || !ev) return null;
  const plans = teamPlans();
  const key = `${reg.version}|${plans.key}`;
  if (memo?.key === key) return memo;
  const evBy = new Map(ev.players.map((e) => [e.listSrNo, e]));
  const byId = new Map(reg.players.map((p) => [p.listSrNo, classify(p, evBy.get(p.listSrNo), ev.league)]));
  const matrix = new Map<number, MatrixCell[]>(), near = new Map<number, NearCell[]>();
  for (const p of reg.players) {
    const cells: MatrixCell[] = [], close: NearCell[] = [];
    for (const [team, plan] of Object.entries(plans.byTeam)) {
      // Same rule as the Nexus build: a proven player with no recent record is scored at 50 on profile, not dropped.
      const inactive = provenInactive(p);
      const scored = plan.mandates.filter((m) => m.status === "open").map((m) => { const s = suitability(p, m.req); return { m, s: s && s.score < 50 && s.evidence === "profile" && inactive ? { ...s, score: 50 } : s }; }).filter((x) => x.s).sort((a, b) => b.s!.score - a.s!.score);
      const fits = scored.filter((x) => x.s && x.s.score >= 50);
      if (!fits.length) {
        const c = scored.filter((x) => x.s).sort((x, y) => y.s!.score - x.s!.score)[0];
        if (c) close.push({ team, role: c.m.req.role, priority: c.m.req.priority, score: Math.round(c.s!.score) });
        continue;
      }
      const { m, s } = fits[0], rank = m.plans.findIndex((x) => x.srNo === p.listSrNo);
      const f = p.fit?.teams.find((x) => x.team === team);
      cells.push({ team, mandateId: m.req.mandateId, role: m.req.role, priority: m.req.priority, score: Math.round(s!.score), evidence: s!.evidence, slotFit: s!.slotFit ?? null,
        plan: rank >= 0 && rank < 3 ? (["A", "B", "C"] as const)[rank] : null, ceilingLakh: m.budget?.maximum ?? null,
        alternatives: fits.slice(1).map((x) => ({ role: x.m.req.role, priority: x.m.req.priority, score: Math.round(x.s!.score) })),
        xi: f ? { enters: f.entersBestSide, replaces: f.replaces, runsPerMatch: f.runsPerMatch } : null });
    }
    cells.sort((a, b) => a.priority.localeCompare(b.priority) || b.score - a.score);
    matrix.set(p.listSrNo, cells);
    near.set(p.listSrNo, close);
  }
  return (memo = { key, byId, matrix, near, meta: { window: ev.window, registryVersion: ev.registryVersion } });
}

/** The whole snapshot the Role matrix page needs: definitions, every classification, every matrix row. */
export function classificationSnapshot() {
  const s = classificationState();
  if (!s) return null;
  const reg = getRegistry()!;
  const byLot = new Map(reg.players.map((p) => [p.listSrNo, p]));
  const v10Boards = getAllV10Boards().map((b) => ({
    key: b.key,
    role: b.role,
    nationality: b.nationality,
    entries: b.entries.map((e) => {
      const p = byLot.get(e.lot);
      const cls = s.byId.get(e.lot);
      const tac = p?.tactical;
      return {
        lot: e.lot,
        rank: e.rank,
        name: p?.displayName ?? `#${e.lot}`,
        set: p?.setCode ?? "",
        setNo: p?.setNo ?? 99,
        age: p?.age ?? null,
        country: p?.country ?? "",
        overseas: p?.overseas ?? false,
        reservePriceLakh: p?.reservePriceLakh ?? 30,
        expectedPriceLakh: (p as { valuation?: { marketLakh?: number } } | undefined)?.valuation?.marketLakh ?? p?.reservePriceLakh ?? 30,
        registeredRole: p?.specialism ?? "",
        battingHand: p?.battingHand ?? null,
        bowlingStyle: p?.bowlingStyle ?? null,
        cappedStatus: p?.cappedStatus ?? "",
        isUserAdded: e.isUserAdded,
        overrideLabel: e.overrideLabel,
        primaryTacticalRole: tac?.primarySkill ?? cls?.allRounder?.tag ?? "",
        altTacticalRoles: tac?.secondarySkill ? [tac.secondarySkill] : [],
        wkCapability: (tac as { wkCapability?: string } | undefined)?.wkCapability ?? (p?.specialism === "WICKETKEEPER" ? "Specialist WK" : null),
        batPositions: cls?.batting.slots.map((x) => x.slot) ?? [],
        bowlingPhases: tac ? [...tac.primaryBowlPhases, ...tac.altBowlPhases] : cls?.bowling.jobs.map((j) => j.tag) ?? [],
        allRounderOrientation: (tac as { allRounderOrientation?: string } | undefined)?.allRounderOrientation ?? cls?.allRounder?.tag ?? null,
        tacticalSkills: tac?.tacticalSkillset ?? [],
        evidence: cls?.evidence ?? "profile",
        availability: (p as { availability?: string } | undefined)?.availability ?? "available",
        window: (p?.listSrNo ?? 999) <= AUCTION_PROCEDURE.regularThroughLot ? "Regular" : "Accelerated",
        otherBoards: cls?.v10.memberships.map((m) => ({ key: m.boardKey, role: m.role, nationality: m.nationality, rank: m.rank })) ?? [],
        matrix: s.matrix.get(e.lot) ?? [],
      };
    }),
  }));
  return {
    meta: { ...s.meta, plansKey: s.key, builtAt: new Date().toISOString(), v10: getV10Meta() },
    definitions: DEFINITIONS,
    v10Boards,
    players: reg.players.map((p) => ({ ...s.byId.get(p.listSrNo)!, adaptations: adaptationNote(s.byId.get(p.listSrNo)!, p), matrix: s.matrix.get(p.listSrNo) ?? [], near: s.near.get(p.listSrNo) ?? [] })),
  };
}
