// Tactical Playbook — Season Review and match case study (Squad HQ › Tactical Intelligence › Season Review).
//
// Every match a franchise played in a season, with phase lines against the league par for that season, the biggest
// win-probability swings of the chase, expensive overs, the best partnership and the players furthest above or below
// par. Recurring problems are only those that repeat across the season (≥ MIN_RECURRING matches), not one-off failures.
// The case study answers A–F of the brief from the same records plus existing engines (win probability, replay links).

import { getBallColumns } from "./ball-context";
import { overWinProbability } from "./decision-replay";
import { playerName, resultText } from "./innings-snapshot";
import { venueOf } from "./stats-engine";
import { getProfiles, bowlerPhaseLine, batterPhaseLine } from "./match-model";
import { warehouseVersion, type TacticalMeta } from "./combinations";
import {
  allInnings, franchiseOrThrow, leaguePar, matchOf, pct, PHASES, r1, rpo, shortOf, archetypeOf, firstSpinOver, squad2027,
  type InningsRec,
} from "./tactical-common";

export const MIN_RECURRING = 4; // a problem must show up in at least four matches of the season
export const PHASE_GAP = 1.5; // runs per over worse than league par to count as a bad phase

const DIMS = [
  { key: "bat0", label: "Powerplay batting", side: "bat", phase: 0 },
  { key: "bat1", label: "Middle-overs batting", side: "bat", phase: 1 },
  { key: "bat2", label: "Death batting", side: "bat", phase: 2 },
  { key: "bowl0", label: "Powerplay bowling", side: "bowl", phase: 0 },
  { key: "bowl1", label: "Middle-overs bowling", side: "bowl", phase: 1 },
  { key: "bowl2", label: "Death bowling", side: "bowl", phase: 2 },
] as const;
export type DimKey = (typeof DIMS)[number]["key"];
export const DIM_LABEL: Record<DimKey, string> = Object.fromEntries(DIMS.map((d) => [d.key, d.label])) as Record<DimKey, string>;

const meta = (): TacticalMeta => ({
  source: "CricField IPL warehouse (Cricsheet ball-by-ball)",
  warehouseVersion: warehouseVersion(),
  definitions: {
    par: "League rate in the same season and phase. Batting: league runs per ball faced; bowling: league runs conceded per legal ball. Adjusts for era and phase only.",
    phaseGap: `A phase counts as a problem when it was at least ${PHASE_GAP} runs per over worse than league par.`,
    recurring: `Recurring = a problem in at least ${MIN_RECURRING} matches of the season.`,
    winProbability: "Chase win probability from the existing match model (second innings only).",
    expensiveOver: "An over of 15 or more runs conceded.",
  },
});

/** Runs per over in one phase versus league par, from one side's view (positive = good). */
function phaseView(r: InningsRec, phase: number, side: "bat" | "bowl") {
  const p = r.phases[phase];
  if (!p.legal) return null;
  const par = leaguePar(r.season, phase);
  const actual = (p.runs / p.legal) * 6;
  // League runs per over including extras ≈ conceded-per-ball × 6; used for both sides so they compare.
  const league = par.concededPerBall * 6;
  return { rpo: r1(actual), league: r1(league), wkts: p.wkts, balls: p.legal, bndPct: pct(p.bnd, p.faced), edge: r1(side === "bat" ? actual - league : league - actual) };
}

function teamInnings(teamIds: Set<number>, season?: number) {
  return allInnings().filter((r) => (season === undefined || r.season === season) && (teamIds.has(r.batTeam) || teamIds.has(r.bowlTeam)));
}

function swings(matchId: string, us: number, m: ReturnType<typeof matchOf>, chase?: InningsRec) {
  const wp = overWinProbability(matchId);
  if (!wp || !chase) return { curve: null as null | { over: number; us: number }[], turning: [] as { over: number; delta: number; by: string; detail: string }[] };
  const usIsTeam1 = m.team1 === us;
  const curve = wp.map((p) => ({ over: p.over, us: usIsTeam1 ? p.team1 : p.team2 }));
  const turning = curve.slice(1).map((p, i) => ({ over: p.over, delta: r1(p.us - curve[i].us) }))
    .filter((t) => Math.abs(t.delta) >= 8).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 4)
    .map((t) => {
      const o = chase.overs.find((x) => x.over === t.over - 1);
      return { ...t, by: o ? playerName(o.bowler) : "—", detail: o ? `${o.runs} run${o.runs === 1 ? "" : "s"}${o.wkts ? `, ${o.wkts} wkt` : ""} off ${playerName(o.bowler)}` : "" };
    });
  return { curve, turning };
}

