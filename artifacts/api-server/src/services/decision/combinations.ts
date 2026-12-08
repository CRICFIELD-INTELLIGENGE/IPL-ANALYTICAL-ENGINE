// Tactical Playbook — bowling combination effectiveness.
//
// A "pair" is two bowlers of the same side bowling back-to-back overs in an innings: each over is credited to the
// pair it forms with the over before it (an innings' first over goes to the new-ball pair, overs 1–2), so every over
// is counted exactly once.
// Optional filters narrow the balls to one batting partnership, one batting side, one phase or a season range.
// Runs prevented above expectation compares each ball with the league's runs per ball in the same season and phase,
// so it adjusts for era and phase only — not for batter or venue quality.

import { F_FACED, F_LEGAL, F_WICKET, F_BOWLER_WICKET, getBallColumns, getInningsRanges, type BallColumns } from "./ball-context";
import { phaseOf, PHASE_LABEL } from "./match-model";
import { playerName } from "./innings-snapshot";
import { bowlingSubtype, getPlayerMeta } from "./player-profiles";
import { resolveFranchise } from "./stats-engine";
import { wilson } from "./dew-impact";

export const MIN_PAIR_BALLS = 60; // ten overs: below this a pair is listed but flagged as too small to judge

export interface CombinationQuery {
  /** Bowling side (franchise code). Omit for every side. */
  team?: string;
  /** Batting side (franchise code). */
  opponent?: string;
  /** Restrict to balls faced while these two batters were together (IPL player ids). */
  partnership?: [number, number];
  seasonFrom?: number;
  seasonTo?: number;
  phase?: 0 | 1 | 2;
  groupBy?: "bowlers" | "archetypes";
  limit?: number;
}

export interface CombinationRow {
  key: string;
  label: string;
  bowlers?: { id: number; name: string; archetype: string | null }[];
  overs: number;
  balls: number;
  runs: number;
  runsPerOver: number;
  dotPct: number;
  dotCi: [number, number] | null;
  boundaryPct: number;
  boundaryCi: [number, number] | null;
  wickets: number;
  ballsPerWicket: number | null;
  bigOverPct: number;
  runsPreventedAboveExpected: number;
  enoughSample: boolean;
  matchIds: string[];
}

export interface TacticalMeta {
  source: string;
  warehouseVersion: string;
  definitions: Record<string, string>;
}

