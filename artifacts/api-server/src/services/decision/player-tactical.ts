// Tactical Playbook — individual player dossier (Squad HQ dossiers and the player profile's tactical tabs).
//
// Four role records kept apart, never merged:
//   registered — how the official squad lists him (iplt20 group / retention release);
//   actual     — how IPL sides used him in the window (batting slots, overs, phases);
//   optimal    — where his own numbers are best against par (global deployment if available, else IPL);
//   projected  — the franchise's curated 2027 plan (preferred XI), if he is in it.
// Batting and bowling evidence come from IPL ball-by-ball data in the window. Pace and spin come from the listed bowling
// style; no line, length or speed is inferred.

import releaseJson from "../../../data/retention/official-2027.json";
import squadRolesJson from "../../../data/retention/squad-roles-2027.json";
import planJson from "../../../data/retention/franchise-intelligence-2027.json";
import { F_BOWLER_WICKET, F_FACED, F_LEGAL, F_STRIKER_OUT, getBallColumns } from "./ball-context";
import { queryAll } from "./db";
import { playerName } from "./innings-snapshot";
import { getPlayerMeta } from "./player-profiles";
import { phaseOf } from "./match-model";
import { playerDeployment } from "./deployment";
import { getPressureGenome, type GenomeWindow, type Side } from "./pressure-genome";
import { isGlobalDbReady } from "../scout/db";
import { warehouseVersion, type TacticalMeta } from "./combinations";
import { allInnings, archetypeOf, leaguePar, pct, PHASES, r1, rpo, shortOf } from "./tactical-common";

export const MIN_SPLIT_BALLS = 30;

type Identity = { canonicalId?: string | null; role?: string | null; country?: string | null; overseas?: boolean | null };
const identities = (releaseJson as unknown as { identities: Record<string, Identity> }).identities;
const squadRoles = (squadRolesJson as unknown as { players: Record<string, { role: string | null; iplTeam2026?: string | null }> }).players;
const plans = (planJson as unknown as { teams: { team: string; preferredXI: { pos: number; player: string; role: string; status: string; vacant: boolean }[]; impactOptions: { option: number; player: string; purpose: string }[] }[] }).teams;
const retained = (releaseJson as unknown as { teams: { team: string; retained: string[] }[] }).teams;

// Same slot bands as the deployment service, so IPL and global verdicts compare.
const band = (pos: number) => (pos <= 2 ? "opener" : pos === 3 ? "no3" : pos <= 5 ? "no4-5" : pos <= 7 ? "no6-7" : "lower");
export const SLOT_LABEL: Record<string, string> = { opener: "Opener", no3: "No. 3", "no4-5": "No. 4–5", "no6-7": "No. 6–7", lower: "No. 8+" };

function officialName(iplId: number): string | null {
  const cid = queryAll<{ cid: string | null }>("SELECT cricsheet_id cid FROM players WHERE player_id = ?", iplId)[0]?.cid;
  if (!cid) return null;
  for (const [name, idn] of Object.entries(identities)) if (idn.canonicalId === `cs:${cid}`) return name;
  return null;
}

/** Curated 2027 XI slot of a player (null when he is not in his franchise's preferred XI). */
export function curatedXiPosition(playerId: number): number | null {
  const oName = officialName(playerId);
  const team2027 = oName ? retained.find((t) => t.retained.includes(oName))?.team ?? null : null;
  const plan = team2027 ? plans.find((t) => t.team === team2027) : undefined;
  return plan?.preferredXI.find((s) => !s.vacant && s.player === oName)?.pos ?? null;
}

/** Pressure Lab reading for one side: the recent window when he qualifies there, otherwise his IPL career. */
function pressureView(playerId: number, side: Side) {
  let g = null as ReturnType<typeof getPressureGenome>;
  for (const w of ["recent", "career"] as GenomeWindow[]) { try { g = getPressureGenome(playerId, w, side); } catch { g = null; } if (g?.qualified) break; }
  if (!g || !g.pressureBalls) return null;
  const split = (c: (typeof g)["pressure"]) => ({ label: c.label, balls: c.balls, rate: c.rate, leagueRate: c.leagueRate, ballsPerOut: c.ballsPerOut });
  return { window: g.windowLabel, qualified: g.qualified, pressureIndex: g.pressureIndex, liftPer100: g.liftPer100, summary: g.summary, pressure: split(g.pressure), calm: split(g.calm), contexts: g.contexts.filter((c) => c.balls >= 12).map(split) };
}