function matchRow(us: Set<number>, list: InningsRec[]) {
  const m = matchOf(list[0]);
  const bat = list.find((r) => us.has(r.batTeam) && r.number <= 2);
  const bowl = list.find((r) => us.has(r.bowlTeam) && r.number <= 2);
  const usId = bat?.batTeam ?? bowl!.bowlTeam;
  const oppId = m.team1 === usId ? m.team2 : m.team1;
  const chase = list.find((r) => r.number === 2);
  const { curve, turning } = swings(m.matchId, usId, m, chase);
  const scoreOf = (r?: InningsRec) => (r ? `${r.runs}/${r.wkts} (${Math.floor(r.legal / 6)}.${r.legal % 6})` : "—");
  const phases = [0, 1, 2].map((ph) => ({ phase: PHASES[ph], bat: bat ? phaseView(bat, ph, "bat") : null, bowl: bowl ? phaseView(bowl, ph, "bowl") : null }));
  const problems: string[] = [];
  phases.forEach((p, ph) => {
    if (p.bat && p.bat.edge <= -PHASE_GAP) problems.push(`bat${ph}`);
    if (p.bowl && p.bowl.edge <= -PHASE_GAP) problems.push(`bowl${ph}`);
  });
  type Contribution = { id: number; name: string; role: "bat" | "bowl"; line: string; vsPar: number };
  const above: Contribution[] = (bat?.batters ?? []).filter((b) => b.faced >= 6).map((b): Contribution => ({ id: b.id, name: playerName(b.id), role: "bat", line: `${b.runs} (${b.faced})`, vsPar: r1(b.runs - b.par) }))
    .concat((bowl?.bowlers ?? []).filter((b) => b.legal >= 6).map((b): Contribution => ({ id: b.id, name: playerName(b.id), role: "bowl", line: `${b.wkts}/${b.conceded} (${Math.floor(b.legal / 6)}.${b.legal % 6})`, vsPar: r1(b.par - b.conceded) })))
    .sort((a, b) => b.vsPar - a.vsPar);
  const bestPair = (bat?.pairs ?? []).slice().sort((a, b) => b.runs - a.runs)[0];
  const won = m.winner === null ? null : m.winner === usId;
  return {
    matchId: m.matchId, date: m.date, season: Number(m.season), stage: m.stage, knockout: m.knockout,
    opponent: shortOf(oppId), venue: venueOf(m.venue)?.name ?? "", result: resultText(m), won,
    toss: m.tossWinner === null ? null : { won: m.tossWinner === usId, decision: m.tossDecision },
    battedFirst: bat ? bat.number === 1 : null,
    score: { us: scoreOf(bat), them: scoreOf(bowl) },
    phases, problems,
    winProbability: curve, turningPoints: turning,
    expensiveOvers: (bowl?.overs ?? []).filter((o) => o.runs >= 15).map((o) => ({ over: o.over + 1, bowler: playerName(o.bowler), runs: o.runs })),
    bestPartnership: bestPair ? { batters: `${playerName(bestPair.a)} & ${playerName(bestPair.b)}`, runs: bestPair.runs, balls: bestPair.legal } : null,
    aboveExpectation: above.slice(0, 3).filter((x) => x.vsPar > 0),
    belowExpectation: above.slice(-3).reverse().filter((x) => x.vsPar < 0),
    firstSpinOver: bowl ? firstSpinOver(bowl) : null,
    replay: chase ? { matchId: m.matchId, fieldingCaptain: shortOf(chase.bowlTeam), ours: us.has(chase.bowlTeam) } : null,
  };
}

export function seasonsPlayed(team: string): number[] {
  const f = franchiseOrThrow(team);
  const ids = new Set(f.teamIds);
  return [...new Set(teamInnings(ids).map((r) => r.season))].sort((a, b) => b - a);
}

