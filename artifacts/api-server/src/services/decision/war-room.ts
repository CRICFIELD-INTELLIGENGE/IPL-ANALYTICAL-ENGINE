// Tactical Playbook — Comparative Opposition War Room (Squad HQ › Tactical Intelligence › Opposition War Room).
//
// Not a head-to-head table: for one opponent, how WE bowled at them against how the whole league and the best other
// franchise did, dimension by dimension, plus their main partnership, who broke it, which archetype pairs held it and
// over-by-over boundary risk. The historical section uses completed IPL balls only. The projected 2027 section uses the
// official retained squads and each bowler's own history; it is a usage profile, not a prediction of team selection.
// Every comparison is an association: venues, line-ups and match states differ between sides.

import { getBallColumns } from "./ball-context";
import { bowlingCombinations, warehouseVersion, type TacticalMeta } from "./combinations";
import { bowlingForecast } from "./bowling-forecast";
import { playerName } from "./innings-snapshot";
import { getProfiles, bowlerPhaseLine } from "./match-model";
import { venueOf } from "./stats-engine";
import { warRoomThreats } from "./war-room-threats";
import {
  allInnings, archetypeOf, firstSpinOver, franchiseOrThrow, openingStand, pct, r1, rpo, shortOf, squad2027,
  type InningsRec,
} from "./tactical-common";

export const MIN_SIDE_INNINGS = 3; // a rival needs three innings against the opponent to be "best observed"

interface SideAcc {
  innings: number; ppRuns: number; ppLegal: number; ppWkts: number;
  standRuns: number; standLegal: number; standBrokenPP: number;
  spinFirst: number[]; tenRuns: number; tenLegal: number;
  bnd: number; faced: number; deathRuns: number; deathLegal: number; deathWkts: number; deathBowlers: number;
  matchIds: Set<string>;
}
const blank = (): SideAcc => ({ innings: 0, ppRuns: 0, ppLegal: 0, ppWkts: 0, standRuns: 0, standLegal: 0, standBrokenPP: 0, spinFirst: [], tenRuns: 0, tenLegal: 0, bnd: 0, faced: 0, deathRuns: 0, deathLegal: 0, deathWkts: 0, deathBowlers: 0, matchIds: new Set() });

function add(a: SideAcc, r: InningsRec) {
  const m = getBallColumns().matches[r.matchIdx];
  a.innings++; a.matchIds.add(m.matchId);
  a.ppRuns += r.phases[0].runs; a.ppLegal += r.phases[0].legal; a.ppWkts += r.phases[0].wkts;
  const st = openingStand(r);
  if (st) { a.standRuns += st.runs; a.standLegal += st.legal; if (st.ended && st.startLegal + st.legal <= 36) a.standBrokenPP++; }
  const fs = firstSpinOver(r); if (fs !== null) a.spinFirst.push(fs);
  for (const o of r.overs) if (o.over < 10) { a.tenRuns += o.runs; a.tenLegal += o.legal; }
  for (const p of r.phases) { a.bnd += p.bnd; a.faced += p.faced; }
  a.deathRuns += r.phases[2].runs; a.deathLegal += r.phases[2].legal; a.deathWkts += r.phases[2].wkts;
  a.deathBowlers += new Set(r.overs.filter((o) => o.over >= 15).map((o) => o.bowler)).size;
}

const DIMENSIONS = [
  { key: "pp", label: "Powerplay bowling", unit: "rpo", better: "low" as const, value: (a: SideAcc) => rpo(a.ppRuns, a.ppLegal), extra: (a: SideAcc) => `${r1(a.ppWkts / a.innings)} wkts/inns` },
  { key: "stand", label: "Opening partnership disruption", unit: "runs per stand", better: "low" as const, value: (a: SideAcc) => r1(a.standRuns / a.innings), extra: (a: SideAcc) => `${pct(a.standBrokenPP, a.innings)}% broken in the powerplay` },
  { key: "spin", label: "Spin introduction", unit: "rpo overs 1–10", better: "low" as const, value: (a: SideAcc) => rpo(a.tenRuns, a.tenLegal), extra: (a: SideAcc) => (a.spinFirst.length ? `first spin over ${r1(a.spinFirst.reduce((s, x) => s + x, 0) / a.spinFirst.length)} (${a.spinFirst.length}/${a.innings} inns)` : "no spin used") },
  { key: "bnd", label: "Boundary prevention", unit: "boundary % of balls faced", better: "low" as const, value: (a: SideAcc) => pct(a.bnd, a.faced), extra: (a: SideAcc) => `${a.faced} balls` },
  { key: "death", label: "Death-over allocation", unit: "rpo", better: "low" as const, value: (a: SideAcc) => rpo(a.deathRuns, a.deathLegal), extra: (a: SideAcc) => `${r1(a.deathBowlers / a.innings)} bowlers used in overs 16–20` },
];