export function playerTactical(playerId: number, sinceIn?: number, untilIn?: number) {
  const meta = getPlayerMeta().get(playerId);
  if (!meta) throw new Error("unknown_player");
  const c = getBallColumns();
  let latest = 0; for (const m of c.matches) latest = Math.max(latest, Number(m.season));
  if (untilIn !== undefined) latest = Math.min(latest, untilIn);
  const since = Math.min(sinceIn ?? latest - 2, latest);
  const inWindow = allInnings().filter((r) => r.season >= since && r.season <= latest && r.number <= 2);
  const windowIds = new Set(inWindow.map((r) => r.id));

  // ── Batting from the innings records ──
  const batInns = inWindow.flatMap((r) => { const b = r.batters.find((x) => x.id === playerId); return b && (b.faced > 0 || b.out) ? [{ r, b }] : []; });
  const slots = new Map<string, { inns: number; runs: number; faced: number; par: number; outs: number }>();
  for (const { b } of batInns) { const k = band(b.pos); const s = slots.get(k) ?? { inns: 0, runs: 0, faced: 0, par: 0, outs: 0 }; s.inns++; s.runs += b.runs; s.faced += b.faced; s.par += b.par; if (b.out) s.outs++; slots.set(k, s); }
  const slotRows = [...slots].map(([slot, s]) => ({ slot, label: SLOT_LABEL[slot], innings: s.inns, runs: s.runs, strikeRate: s.faced ? r1((s.runs / s.faced) * 100) : null, average: s.outs ? r1(s.runs / s.outs) : null, runsVsPar: r1(s.runs - s.par), perInningsVsPar: r1((s.runs - s.par) / s.inns) }))
    .sort((a, b) => b.innings - a.innings);
  const entries = batInns.map(({ b }) => b.entryLegal);
  const situations = {
    powerplayEntry: batInns.filter(({ b }) => b.pos >= 3 && b.entryLegal < 36).length,
    // No. p walks in after p−2 wickets, so No. 5+ inside 10 overs means 3+ down early.
    collapseEntry: batInns.filter(({ b }) => b.pos >= 5 && b.entryLegal < 60).length,
    deathEntry: batInns.filter(({ b }) => b.entryLegal >= 90).length,
    meanEntryOver: entries.length ? r1(entries.reduce((a, x) => a + x, 0) / entries.length / 6 + 1) : null,
  };

  // ── Ball-level splits (one scan of the window's balls) ──
  const firstN = { 5: [0, 0], 10: [0, 0], 20: [0, 0], after: [0, 0] } as Record<string, [number, number]>;
  const vsType = new Map<string, { balls: number; runs: number; outs: number; dots: number; bnd: number }>();
  let bFaced = 0, bDots = 0, bOnes = 0, bBnd = 0;
  const bowl = { overs: new Array(20).fill(0) as number[], balls: 0, runs: 0, wkts: 0, dots: 0, bnd: 0, faced: 0 };
  const vsHand = new Map<string, { balls: number; runs: number; wkts: number }>();
  const setNew = { set: { balls: 0, runs: 0, wkts: 0 }, fresh: { balls: 0, runs: 0, wkts: 0 } };
  const phaseBowl = [0, 1, 2].map(() => ({ balls: 0, runs: 0, wkts: 0, par: 0 }));
  const faced = new Map<string, number>(); // innings:batter → balls faced so far
  const allMeta = getPlayerMeta();
  let lastOverKey = "";
  for (let i = 0; i < c.n; i++) {
    if (!windowIds.has(c.innings[i])) continue;
    const f = c.flags[i];
    const fk = `${c.innings[i]}:${c.batter[i]}`;
    const before = faced.get(fk) ?? 0;
    if (f & F_FACED) faced.set(fk, before + 1);
    if (c.batter[i] === playerId && (f & F_FACED)) {
      const n = before + 1, runs = c.batterRuns[i];
      for (const k of ["5", "10", "20"]) if (n <= Number(k)) { firstN[k][0] += runs; firstN[k][1]++; }
      if (n > 10) { firstN.after[0] += runs; firstN.after[1]++; }
      bFaced++; if (runs === 0) bDots++; if (runs === 1) bOnes++; if (runs === 4 || runs === 6) bBnd++;
      const t = archetypeOf(c.bowler[i]) ?? "Type unknown";
      const s = vsType.get(t) ?? { balls: 0, runs: 0, outs: 0, dots: 0, bnd: 0 };
      s.balls++; s.runs += runs; if (runs === 0) s.dots++; if (runs === 4 || runs === 6) s.bnd++;
      if ((f & F_STRIKER_OUT) && (f & F_BOWLER_WICKET)) s.outs++;
      vsType.set(t, s);
    }
    if (c.bowler[i] === playerId) {
      const ok = `${c.innings[i]}:${c.over[i]}`;
      if (ok !== lastOverKey) { bowl.overs[c.over[i]]++; lastOverKey = ok; }
      const ph = phaseOf(c.over[i]);
      bowl.runs += c.conceded[i]; phaseBowl[ph].runs += c.conceded[i];
      if (f & F_LEGAL) { bowl.balls++; phaseBowl[ph].balls++; phaseBowl[ph].par += leaguePar(c.season[i], ph).concededPerBall; if (c.totalRuns[i] === 0) bowl.dots++; }
      if (f & F_FACED) { bowl.faced++; if (c.batterRuns[i] === 4 || c.batterRuns[i] === 6) bowl.bnd++; }
      if (f & F_BOWLER_WICKET) { bowl.wkts++; phaseBowl[ph].wkts++; }
      const hand = allMeta.get(c.batter[i])?.battingHand ?? "?";
      const h = vsHand.get(hand) ?? { balls: 0, runs: 0, wkts: 0 };
      if (f & F_LEGAL) h.balls++; h.runs += c.conceded[i]; if (f & F_BOWLER_WICKET) h.wkts++;
      vsHand.set(hand, h);
      const sn = before >= 15 ? setNew.set : before < 10 ? setNew.fresh : null;
      if (sn) { if (f & F_LEGAL) sn.balls++; sn.runs += c.conceded[i]; if (f & F_BOWLER_WICKET) sn.wkts++; }
    }
  }
  const sr = ([r, b]: [number, number]) => (b ? r1((r / b) * 100) : null);

  // ── Bowling from the innings records: spells and expensive overs ──
  const bowlInns = inWindow.flatMap((r) => { const b = r.bowlers.find((x) => x.id === playerId); return b ? [{ r, b }] : []; });
  const spell = { first: { runs: 0, legal: 0 }, later: { runs: 0, legal: 0 } };
  let expensive = 0, oversBowled = 0;
  for (const { r } of bowlInns) {
    let prev = -9, spellNo = 0;
    for (const o of r.overs) if (o.bowler === playerId) {
      if (o.over - prev > 2) spellNo++;
      prev = o.over; oversBowled++;
      if (o.conceded >= 12) expensive++;
      const s = spellNo === 1 ? spell.first : spell.later;
      s.runs += o.conceded; s.legal += o.legal;
    }
  }

  // ── Partnership compatibility ──
  const partners = new Map<number, { stands: number; runs: number; legal: number }>();
  for (const r of inWindow) for (const p of r.pairs) if (p.a === playerId || p.b === playerId) {
    const o = p.a === playerId ? p.b : p.a;
    const s = partners.get(o) ?? { stands: 0, runs: 0, legal: 0 }; s.stands++; s.runs += p.runs; s.legal += p.legal; partners.set(o, s);
  }
  const partnerRows = [...partners].map(([id, s]) => ({ id, name: playerName(id), hand: allMeta.get(id)?.battingHand ?? null, stands: s.stands, runs: s.runs, balls: s.legal, rpo: rpo(s.runs, s.legal) }))
    .sort((a, b) => b.balls - a.balls).slice(0, 8);
  const byCombo = new Map<string, { runs: number; legal: number; stands: number }>();
  for (const p of partnerRows.length ? [...partners] : []) {
    const k = `${meta.battingHand ?? "?"}+${allMeta.get(p[0])?.battingHand ?? "?"}`;
    const s = byCombo.get(k) ?? { runs: 0, legal: 0, stands: 0 }; s.runs += p[1].runs; s.legal += p[1].legal; s.stands += p[1].stands; byCombo.set(k, s);
  }

  // ── Dismissals (IPL warehouse) in the window ──
  const kinds = new Map<string, number>();
  for (const d of queryAll<{ inn: number; kind: string }>("SELECT x.innings_id inn, d.kind FROM dismissals d JOIN deliveries x ON x.delivery_id = d.delivery_id WHERE d.player_out_id = ?", playerId))
    if (windowIds.has(d.inn)) kinds.set(d.kind, (kinds.get(d.kind) ?? 0) + 1);

  // ── The four role records ──
  const oName = officialName(playerId);
  const idn = oName ? identities[oName] : undefined;
  const team2027 = oName ? retained.find((t) => t.retained.includes(oName))?.team ?? null : null;
  const registered = oName ? { name: oName, team2027, iplt20Group: squadRoles[oName]?.role ?? null, releaseRole: idn?.role ?? null, source: "iplt20.com squad page (2026 season) · official 2027 retention release" } : null;

  const mostSlot = slotRows[0];
  const bowledInns = bowlInns.length;
  const phaseShare = [0, 1, 2].map((ph) => phaseBowl[ph].balls);
  const totBowl = phaseShare.reduce((a, b) => a + b, 0);
  const actual = {
    batting: mostSlot ? `${mostSlot.label} (${mostSlot.innings} of ${batInns.length} innings)` : null,
    bowling: bowledInns ? `${r1(oversBowled / bowledInns)} overs per innings in ${bowledInns} innings · ${PHASES.map((p, i) => `${p} ${pct(phaseShare[i], totBowl)}%`).join(", ")}` : null,
    teams: [...new Set(batInns.map(({ r }) => shortOf(r.batTeam)).concat(bowlInns.map(({ r }) => shortOf(r.bowlTeam))))],
    window: `${since}–${latest}`,
    source: "IPL ball-by-ball",
  };

  let globalDeployment: ReturnType<typeof playerDeployment> | null = null;
  if (isGlobalDbReady()) { try { globalDeployment = playerDeployment(playerId, since === latest ? since : since - 1, latest); } catch { globalDeployment = null; } }
  // Opposition splits: batting against each bowling side, bowling against each batting side.
  const vsTeamBat = new Map<string, { inns: number; runs: number; balls: number; outs: number }>();
  for (const { r, b } of batInns) { const k = shortOf(r.bowlTeam); const s = vsTeamBat.get(k) ?? { inns: 0, runs: 0, balls: 0, outs: 0 }; s.inns++; s.runs += b.runs; s.balls += b.faced; if (b.out) s.outs++; vsTeamBat.set(k, s); }
  const vsTeamBowl = new Map<string, { inns: number; runs: number; balls: number; wkts: number }>();
  for (const { r, b } of bowlInns) { const k = shortOf(r.batTeam); const s = vsTeamBowl.get(k) ?? { inns: 0, runs: 0, balls: 0, wkts: 0 }; s.inns++; s.runs += b.conceded; s.balls += b.legal; s.wkts += b.wkts; vsTeamBowl.set(k, s); }
  const vsTeams = {
    batting: [...vsTeamBat].map(([team, s]) => ({ team, innings: s.inns, runs: s.runs, balls: s.balls, strikeRate: s.balls ? r1((s.runs / s.balls) * 100) : null, average: s.outs ? r1(s.runs / s.outs) : null })).sort((a, b) => b.balls - a.balls),
    bowling: [...vsTeamBowl].map(([team, s]) => ({ team, innings: s.inns, balls: s.balls, wickets: s.wkts, economy: s.balls ? r1((s.runs / s.balls) * 6) : null })).sort((a, b) => b.balls - a.balls),
  };
  const iplBest = slotRows.filter((s) => s.innings >= 5).sort((a, b) => b.perInningsVsPar - a.perInningsVsPar)[0];
  const bowlPhaseRows = [0, 1, 2].map((ph) => ({ phase: PHASES[ph], balls: phaseBowl[ph].balls, economy: rpo(phaseBowl[ph].runs, phaseBowl[ph].balls), par: phaseBowl[ph].balls ? r1((phaseBowl[ph].par / phaseBowl[ph].balls) * 6) : null, runsSavedVsPar: r1(phaseBowl[ph].par - phaseBowl[ph].runs), wickets: phaseBowl[ph].wkts }));
  const bestBowlPhase = bowlPhaseRows.filter((p) => p.balls >= 60).sort((a, b) => b.runsSavedVsPar / b.balls - a.runsSavedVsPar / a.balls)[0];
  const optimal = {
    batting: globalDeployment?.bestSlot ? { slot: globalDeployment.bestSlot, basis: "All T20 competitions on record, indexed to the same competition and slot" } : iplBest ? { slot: iplBest.slot, basis: "IPL only: best runs above par per innings (5+ innings)" } : null,
    bowling: bestBowlPhase ? { phase: bestBowlPhase.phase, basis: "IPL phase with the most runs saved against par per ball (60+ balls)" } : null,
  };

  const plan = team2027 ? plans.find((t) => t.team === team2027) : undefined;
  const slot = plan?.preferredXI.find((s) => !s.vacant && oName && s.player === oName);
  const impact = plan?.impactOptions.find((s) => oName && s.player.includes(oName));
  const projected = team2027 ? { team: team2027, xiPosition: slot?.pos ?? null, role: slot?.role ?? (impact ? `Impact option: ${impact.purpose}` : null), status: slot?.status ?? (impact ? "Impact option" : "Not in the curated XI"), source: "CricField curated 2027 franchise plan" } : null;

  // ── Assessment: why output is low (or high), from the evidence ──
  const batBalls = bFaced, enoughBat = batBalls >= 120, enoughBowl = bowl.balls >= 120;
  const deploymentMismatch = !!(optimal.batting && mostSlot && optimal.batting.slot !== mostSlot.slot);
  const batVsPar = slotRows.reduce((a, s) => a + s.runsVsPar, 0);
  const hardEntries = situations.collapseEntry / Math.max(1, batInns.length);
  const assessment = !enoughBat && !enoughBowl ? { verdict: "Insufficient evidence", why: `Fewer than 120 balls batted and bowled in ${since}–${latest}.` }
    : enoughBat && batVsPar < 0 && deploymentMismatch ? { verdict: "Possible unsuitable deployment", why: `Used mostly at ${mostSlot!.label}; his numbers are best at ${SLOT_LABEL[optimal.batting!.slot] ?? optimal.batting!.slot}.` }
    : enoughBat && batVsPar < 0 && hardEntries >= 0.3 ? { verdict: "Difficult opportunities", why: `${Math.round(hardEntries * 100)}% of innings started after a collapse (3+ wickets inside 10 overs).` }
    : enoughBat && batVsPar < 0 ? { verdict: "Execution below par", why: `${r1(batVsPar)} runs against par in his usual slots.` }
    : enoughBowl && bowlPhaseRows.reduce((a, p) => a + p.runsSavedVsPar, 0) < 0 ? { verdict: "Execution below par (bowling)", why: "Conceded more than par across his phases." }
    : { verdict: "At or above par", why: "Runs or economy at or better than league par where he was used." };

  return {
    player: { id: playerId, name: meta.name, fullName: meta.fullName, battingHand: meta.battingHand, bowlingStyle: meta.bowlingStyle, archetype: archetypeOf(playerId), overseas: meta.overseas, country: meta.country },
    roles: { registered, actual, optimal, projected },
    batting: batBalls ? {
      innings: batInns.length, balls: batBalls, strikeRate: r1((batInns.reduce((a, x) => a + x.b.runs, 0) / batBalls) * 100),
      dotPct: pct(bDots, bFaced), singlesPct: pct(bOnes, bFaced), boundaryPct: pct(bBnd, bFaced),
      slots: slotRows, situations,
      acceleration: { first5: sr(firstN["5"]), first10: sr(firstN["10"]), first20: sr(firstN["20"]), after10: sr(firstN.after), balls: { first10: firstN["10"][1], after10: firstN.after[1] } },
      vsBowlingType: [...vsType].map(([type, s]) => ({ type, balls: s.balls, strikeRate: r1((s.runs / s.balls) * 100), ballsPerDismissal: s.outs ? r1(s.balls / s.outs) : null, dotPct: pct(s.dots, s.balls), boundaryPct: pct(s.bnd, s.balls), enoughSample: s.balls >= MIN_SPLIT_BALLS })).sort((a, b) => b.balls - a.balls),
      dismissals: [...kinds].map(([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n),
      partners: partnerRows,
      handCombos: [...byCombo].map(([combo, s]) => ({ combo, stands: s.stands, balls: s.legal, rpo: rpo(s.runs, s.legal) })),
    } : null,
    bowling: bowl.balls ? {
      innings: bowledInns, balls: bowl.balls, economy: rpo(bowl.runs, bowl.balls), wickets: bowl.wkts, dotPct: pct(bowl.dots, bowl.balls), boundaryPct: pct(bowl.bnd, bowl.faced),
      expensiveOverPct: pct(expensive, oversBowled), overAllocation: bowl.overs,
      phases: bowlPhaseRows,
      spells: { first: { economy: rpo(spell.first.runs, spell.first.legal), balls: spell.first.legal }, later: { economy: rpo(spell.later.runs, spell.later.legal), balls: spell.later.legal } },
      vsHand: [...vsHand].filter(([h]) => h !== "?").map(([hand, s]) => ({ hand: hand === "L" ? "Left-handers" : "Right-handers", balls: s.balls, economy: rpo(s.runs, s.balls), wickets: s.wkts, enoughSample: s.balls >= MIN_SPLIT_BALLS })),
      setVsNew: { set: { ...setNew.set, economy: rpo(setNew.set.runs, setNew.set.balls) }, fresh: { ...setNew.fresh, economy: rpo(setNew.fresh.runs, setNew.fresh.balls) } },
    } : null,
    pressure: { batting: pressureView(playerId, "batting"), bowling: pressureView(playerId, "bowling") },
    globalDeployment: globalDeployment ? { slots: globalDeployment.slots, usage: globalDeployment.usage, bestSlot: globalDeployment.bestSlot } : null,
    assessment,
    vsTeams,
    filters: { player: playerId, since, until: latest },
    sample: { battingInnings: batInns.length, bowlingInnings: bowledInns },
    matchIds: [...new Set([...batInns.map(({ r }) => r), ...bowlInns.map(({ r }) => r)].map((r) => c.matches[r.matchIdx].matchId))].slice(0, 60),
    meta: {
      source: "CricField IPL warehouse (Cricsheet ball-by-ball); official 2027 retention release; curated franchise plan",
      warehouseVersion: warehouseVersion(),
      definitions: {
        par: "League rate in the same season and phase (batting: runs per ball faced; bowling: runs conceded per legal ball).",
        setVsNew: "Set batter: had faced 15+ balls before the delivery. New batter: fewer than 10.",
        spells: "A new spell starts when a bowler's next over comes more than two overs after his last.",
        expensiveOver: "12 or more runs conceded in the over.",
        roles: "Registered, actual, optimal and projected roles are separate records from separate sources and are never merged.",
        noTracking: "No line, length, speed or shot data: Cricsheet scorecards do not carry it.",
      },
    } satisfies TacticalMeta,
  };
}