export function seasonReview(team: string, season: number) {
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const byMatch = new Map<number, InningsRec[]>();
  for (const r of teamInnings(us, season)) (byMatch.get(r.matchIdx) ?? byMatch.set(r.matchIdx, []).get(r.matchIdx)!).push(r);
  const matches = [...byMatch.values()].map((l) => matchRow(us, l.sort((a, b) => a.number - b.number))).sort((a, b) => a.date.localeCompare(b.date));

  const recurring = DIMS.map((d) => {
    const hit = matches.filter((m) => m.problems.includes(d.key));
    const side = d.side, ph = d.phase;
    const lines = matches.map((m) => m.phases[ph][side]).filter((x): x is NonNullable<typeof x> => !!x);
    const balls = lines.reduce((s, x) => s + x.balls, 0);
    const seasonRpo = balls ? r1(lines.reduce((s, x) => s + x.rpo * x.balls, 0) / balls) : null;
    const league = balls ? r1(lines.reduce((s, x) => s + x.league * x.balls, 0) / balls) : null;
    return {
      key: d.key, label: d.label, matches: hit.length, lostOfThose: hit.filter((m) => m.won === false).length,
      seasonRpo, league, balls, recurring: hit.length >= MIN_RECURRING, matchIds: hit.map((m) => m.matchId),
    };
  });
  const played = matches.filter((m) => m.won !== null);
  return {
    team: f.short, season,
    record: { played: matches.length, won: played.filter((m) => m.won).length, lost: played.filter((m) => m.won === false).length, noResult: matches.length - played.length },
    league: matches.filter((m) => !m.knockout), playoffs: matches.filter((m) => m.knockout),
    recurring: recurring.sort((a, b) => b.matches - a.matches),
    filters: { team: f.short, season },
    sample: { matches: matches.length },
    matchIds: matches.map((m) => m.matchId),
    meta: meta(),
  };
}