function latestSeason(): number {
  const c = getBallColumns();
  let s = 0; for (const m of c.matches) s = Math.max(s, Number(m.season));
  return s;
}

export function warRoom(team: string, opponent: string, seasonFromIn?: number, seasonToIn?: number) {
  const us = franchiseOrThrow(team), them = franchiseOrThrow(opponent);
  if (us.short === them.short) throw new Error("same_team");
  const seasonTo = seasonToIn ?? latestSeason();
  const seasonFrom = seasonFromIn ?? seasonTo - 2;
  const usIds = new Set(us.teamIds), themIds = new Set(them.teamIds);
  const inWindow = (r: InningsRec) => r.season >= seasonFrom && r.season <= seasonTo && r.number <= 2;
  const themBatting = allInnings().filter((r) => inWindow(r) && themIds.has(r.batTeam));

  // ── Comparative matrix: each bowling side against this opponent's batting ──
  const bySide = new Map<string, SideAcc>();
  const league = blank();
  for (const r of themBatting) {
    const k = shortOf(r.bowlTeam);
    add(bySide.get(k) ?? bySide.set(k, blank()).get(k)!, r);
    add(league, r);
  }
  const ours = bySide.get(us.short) ?? null;
  const matrix = DIMENSIONS.map((d) => {
    const rivals = [...bySide].filter(([k, a]) => k !== us.short && a.innings >= MIN_SIDE_INNINGS)
      .map(([k, a]) => ({ team: k, value: d.value(a), detail: d.extra(a), innings: a.innings }))
      .filter((x) => x.value !== null).sort((x, y) => (x.value! - y.value!) * (d.better === "low" ? 1 : -1));
    const best = rivals[0] ?? null;
    const ourValue = ours ? d.value(ours) : null, leagueValue = d.value(league);
    const gap = ourValue !== null && leagueValue !== null ? r1(ourValue - leagueValue) : null;
    return {
      key: d.key, dimension: d.label, unit: d.unit,
      ours: ours ? { value: ourValue, detail: d.extra(ours), innings: ours.innings, matchIds: [...ours.matchIds] } : null,
      league: { value: leagueValue, detail: d.extra(league), innings: league.innings },
      bestRival: best,
      status: gap === null ? "no sample" : gap > 0.5 ? "worse than league" : gap < -0.5 ? "better than league" : "in line with league",
      recommendation: "", // filled below from evidence
    };
  });

  // Evidence for recommendations.
  const ppPairsLeague = bowlingCombinations({ opponent: them.short, seasonFrom, seasonTo, phase: 0, groupBy: "archetypes", limit: 20 }).rows.filter((r) => r.enoughSample);
  const ppPairBest = ppPairsLeague.slice().sort((a, b) => a.runsPerOver - b.runsPerOver)[0];
  const spinSplit = (() => {
    const early = blank(), late = blank();
    for (const r of themBatting) { const fs = firstSpinOver(r); if (fs !== null) add(fs <= 4 ? early : late, r); }
    return { early: { innings: early.innings, rpo: rpo(early.tenRuns, early.tenLegal) }, later: { innings: late.innings, rpo: rpo(late.tenRuns, late.tenLegal) } };
  })();
  const breakers = new Map<string, { dismissals: number; balls: number }>();
  for (const r of themBatting) {
    const st = openingStand(r); if (!st) continue;
    for (const o of r.overs) {
      if (o.over * 6 >= st.startLegal + st.legal) break; // overs the stand was alive for (whole overs)
      const a = archetypeOf(o.bowler) ?? "Unknown type";
      const s = breakers.get(a) ?? { dismissals: 0, balls: 0 }; s.balls += o.legal; breakers.set(a, s);
    }
    if (st.ended && st.endBowler !== null) { const a = archetypeOf(st.endBowler) ?? "Unknown type"; (breakers.get(a) ?? breakers.set(a, { dismissals: 0, balls: 0 }).get(a)!).dismissals++; }
  }
  const breakerRows = [...breakers].map(([archetype, s]) => ({ archetype, dismissals: s.dismissals, balls: s.balls, ballsPerBreak: s.dismissals ? r1(s.balls / s.dismissals) : null })).filter((x) => x.balls >= 30).sort((a, b) => (a.ballsPerBreak ?? 999) - (b.ballsPerBreak ?? 999));
  const overHeat = Array.from({ length: 20 }, (_, o) => {
    let lb = 0, lf = 0, ob = 0, of = 0, lr = 0, ll = 0;
    for (const r of themBatting) for (const ov of r.overs) if (ov.over === o) {
      lb += ov.bnd; lf += ov.legal; lr += ov.runs; ll += ov.legal;
      if (usIds.has(r.bowlTeam)) { ob += ov.bnd; of += ov.legal; }
    }
    return { over: o + 1, leagueBoundaryPct: pct(lb, lf), leagueRpo: rpo(lr, ll), oursBoundaryPct: pct(ob, of), oursBalls: of };
  });
  const hottest = overHeat.slice().sort((a, b) => (b.leagueBoundaryPct ?? 0) - (a.leagueBoundaryPct ?? 0)).slice(0, 3).map((x) => x.over);

  const rec = (key: string, text: string) => { const row = matrix.find((m) => m.key === key)!; row.recommendation = text; };
  const keep = (key: string) => matrix.find((m) => m.key === key)!.status !== "worse than league";
  rec("pp", keep("pp") ? "Hold: our powerplay economy is not worse than the league's against them." : ppPairBest ? `Best observed new-ball pairing against them: ${ppPairBest.label} (${ppPairBest.runsPerOver} rpo, ${ppPairBest.balls} balls, all sides).` : "No archetype pair has enough powerplay balls against them to recommend.");
  rec("stand", breakerRows[0] ? `Most frequent breakthroughs during their opening stand: ${breakerRows[0].archetype} (a break every ${breakerRows[0].ballsPerBreak} balls, ${breakerRows[0].dismissals} breaks).` : "Too few opening-stand breaks on record.");
  rec("spin", spinSplit.early.innings >= MIN_SIDE_INNINGS && spinSplit.later.innings >= MIN_SIDE_INNINGS
    ? `Spin by over 4: ${spinSplit.early.rpo} rpo in overs 1–10 (${spinSplit.early.innings} inns) vs ${spinSplit.later.rpo} rpo when later (${spinSplit.later.innings} inns). Association, not cause.`
    : "Not enough innings with early and late spin to compare.");
  rec("bnd", `Their boundary rate peaks in overs ${hottest.join(", ")} (all sides); keep the most economical options for those overs.`);
  const deathBest = matrix.find((m) => m.key === "death")!.bestRival;
  rec("death", keep("death") ? "Hold: our death economy against them is in line with or better than the league's." : deathBest ? `${deathBest.team} conceded ${deathBest.value} rpo at the death against them (${deathBest.innings} inns): ${deathBest.detail}.` : "No rival with enough death overs against them.");

  // ── Partnership focus: their most-used pair in the window ──
  const pairBalls = new Map<string, { a: number; b: number; legal: number }>();
  for (const r of themBatting) for (const p of r.pairs) { const k = `${p.a}-${p.b}`; const s = pairBalls.get(k) ?? { a: p.a, b: p.b, legal: 0 }; s.legal += p.legal; pairBalls.set(k, s); }
  const top = [...pairBalls.values()].sort((x, y) => y.legal - x.legal)[0];
  let partnership = null;
  if (top && top.legal >= 60) {
    const vsSide = new Map<string, { runs: number; legal: number; stands: number; broken: number }>();
    const enders = new Map<number, number>();
    for (const r of themBatting) for (const p of r.pairs) if (p.a === top.a && p.b === top.b) {
      const k = shortOf(r.bowlTeam);
      const s = vsSide.get(k) ?? { runs: 0, legal: 0, stands: 0, broken: 0 };
      s.runs += p.runs; s.legal += p.legal; s.stands++; if (p.ended) s.broken++;
      vsSide.set(k, s);
      if (p.ended && p.endBowler !== null) enders.set(p.endBowler, (enders.get(p.endBowler) ?? 0) + 1);
    }
    const row = (k: string, s: { runs: number; legal: number; stands: number; broken: number }) => ({ team: k, stands: s.stands, runs: s.runs, balls: s.legal, rpo: rpo(s.runs, s.legal), runsPerStand: r1(s.runs / s.stands) });
    const all = [...vsSide].map(([k, s]) => row(k, s));
    const tot = [...vsSide.values()].reduce((a, s) => ({ runs: a.runs + s.runs, legal: a.legal + s.legal, stands: a.stands + s.stands, broken: a.broken + s.broken }), { runs: 0, legal: 0, stands: 0, broken: 0 });
    partnership = {
      batters: [{ id: top.a, name: playerName(top.a) }, { id: top.b, name: playerName(top.b) }],
      ours: all.find((x) => x.team === us.short) ?? null,
      league: row("All sides", tot),
      bestRival: all.filter((x) => x.team !== us.short && x.stands >= 2).sort((x, y) => x.runsPerStand - y.runsPerStand)[0] ?? null,
      bySide: all.sort((x, y) => x.runsPerStand - y.runsPerStand),
      brokenBy: [...enders].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([id, n]) => ({ id, name: playerName(id), archetype: archetypeOf(id), breaks: n })),
      archetypePairs: bowlingCombinations({ opponent: them.short, partnership: [top.a, top.b], seasonFrom, seasonTo, groupBy: "archetypes", limit: 12 }).rows,
      ourBowlerPairs: bowlingCombinations({ team: us.short, opponent: them.short, partnership: [top.a, top.b], seasonFrom, seasonTo, limit: 8 }).rows,
    };
  }

  // ── Danger by stage: the pair that scored most together at each stage of the innings (a stand's wicket number) ──
  // The most-used pair is nearly always the openers, so the middle order and the finishers are ranked separately.
  const STAGES = [["Top order", 0, 1, 60], ["Middle order", 2, 3, 36], ["Finishers", 4, 9, 24]] as const;
  const stageAcc = STAGES.map(() => new Map<string, { a: number; b: number; runs: number; legal: number; stands: number; oursRuns: number; oursLegal: number; oursStands: number }>());
  for (const r of themBatting) r.pairs.forEach((p, w) => {
    const si = STAGES.findIndex(([, lo, hi]) => w >= lo && w <= hi); if (si < 0) return;
    const [x, y] = p.a < p.b ? [p.a, p.b] : [p.b, p.a]; const k = `${x}-${y}`;
    const s = stageAcc[si].get(k) ?? { a: x, b: y, runs: 0, legal: 0, stands: 0, oursRuns: 0, oursLegal: 0, oursStands: 0 };
    s.runs += p.runs; s.legal += p.legal; s.stands++;
    if (usIds.has(r.bowlTeam)) { s.oursRuns += p.runs; s.oursLegal += p.legal; s.oursStands++; }
    stageAcc[si].set(k, s);
  });
  const current = new Set(squad2027(them.teamIds)?.ids ?? []); // their 2027 squad: retired or released batters are not a threat
  const dangerPairs = STAGES.map(([stage, , , minBalls], si) => {
    const best = [...stageAcc[si].values()].filter((s) => s.legal >= minBalls && (!current.size || (current.has(s.a) && current.has(s.b)))).sort((x, y) => y.runs - x.runs)[0];
    return best ? {
      stage, batters: [{ id: best.a, name: playerName(best.a) }, { id: best.b, name: playerName(best.b) }],
      runs: best.runs, balls: best.legal, stands: best.stands, rpo: rpo(best.runs, best.legal), runsPerStand: r1(best.runs / best.stands),
      vsUs: best.oursStands ? { stands: best.oursStands, runs: best.oursRuns, rpo: rpo(best.oursRuns, best.oursLegal) } : null,
    } : { stage, batters: [], runs: 0, balls: 0, stands: 0, rpo: null, runsPerStand: 0, vsUs: null };
  });

  // ── Venues: their scoring rate at grounds with enough balls (all bowling sides) ──
  const venues = new Map<number, { runs: number; legal: number }>();
  for (const r of themBatting) { const s = venues.get(r.venue) ?? { runs: 0, legal: 0 }; s.runs += r.runs; s.legal += r.legal; venues.set(r.venue, s); }
  const venueRows = [...venues].filter(([, s]) => s.legal >= 120).map(([v, s]) => ({ venue: venueOf(v)?.name ?? `Venue ${v}`, rpo: rpo(s.runs, s.legal), balls: s.legal })).sort((a, b) => b.balls - a.balls).slice(0, 6);

  // ── Projected 2027 (kept apart from the historical evidence) ──
  const ourSquad = squad2027(us.teamIds), theirSquad = squad2027(them.teamIds);
  const prof = getProfiles();
  const ourAttack = (ourSquad?.ids ?? []).map((id) => ({ id, name: playerName(id), archetype: archetypeOf(id), pp: bowlerPhaseLine(prof, id, 0), death: bowlerPhaseLine(prof, id, 2) }))
    .filter((b) => b.pp.balls + b.death.balls >= 60)
    .map((b) => ({ name: b.name, archetype: b.archetype, ppBalls: b.pp.balls, ppEcon: b.pp.economy === null ? null : r1(b.pp.economy), deathBalls: b.death.balls, deathEcon: b.death.economy === null ? null : r1(b.death.economy) }));
  const needed = ppPairBest?.label.split(" + ") ?? [];
  const executable = needed.length ? needed.every((a) => ourAttack.some((b) => b.archetype === a && b.ppBalls >= 60)) : null;
  const forecast = theirSquad?.ids.length ? bowlingForecast({ players: theirSquad.ids, seasonFrom: seasonTo - 2, seasonTo }) : null;

  const allMatchIds = [...league.matchIds];
  return {
    team: us.short, opponent: them.short,
    historical: {
      window: `${seasonFrom}–${seasonTo}`,
      matrix,
      partnership,
      dangerPairs,
      overBoundaryRisk: overHeat,
      spinIntroduction: spinSplit,
      openingStandBreakers: breakerRows,
      powerplayArchetypePairs: ppPairsLeague.slice(0, 8),
      venues: venueRows,
      threats: warRoomThreats(usIds, themIds, us.short, theirSquad?.ids.length ? theirSquad.ids : null, seasonFrom, seasonTo),
    },
    projected2027: {
      note: "Official 2027 retained squads. Bowler usage is each bowler's own IPL history with any side — not a prediction of the 2027 captain's plans or of auction signings.",
      opponentBowlingForecast: forecast ? forecast.bowlers.slice(0, 8) : [],
      opponentUnrated: theirSquad?.unrated ?? [],
      ourRetainedAttack: ourAttack,
      bestObservedPairing: ppPairBest ? { label: ppPairBest.label, rpo: ppPairBest.runsPerOver, balls: ppPairBest.balls } : null,
      canExecuteBestPairing: executable,
    },
    filters: { team: us.short, opponent: them.short, seasonFrom, seasonTo },
    sample: { opponentInnings: league.innings, ourInnings: ours?.innings ?? 0 },
    matchIds: allMatchIds,
    meta: {
      source: "CricField IPL warehouse (Cricsheet ball-by-ball); official 2027 retention release",
      warehouseVersion: warehouseVersion(),
      definitions: {
        league: "Every franchise's bowling against this opponent in the window (including ours).",
        bestRival: `The other franchise with the best value, with at least ${MIN_SIDE_INNINGS} innings against them.`,
        openingStand: "Runs and balls of the first partnership of the innings.",
        spinIntroduction: "First over bowled by a spinner (bowling style from player profiles); scoring rate in overs 1–10.",
        boundaryPct: "Fours and sixes per ball faced.",
        causality: "Comparisons are associations; they do not control for venue, line-up or match state.",
      },
    } satisfies TacticalMeta,
  };
}

