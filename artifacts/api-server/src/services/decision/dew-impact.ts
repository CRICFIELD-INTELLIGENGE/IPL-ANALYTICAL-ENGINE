// Dew & Ball Wear — second-innings effect at a ground.
//
// The warehouse has no weather, humidity or start-time data, so dew is never
// measured directly. What it can show is what dew does: how the same ground
// plays in the second innings against the first, phase by phase, and whether
// chasing sides win more there than across the league. Every number is a
// count over real deliveries; small samples are flagged, not hidden.

import { F_LEGAL, F_WICKET, getBallColumns } from "./ball-context";
import { getPlayerMeta } from "./player-profiles";
import { resolveVenue } from "./stats-engine";

const PHASES = [
  { key: "pp", label: "Powerplay (1–6)", from: 0, to: 5 },
  { key: "middle", label: "Middle (7–15)", from: 6, to: 14 },
  { key: "death", label: "Death (16–20)", from: 15, to: 19 },
] as const;

interface Acc { balls: number; runs: number; boundaries: number; wickets: number; spinBalls: number; spinRuns: number; spinSq: number; paceBalls: number; paceRuns: number; paceSq: number }
const acc = (): Acc => ({ balls: 0, runs: 0, boundaries: 0, wickets: 0, spinBalls: 0, spinRuns: 0, spinSq: 0, paceBalls: 0, paceRuns: 0, paceSq: 0 });

export interface PhaseLine { balls: number; runRate: number | null; boundaryPct: number | null; ballsPerWicket: number | null; spinEconomy: number | null; spinBalls: number; paceEconomy: number | null; paceBalls: number }
export interface GripLine { delta: number | null; leagueDelta: number | null; vsLeague: number | null; se: number | null; beyondNoise: boolean; balls: number }
export interface DewImpactReport {
  venue: string; key: string; seasons: [number, number];
  matches: number; decided: number; chaseWins: number;
  chaseWinPct: number | null; chaseWinCi: [number, number] | null; leagueChaseWinPct: number | null;
  tossFieldPct: number | null; tossWinnerWonPct: number | null;
  phases: { key: string; label: string; first: PhaseLine; second: PhaseLine; league: { first: PhaseLine; second: PhaseLine } }[];
  /** Death-overs economy, second innings minus first, at the ground and across the league; "beyond noise" when the ground's gap differs from the league's by 2+ standard errors. */
  grip: { spin: GripLine; pace: GripLine };
}

export const MIN_GRIP_BALLS = 120;

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

function line(a: Acc): PhaseLine {
  return {
    balls: a.balls,
    runRate: a.balls ? r2((a.runs / a.balls) * 6) : null,
    boundaryPct: a.balls ? r1((a.boundaries / a.balls) * 100) : null,
    ballsPerWicket: a.wickets ? r1(a.balls / a.wickets) : null,
    spinEconomy: a.spinBalls ? r2((a.spinRuns / a.spinBalls) * 6) : null, spinBalls: a.spinBalls,
    paceEconomy: a.paceBalls ? r2((a.paceRuns / a.paceBalls) * 6) : null, paceBalls: a.paceBalls,
  };
}

/** Wilson 95% interval for a win rate, in percent. */
export function wilson(wins: number, n: number): [number, number] | null {
  if (!n) return null;
  const z = 1.96, p = wins / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [r1(Math.max(0, c - h) * 100), r1(Math.min(1, c + h) * 100)];
}