/** A–F tactical case study for one match from one franchise's side. */
export function matchCaseStudy(matchId: string, team: string) {
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const c = getBallColumns();
  const mi = c.matchIndex.get(matchId);
  if (mi === undefined) throw new Error("unknown_match");
  const list = allInnings().filter((r) => r.matchIdx === mi).sort((a, b) => a.number - b.number);
  if (!list.some((r) => us.has(r.batTeam) || us.has(r.bowlTeam))) throw new Error("team_not_in_match");
  const row = matchRow(us, list);
  const season = row.season;
  const bowl = list.find((r) => us.has(r.bowlTeam) && r.number <= 2);
  const bat = list.find((r) => us.has(r.batTeam) && r.number <= 2);
  const oppIds = new Set(franchiseOrThrow(row.opponent).teamIds);

  // B. What worked — players above par, the best partnership, our consecutive-over bowling pairs.
  const pairRuns = new Map<string, { label: string; runs: number; legal: number; wkts: number }>();
  (bowl?.overs ?? []).forEach((o, j, all) => {
    const prev = all[j - 1] ?? all[1];
    if (!prev || prev.bowler === o.bowler) return;
    const [a, b] = [o.bowler, prev.bowler].sort((x, y) => x - y);
    const k = `${a}-${b}`;
    const s = pairRuns.get(k) ?? { label: `${playerName(a)} + ${playerName(b)}`, runs: 0, legal: 0, wkts: 0 };
    s.runs += o.conceded; s.legal += o.legal; s.wkts += o.wkts;
    pairRuns.set(k, s);
  });
  const pairs = [...pairRuns.values()].filter((p) => p.legal >= 12).map((p) => ({ ...p, rpo: rpo(p.runs, p.legal) })).sort((a, b) => (a.rpo ?? 99) - (b.rpo ?? 99));

  // C. What went wrong — phases below par, expensive overs, bowlers left with overs unused.
  const unused = (bowl?.bowlers ?? []).filter((b) => b.overs.length < 4 && b.legal >= 6 && b.par - b.conceded > 0)
    .map((b) => ({ name: playerName(b.id), overs: b.overs.length, vsPar: r1(b.par - b.conceded) }));

  // D. Other franchises against the same opponent this season, phase by phase.
  const rivals = allInnings().filter((r) => r.season === season && r.number <= 2 && !us.has(r.batTeam) && !us.has(r.bowlTeam) && (oppIds.has(r.batTeam) || oppIds.has(r.bowlTeam)));
  const rivalPhase = (side: "bat" | "bowl", ph: number) => {
    const byTeam = new Map<string, { runs: number; legal: number; wkts: number }>();
    for (const r of rivals) {
      const rivalSide = side === "bowl" ? (oppIds.has(r.batTeam) ? r.bowlTeam : null) : (oppIds.has(r.bowlTeam) ? r.batTeam : null);
      if (rivalSide === null) continue;
      const p = r.phases[ph], k = shortOf(rivalSide);
      const s = byTeam.get(k) ?? { runs: 0, legal: 0, wkts: 0 };
      s.runs += p.runs; s.legal += p.legal; s.wkts += p.wkts; byTeam.set(k, s);
    }
    const all = [...byTeam].map(([t, s]) => ({ team: t, rpo: rpo(s.runs, s.legal), wkts: s.wkts, balls: s.legal })).filter((x) => x.balls >= 18);
    const tot = [...byTeam.values()].reduce((a, s) => ({ runs: a.runs + s.runs, legal: a.legal + s.legal }), { runs: 0, legal: 0 });
    const best = all.sort((a, b) => (side === "bowl" ? (a.rpo ?? 99) - (b.rpo ?? 99) : (b.rpo ?? 0) - (a.rpo ?? 0)))[0] ?? null;
    return { others: rpo(tot.runs, tot.legal), othersBalls: tot.legal, best };
  };
  const comparison = [0, 1, 2].flatMap((ph) => (["bowl", "bat"] as const).map((side) => ({
    dimension: `${PHASES[ph]} ${side === "bowl" ? "bowling" : "batting"}`, ours: row.phases[ph][side]?.rpo ?? null, ...rivalPhase(side, ph),
  })));

  // F. 2027 — can the retained squad cover the problem phases? Uses the match model's phase lines (all IPL history).
  const squad = squad2027(f.teamIds);
  const prof = getProfiles();
  const cover = row.problems.map((key) => {
    const ph = Number(key.slice(-1)), side = key.startsWith("bat") ? "bat" : "bowl";
    const par = leaguePar(season, ph);
    const options = (squad?.ids ?? []).map((id) => {
      if (side === "bowl") {
        const l = bowlerPhaseLine(prof, id, ph);
        return l.balls >= 60 && l.economy !== null ? { name: playerName(id), balls: l.balls, value: r1(l.economy), better: l.economy < par.concededPerBall * 6 } : null;
      }
      const l = batterPhaseLine(prof, id, ph);
      return l.balls >= 60 && l.strikeRate !== null ? { name: playerName(id), balls: l.balls, value: r1(l.strikeRate), better: l.strikeRate > par.batPerBall * 100 } : null;
    }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => (side === "bowl" ? a.value - b.value : b.value - a.value));
    return { problem: DIM_LABEL[key as DimKey], metric: side === "bowl" ? "economy" : "strike rate", league: r1(side === "bowl" ? par.concededPerBall * 6 : par.batPerBall * 100), retainedOptions: options.slice(0, 5), coveredInternally: options.some((o) => o.better) };
  });

  return {
    team: f.short, match: row,
    whatHappened: { score: row.score, phases: row.phases, winProbability: row.winProbability, turningPoints: row.turningPoints, toss: row.toss, battedFirst: row.battedFirst },
    whatWorked: { players: row.aboveExpectation, partnership: row.bestPartnership, bowlingPairs: pairs.slice(0, 3) },
    whatWentWrong: {
      phases: row.problems.map((k) => DIM_LABEL[k as DimKey]), players: row.belowExpectation, expensiveOvers: row.expensiveOvers, bowlersWithOversLeft: unused,
      spin: bowl ? { firstSpinOver: firstSpinOver(bowl), spinOvers: bowl.overs.filter((o) => /spin|Off|Leg|orthodox/i.test(archetypeOf(o.bowler) ?? "")).length } : null,
    },
    othersVsSameOpponent: { season, rows: comparison, note: "Other franchises' phase run rates against the same opponent this season. Association only: different venues, conditions and line-ups." },
    alternatives: {
      replay: row.replay,
      strategySim: bat && bowl ? { bat: row.opponent, bowl: f.short, season, venue: c.matches[mi].venue } : null,
      note: "Decision Replay re-simulates the fielding captain's bowling choices in the chase; it is model output, not a record of intent.",
    },
    for2027: cover,
    filters: { team: f.short, matchId },
    sample: { innings: list.length },
    matchIds: [matchId],
    meta: { ...meta(), modelVersion: "match-model outcome tables (decision engines)" },
  };
}