export function warehouseVersion(c: BallColumns = getBallColumns()): string {
  let last = "";
  for (const m of c.matches) if (m.date > last) last = m.date;
  return `ipl-sqlite:${c.matches.length}m:${last}`;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

let leagueCache: Map<number, number> | null = null;
/** League runs per legal ball by season×phase (key season*3+phase). Extras count, as they cost the bowling side. */
function leagueRunsPerBall(c: BallColumns): Map<number, number> {
  if (leagueCache) return leagueCache;
  const runs = new Map<number, number>(), balls = new Map<number, number>();
  for (let i = 0; i < c.n; i++) {
    const k = c.season[i] * 3 + phaseOf(c.over[i]);
    runs.set(k, (runs.get(k) ?? 0) + c.totalRuns[i]);
    if (c.flags[i] & F_LEGAL) balls.set(k, (balls.get(k) ?? 0) + 1);
  }
  leagueCache = new Map([...runs].map(([k, r]) => [k, r / (balls.get(k) || 1)]));
  return leagueCache;
}

interface Acc {
  overs: Set<string>; balls: number; runs: number; dots: number; faced: number; boundaries: number;
  wickets: number; expected: number; bigOvers: number; matches: Set<string>;
}

export function bowlingCombinations(q: CombinationQuery): { rows: CombinationRow[]; filters: CombinationQuery; sample: { balls: number; overs: number }; meta: TacticalMeta } {
  const c = getBallColumns();
  const ours = q.team ? resolveFranchise(q.team) : undefined;
  const theirs = q.opponent ? resolveFranchise(q.opponent) : undefined;
  if ((q.team && !ours) || (q.opponent && !theirs)) throw new Error("unknown_team");
  const bowlIds = ours ? new Set(ours.teamIds) : null;
  const batIds = theirs ? new Set(theirs.teamIds) : null;
  const pair = q.partnership ? new Set(q.partnership) : null;
  const league = leagueRunsPerBall(c);
  const meta = getPlayerMeta();
  const archetype = (pid: number) => { const m = meta.get(pid); return m ? bowlingSubtype(m) : null; };
  const groupBy = q.groupBy ?? "bowlers";

  const acc = new Map<string, Acc>();
  let totalBalls = 0;
  const overKeys = new Set<string>();
  const flushOver = (i0: number, end: number, bowler: number, partner: number) => {
    if (partner < 0 || partner === bowler) return; // one-over innings or a bowler following himself
    const [prevBowler, curBowler] = [partner, bowler];
    const season = c.season[i0], ph = phaseOf(c.over[i0]);
    if (q.seasonFrom && season < q.seasonFrom) return;
    if (q.seasonTo && season > q.seasonTo) return;
    if (q.phase !== undefined && ph !== q.phase) return;
    if (bowlIds && !bowlIds.has(c.bowlingTeam[i0])) return;
    if (batIds && !batIds.has(c.battingTeam[i0])) return;
    const [a, b] = prevBowler < curBowler ? [prevBowler, curBowler] : [curBowler, prevBowler];
    let key: string;
    if (groupBy === "archetypes") {
      const ta = archetype(a), tb = archetype(b);
      if (!ta || !tb) return; // unknown types are left out rather than guessed
      key = [ta, tb].sort().join(" + ");
    } else key = `${a}-${b}`;
    let s = acc.get(key);
    let overRuns = 0, used = false;
    for (let i = i0; i < end; i++) {
      if (pair && !(pair.has(c.batter[i]) && pair.has(c.nonStriker[i]))) continue;
      if (!s) { s = { overs: new Set(), balls: 0, runs: 0, dots: 0, faced: 0, boundaries: 0, wickets: 0, expected: 0, bigOvers: 0, matches: new Set() }; acc.set(key, s); }
      used = true;
      const f = c.flags[i];
      s.runs += c.totalRuns[i];
      overRuns += c.totalRuns[i];
      if (f & F_LEGAL) { s.balls++; totalBalls++; s.expected += league.get(season * 3 + ph) ?? 0; if (c.totalRuns[i] === 0) s.dots++; }
      if (f & F_FACED) { s.faced++; if (c.batterRuns[i] === 4 || c.batterRuns[i] === 6) s.boundaries++; }
      // Bowler-credited wickets only; with a partnership filter any dismissal ends it, so count those too.
      if (pair ? f & F_WICKET : f & F_BOWLER_WICKET) s.wickets++;
    }
    if (!used || !s) return;
    const ok = `${c.innings[i0]}:${c.over[i0]}`;
    s.overs.add(ok); overKeys.add(ok);
    s.matches.add(c.matches[c.match[i0]].matchId);
    if (!pair && overRuns >= 12) s.bigOvers++; // big overs only mean something for whole overs
  };
  // Each over pairs with the over before it; an innings' first over pairs with the second (the new-ball pair).
  for (const [start, end] of getInningsRanges().values()) {
    const overs: [number, number, number][] = []; // [start, end, bowler]
    for (let i = start; i < end; i++) {
      const last = overs.at(-1);
      if (!last || c.over[i] !== c.over[last[0]]) overs.push([i, i + 1, c.bowler[i]]);
      else last[1] = i + 1;
    }
    overs.forEach(([s, e, b], j) => flushOver(s, e, b, (j > 0 ? overs[j - 1] : overs[1])?.[2] ?? -1));
  }

  const rows: CombinationRow[] = [...acc].map(([key, s]) => {
    const ids = groupBy === "bowlers" ? key.split("-").map(Number) : null;
    return {
      key,
      label: ids ? ids.map(playerName).join(" + ") : key,
      bowlers: ids?.map((id) => ({ id, name: playerName(id), archetype: archetype(id) })),
      overs: s.overs.size,
      balls: s.balls,
      runs: s.runs,
      runsPerOver: s.balls ? r1((s.runs * 6) / s.balls) : 0,
      dotPct: s.balls ? r1((s.dots * 100) / s.balls) : 0,
      dotCi: wilson(s.dots, s.balls),
      boundaryPct: s.faced ? r1((s.boundaries * 100) / s.faced) : 0,
      boundaryCi: wilson(s.boundaries, s.faced),
      wickets: s.wickets,
      ballsPerWicket: s.wickets ? r1(s.balls / s.wickets) : null,
      bigOverPct: s.overs.size ? r1((s.bigOvers * 100) / s.overs.size) : 0,
      runsPreventedAboveExpected: r1(s.expected - s.runs),
      enoughSample: s.balls >= MIN_PAIR_BALLS,
      matchIds: [...s.matches].slice(0, 50),
    };
  });
  rows.sort((x, y) => Number(y.enoughSample) - Number(x.enoughSample) || y.runsPreventedAboveExpected - x.runsPreventedAboveExpected);
  return {
    rows: rows.slice(0, q.limit ?? 50),
    filters: q,
    sample: { balls: totalBalls, overs: overKeys.size },
    meta: {
      source: "IPL ball-by-ball warehouse (Cricsheet)",
      warehouseVersion: warehouseVersion(c),
      definitions: {
        pair: "Two bowlers of one side bowling consecutive overs; each over is credited to the pair it forms with the previous over; over 1 goes to the new-ball pair (overs 1–2).",
        runsPerOver: "All runs including extras per six legal balls.",
        boundaryPct: "Fours and sixes per ball faced.",
        runsPreventedAboveExpected: `League runs per ball for the same season and phase (${PHASE_LABEL.join(", ")}) times legal balls, minus runs conceded. Adjusts for era and phase only.`,
        bigOverPct: "Share of overs costing 12 or more (whole overs only, so not shown with a partnership filter).",
        enoughSample: `At least ${MIN_PAIR_BALLS} legal balls.`,
        ci: "95% Wilson interval, in percent.",
      },
    },
  };
}