export function buildDewImpact(venueKey: string, years = 5): DewImpactReport {
  const ref = resolveVenue(venueKey);
  if (!ref) throw new Error("unknown_venue");
  const c = getBallColumns();
  const meta = getPlayerMeta();
  let last = 0;
  for (let i = 0; i < c.n; i++) if (c.season[i] > last) last = c.season[i];
  const from = last - years + 1;
  const ids = new Set(ref.venueIds);

  // [venue|league][innings 0/1][phase]
  const grid = [0, 1].map(() => [0, 1].map(() => PHASES.map(acc)));
  const firstBat = [new Map<number, number>(), new Map<number, number>()];
  for (let i = 0; i < c.n; i++) {
    const inn = c.inningsNumber[i];
    if (inn > 2 || c.season[i] < from) continue;
    const m = c.matches[c.match[i]];
    // Shortened chases move the phases; keep only full 20-over games.
    if (m.target && m.target.balls !== 120) continue;
    const scopes = ids.has(c.venue[i]) ? [0, 1] : [1];
    if (inn === 1) for (const s of scopes) firstBat[s].set(c.match[i], c.battingTeam[i]);
    const ph = PHASES.findIndex((p) => c.over[i] >= p.from && c.over[i] <= p.to);
    if (ph < 0) continue;
    const legal = (c.flags[i] & F_LEGAL) !== 0;
    const type = meta.get(c.bowler[i])?.bowlingType;
    for (const s of scopes) {
      const a = grid[s][inn - 1][ph];
      a.runs += c.totalRuns[i];
      if (c.flags[i] & F_WICKET) a.wickets++;
      if (legal) a.balls++;
      // shortcut: a 4 or 6 off the bat counts as a boundary (all-run fours are rare), until the columns carry is_boundary.
      if (c.batterRuns[i] === 4 || c.batterRuns[i] === 6) a.boundaries++;
      const k = c.conceded[i];
      if (type === "spin") { a.spinRuns += k; a.spinSq += k * k; if (legal) a.spinBalls++; }
      else if (type === "pace") { a.paceRuns += k; a.paceSq += k * k; if (legal) a.paceBalls++; }
    }
  }

  const record = (s: number) => {
    let decided = 0, chased = 0, tossed = 0, field = 0, tossWon = 0;
    for (const [mi, bat1] of firstBat[s]) {
      const m = c.matches[mi];
      if (m.tossDecision) { tossed++; if (m.tossDecision === "field") field++; }
      if (m.winner === null) continue;
      decided++;
      if (m.winner !== bat1) chased++;
      if (m.tossWinner === m.winner) tossWon++;
    }
    return { matches: firstBat[s].size, decided, chased, tossed, field, tossWon };
  };
  const v = record(0), lg = record(1);
  const pct = (a: number, b: number) => (b ? r1((a / b) * 100) : null);

  const death = PHASES.length - 1;
  const gripLine = (kind: "spin" | "pace"): GripLine => {
    const [b, r, q] = kind === "spin" ? (["spinBalls", "spinRuns", "spinSq"] as const) : (["paceBalls", "paceRuns", "paceSq"] as const);
    const econ = (a: Acc) => (a[b] ? (a[r] / a[b]) * 6 : null);
    // Economy variance from per-delivery runs: var(runs per ball) * 36 / balls.
    const econVar = (a: Acc) => (a[b] > 1 ? (36 * (a[q] / a[b] - (a[r] / a[b]) ** 2)) / a[b] : null);
    const [v1, v2, l1, l2] = [grid[0][0][death], grid[0][1][death], grid[1][0][death], grid[1][1][death]];
    const e = [econ(v1), econ(v2), econ(l1), econ(l2)];
    const delta = e[0] === null || e[1] === null ? null : e[1] - e[0];
    const leagueDelta = e[2] === null || e[3] === null ? null : e[3] - e[2];
    const va = econVar(v1), vb = econVar(v2);
    const se = va === null || vb === null ? null : Math.sqrt(va + vb);
    const vsLeague = delta === null || leagueDelta === null ? null : delta - leagueDelta;
    return {
      delta: delta === null ? null : r2(delta), leagueDelta: leagueDelta === null ? null : r2(leagueDelta),
      vsLeague: vsLeague === null ? null : r2(vsLeague), se: se === null ? null : r2(se),
      // Under 20 overs a side the normal approximation is weak, and with many grounds tested a 2-SE hit turns up by chance.
      beyondNoise: Math.min(v1[b], v2[b]) >= MIN_GRIP_BALLS && vsLeague !== null && se !== null && se > 0 && Math.abs(vsLeague) >= 2 * se,
      balls: Math.min(v1[b], v2[b]),
    };
  };

  return {
    venue: ref.name, key: ref.key, seasons: [from, last],
    matches: v.matches, decided: v.decided, chaseWins: v.chased,
    chaseWinPct: pct(v.chased, v.decided), chaseWinCi: wilson(v.chased, v.decided), leagueChaseWinPct: pct(lg.chased, lg.decided),
    tossFieldPct: pct(v.field, v.tossed), tossWinnerWonPct: pct(v.tossWon, v.decided),
    phases: PHASES.map((p, k) => ({
      key: p.key, label: p.label,
      first: line(grid[0][0][k]), second: line(grid[0][1][k]),
      league: { first: line(grid[1][0][k]), second: line(grid[1][1][k]) },
    })),
    grip: { spin: gripLine("spin"), pace: gripLine("pace") },
  };
}
