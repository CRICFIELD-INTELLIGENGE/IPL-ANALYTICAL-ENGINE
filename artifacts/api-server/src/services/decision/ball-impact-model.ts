// Impact model — every ball is scored against what an average player would have done in the same
// situation, using only our own completed-ball store (IPL, innings 1 and 2, no super overs).
//
//   Expected runs  : multiplicative model  ctx(over × wickets down) × innings × season × ground × opponent skill
//   Expected outs  : same factors, fitted to the wicket rate
//   Wicket cost    : runs a team loses by being one more down at that over (first-innings run-to-go table)
//
//   Batter impact  =  RAE − (realDAR − xDAR)           RAE = runs − xRuns, DAR = summed wicket cost
//   Bowler impact  =  (realDAR − xDAR) − RAE           RAE = runs conceded − xRuns conceded
//
// A player's own skill factor is left out of his own expected value, so he is measured against an
// average batter/bowler facing the same opposition quality, not against himself. Positive is good.

import { F_BOWLER_WICKET, F_FACED, F_LEGAL, F_STRIKER_OUT, getBallColumns } from "./ball-context";
import { playerName } from "./innings-snapshot";
import { resolveFranchise, resolveVenue } from "./stats-engine";
import { resolvePlayerId } from "./player-summary";

export type ImpactPhase = "powerplay" | "middle" | "death";
export interface ImpactFilter { from?: number; to?: number; innings?: 1 | 2; phase?: ImpactPhase; opponent?: string; venue?: string; team?: string }

const PHASE_KEY: ImpactPhase[] = ["powerplay", "middle", "death"];
const phaseIdx = (ov: number) => (ov < 6 ? 0 : ov < 15 ? 1 : 2);
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

interface Group { idx: Int32Array; size: number; k: number }
interface Fit { mu: number; f: Float32Array[] }

/** Multiplicative model fitted by shrunk iterative proportional updates: F ← F · (n·A/E + K) / (n + K). */
function fit(y: Float32Array, mask: Uint8Array, groups: Group[], iters = 8): Fit {
  const n = y.length;
  let sum = 0, cnt = 0;
  for (let i = 0; i < n; i++) if (mask[i]) { sum += y[i]; cnt++; }
  const mu = cnt ? sum / cnt : 0;
  const f = groups.map((g) => new Float32Array(g.size).fill(1));
  const pred = new Float64Array(n).fill(mu);
  for (let it = 0; it < iters; it++) {
    groups.forEach((g, gi) => {
      const A = new Float64Array(g.size), E = new Float64Array(g.size), N = new Float64Array(g.size);
      for (let i = 0; i < n; i++) if (mask[i]) { const k = g.idx[i]; A[k] += y[i]; E[k] += pred[i]; N[k]++; }
      const ratio = new Float64Array(g.size).fill(1);
      for (let k = 0; k < g.size; k++) if (E[k] > 0) ratio[k] = (N[k] * (A[k] / E[k]) + g.k) / (N[k] + g.k);
      for (let k = 0; k < g.size; k++) f[gi][k] *= ratio[k];
      for (let i = 0; i < n; i++) if (mask[i]) pred[i] *= ratio[g.idx[i]];
    });
  }
  return { mu, f };
}

/** Expected value for ball i, leaving out one group (the player's own skill). */
const expected = (m: Fit, groups: Group[], i: number, skip: number) => {
  let p = m.mu;
  for (let g = 0; g < groups.length; g++) if (g !== skip) p *= m.f[g][groups[g].idx[i]];
  return p;
};

interface Model {
  xBat: Float32Array; pOut: Float32Array;      // batter view of each faced ball
  xBowl: Float32Array; pWkt: Float32Array;     // bowler view of each ball
  cost: Float32Array;                          // wicket cost at this ball's state
  costTable: number[][];
  info: { balls: number; matches: number; seasons: [number, number]; meanBatRuns: number; wicketRate: number };
}

let cached: Model | null = null;

function denseIndex(src: ArrayLike<number>, n: number): { idx: Int32Array; size: number } {
  const map = new Map<number, number>(), idx = new Int32Array(n);
  for (let i = 0; i < n; i++) { const v = src[i]; let d = map.get(v); if (d === undefined) { d = map.size; map.set(v, d); } idx[i] = d; }
  return { idx, size: map.size };
}

/**
 * Runs still to come with u overs left and w wickets down, as a smooth Duckworth-Lewis-style curve
 *   R(u, w) = Z[w] · (1 − exp(−b·u / Z[w]))
 * fitted to our first-innings data (a chase ending early cannot bias it). Smooth and monotone, so a
 * wicket's cost never depends on a thinly-populated table cell.
 */
function fitRemaining(): { R: (u: number, w: number) => number; params: { b: number; z: number[] } } {
  const c = getBallColumns();
  const total = new Map<number, number>();
  for (let i = 0; i < c.n; i++) total.set(c.innings[i], c.runsBefore[i] + c.totalRuns[i]);
  const sum = Array.from({ length: 20 }, () => new Float64Array(10)), cnt = Array.from({ length: 20 }, () => new Float64Array(10));
  for (let i = 0; i < c.n; i++) {
    if (c.inningsNumber[i] !== 1 || c.over[i] > 19) continue;
    const o = c.over[i], w = Math.min(9, c.wicketsBefore[i]);
    sum[o][w] += total.get(c.innings[i])! - c.runsBefore[i]; cnt[o][w]++;
  }
  const cells: { u: number; w: number; r: number; n: number }[] = [];
  for (let o = 0; o < 20; o++) for (let w = 0; w < 10; w++) if (cnt[o][w] >= 20) cells.push({ u: 20 - o - 0.5, w, r: sum[o][w] / cnt[o][w], n: cnt[o][w] });
  const z = Array.from({ length: 10 }, (_, w) => 320 * Math.pow(0.8, w));
  let b = 13;
  const R = (u: number, w: number, zz = z, bb = b) => (w >= 10 ? 0 : zz[w] * (1 - Math.exp((-bb * u) / zz[w])));
  const sse = (zz: number[], bb: number) => { let e = 0; for (const x of cells) { const d = x.r - R(x.u, x.w, zz, bb); e += x.n * d * d; } return e; };
  let best = sse(z, b);
  for (let step = 0.2; step > 0.002; step *= 0.7) {
    for (let sweep = 0; sweep < 40; sweep++) {
      let moved = false;
      for (let p = 0; p <= 10; p++) for (const dir of [1 + step, 1 / (1 + step)]) {
        const zz = z.slice(); let bb = b;
        if (p < 10) { zz[p] *= dir; if (p > 0 && zz[p] > zz[p - 1] * 0.98) continue; if (p < 9 && zz[p] < zz[p + 1] * 1.02) continue; } else bb *= dir;
        const e = sse(zz, bb);
        if (e < best) { best = e; if (p < 10) z[p] = zz[p]; else b = bb; moved = true; }
      }
      if (!moved) break;
    }
  }
  return { R: (u, w) => R(u, w, z, b), params: { b, z } };
}

let remCache: ReturnType<typeof fitRemaining> | null = null;
const remaining = () => (remCache ??= fitRemaining());
/** Expected runs still to come with u overs left and w wickets down (the same curve behind wicket cost). */
export const runsToCome = (u: number, w: number): number => remaining().R(u, w);

export function getImpactModel(): Model {
  if (cached) return cached;
  const c = getBallColumns();
  const n = c.n;
  if (!n) throw new Error("ball store unavailable");

  let minSeason = Infinity, maxSeason = 0;
  for (let i = 0; i < n; i++) { const s = c.season[i]; if (s > 0 && s < minSeason) minSeason = s; if (s > maxSeason) maxSeason = s; }
  const cell = new Int32Array(n), inn = new Int32Array(n), season = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    cell[i] = Math.min(19, c.over[i]) * 10 + Math.min(9, c.wicketsBefore[i]);
    inn[i] = c.inningsNumber[i] === 2 ? 1 : 0;
    season[i] = Math.max(0, c.season[i] - minSeason);
  }
  const ven = denseIndex(c.venue, n), bat = denseIndex(c.batter, n), bowl = denseIndex(c.bowler, n);
  const groups: Group[] = [
    { idx: cell, size: 200, k: 30 },
    { idx: inn, size: 2, k: 50 },
    { idx: season, size: maxSeason - minSeason + 1, k: 500 },
    { idx: ven.idx, size: ven.size, k: 400 },
    { idx: bat.idx, size: bat.size, k: 250 },
    { idx: bowl.idx, size: bowl.size, k: 250 },
  ];
  const G_BAT = 4, G_BOWL = 5;

  const live = new Uint8Array(n), faced = new Uint8Array(n), legal = new Uint8Array(n);
  const yBat = new Float32Array(n), yConc = new Float32Array(n), yOut = new Float32Array(n), yWkt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (c.over[i] > 19) continue;
    live[i] = 1;
    const fl = c.flags[i];
    if (fl & F_FACED) { faced[i] = 1; yBat[i] = c.batterRuns[i]; yOut[i] = fl & F_STRIKER_OUT ? 1 : 0; }
    yConc[i] = c.conceded[i];
    if (fl & F_LEGAL) { legal[i] = 1; yWkt[i] = fl & F_BOWLER_WICKET ? 1 : 0; }
  }
  const maskOf = (m: Uint8Array) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = live[i] & m[i]; return o; };
  const mBat = fit(yBat, maskOf(faced), groups), mConc = fit(yConc, live, groups);
  const mOut = fit(yOut, maskOf(faced), groups.map((g) => ({ ...g, k: g.k * 2 }))), mWkt = fit(yWkt, maskOf(legal), groups.map((g) => ({ ...g, k: g.k * 2 })));

  const xBat = new Float32Array(n), xBowl = new Float32Array(n), pOut = new Float32Array(n), pWkt = new Float32Array(n), cost = new Float32Array(n);
  const rem = remaining();
  const costAt = (legalBefore: number, w: number) => { const u = Math.max(1, 120 - legalBefore) / 6; return rem.R(u, w) - rem.R(u, w + 1); };
  const costTable = Array.from({ length: 20 }, (_, o) => Array.from({ length: 10 }, (_, w) => costAt(o * 6 + 3, w)));
  for (let i = 0; i < n; i++) {
    if (!live[i]) continue;
    // Batter's own factor is skipped when scoring the batter; the bowler's factor stays (opposition quality) and vice versa.
    xBat[i] = expected(mBat, groups, i, G_BAT);
    pOut[i] = Math.min(0.9, expected(mOut, groups, i, G_BAT));
    xBowl[i] = expected(mConc, groups, i, G_BOWL);
    pWkt[i] = Math.min(0.9, expected(mWkt, groups, i, G_BOWL));
    cost[i] = costAt(c.legalBefore[i], Math.min(9, c.wicketsBefore[i]));
  }
  // Calibrate so league-wide expected equals league-wide actual in every season (scoring trends must not leak into players): the baseline is the ball-weighted average player,
  // not a "neutral" one (good players bat and bowl more, so leaving their own factor out would otherwise skew it).
  const calibrate = (arr: Float32Array, y: Float32Array, mask: Uint8Array) => {
    const a = new Float64Array(maxSeason + 1), e = new Float64Array(maxSeason + 1);
    for (let i = 0; i < n; i++) if (mask[i]) { a[c.season[i]] += y[i]; e[c.season[i]] += arr[i]; }
    for (let i = 0; i < n; i++) { const t = c.season[i]; if (e[t]) arr[i] *= a[t] / e[t]; }
  };
  calibrate(xBat, yBat, maskOf(faced)); calibrate(pOut, yOut, maskOf(faced));
  calibrate(xBowl, yConc, live); calibrate(pWkt, yWkt, maskOf(legal));
  let nb = 0, rs = 0, wk = 0;
  for (let i = 0; i < n; i++) if (faced[i] && live[i]) { nb++; rs += yBat[i]; wk += yOut[i]; }
  cached = { xBat, pOut, xBowl, pWkt, cost, costTable, info: { balls: n, matches: c.matches.length, seasons: [minSeason, maxSeason], meanBatRuns: r2(rs / nb), wicketRate: r2((wk / nb) * 100) } };
  return cached;
}

export interface ImpactRow {
  playerId: number; player: string; balls: number; matches: number;
  runs: number; xRuns: number; rae: number;
  outs: number; realDar: number; xDar: number;
  impact: number; per100: number;
}

interface Acc { balls: number; runs: number; x: number; outs: number; real: number; xd: number; matches: Set<number> }
const newAcc = (): Acc => ({ balls: 0, runs: 0, x: 0, outs: 0, real: 0, xd: 0, matches: new Set() });

/** One pass over the store: totals per player for one role, under the filters. */
function aggregate(role: "bat" | "bowl", f: ImpactFilter, keyOf?: (i: number) => string): { byPlayer: Map<number, Acc>; split: Map<string, Map<number, Acc>> } {
  const c = getBallColumns(), m = getImpactModel();
  const opp = f.opponent ? resolveFranchise(f.opponent) : undefined, oppIds = new Set(opp?.teamIds ?? []);
  const ven = f.venue ? resolveVenue(f.venue) : undefined, venIds = new Set(ven?.venueIds ?? []);
  const tm = f.team ? resolveFranchise(f.team) : undefined, tmIds = new Set(tm?.teamIds ?? []);
  const wantPhase = f.phase ? PHASE_KEY.indexOf(f.phase) : -1;
  const byPlayer = new Map<number, Acc>(), split = new Map<string, Map<number, Acc>>();
  for (let i = 0; i < c.n; i++) {
    const ov = c.over[i]; if (ov > 19) continue;
    if (f.from != null && c.season[i] < f.from) continue;
    if (f.to != null && c.season[i] > f.to) continue;
    if (f.innings && c.inningsNumber[i] !== f.innings) continue;
    if (ven && !venIds.has(c.venue[i])) continue;
    if (wantPhase >= 0 && phaseIdx(ov) !== wantPhase) continue;
    const fl = c.flags[i];
    let pid: number, runs: number, x: number, out: number, pOut: number;
    if (role === "bat") {
      if (!(fl & F_FACED)) continue;
      if (opp && !oppIds.has(c.bowlingTeam[i])) continue;
      if (tm && !tmIds.has(c.battingTeam[i])) continue;
      pid = c.batter[i]; runs = c.batterRuns[i]; x = m.xBat[i]; out = fl & F_STRIKER_OUT ? 1 : 0; pOut = m.pOut[i];
    } else {
      if (opp && !oppIds.has(c.battingTeam[i])) continue;
      if (tm && !tmIds.has(c.bowlingTeam[i])) continue;
      pid = c.bowler[i]; runs = c.conceded[i]; x = m.xBowl[i]; out = fl & F_BOWLER_WICKET ? 1 : 0; pOut = m.pWkt[i];
      if (!(fl & F_LEGAL)) { pOut = 0; out = 0; }
    }
    const add = (a: Acc) => {
      if (role === "bat" || fl & F_LEGAL) a.balls++;
      a.runs += runs; a.x += x; a.outs += out; a.real += out * m.cost[i]; a.xd += pOut * m.cost[i]; a.matches.add(c.match[i]);
    };
    add(byPlayer.get(pid) ?? byPlayer.set(pid, newAcc()).get(pid)!);
    if (keyOf) {
      const key = keyOf(i);
      const mp = split.get(key) ?? split.set(key, new Map()).get(key)!;
      add(mp.get(pid) ?? mp.set(pid, newAcc()).get(pid)!);
    }
  }
  return { byPlayer, split };
}

function toRow(role: "bat" | "bowl", pid: number, a: Acc): ImpactRow {
  const rae = a.runs - a.x;                                            // runs scored (bat) or conceded (bowl) minus expected
  const dar = a.real - a.xd;                                          // wicket cost paid (bat) or imposed (bowl) beyond expectation
  const impact = role === "bat" ? rae - dar : dar - rae;
  return {
    playerId: pid, player: playerName(pid), balls: a.balls, matches: a.matches.size,
    runs: a.runs, xRuns: r1(a.x), rae: r1(rae), outs: a.outs, realDar: r1(a.real), xDar: r1(a.xd),
    impact: r1(impact), per100: a.balls ? r2((impact / a.balls) * 100) : 0,
  };
}

const defaultMin = (role: "bat" | "bowl", f: ImpactFilter) => (f.opponent || f.venue || f.phase || f.innings ? 60 : role === "bat" ? 300 : 240);

/** Every qualifying player, best first. */
export function allImpactRows(role: "bat" | "bowl", f: ImpactFilter, minBalls?: number): ImpactRow[] {
  const min = minBalls ?? defaultMin(role, f);
  return [...aggregate(role, f).byPlayer].filter(([, a]) => a.balls >= min).map(([pid, a]) => toRow(role, pid, a)).sort((a, b) => b.impact - a.impact);
}

export function impactLeaderboard(role: "bat" | "bowl", f: ImpactFilter, minBalls?: number, limit = 25) {
  const min = minBalls ?? defaultMin(role, f);
  const rows = allImpactRows(role, f, min);
  return { role, filters: f, minBalls: min, qualified: rows.length, top: rows.slice(0, limit), bottom: rows.slice(-Math.min(limit, 10)).reverse(), model: getImpactModel().info };
}

export function playerImpact(player: string, f: ImpactFilter) {
  const pid = resolvePlayerId(player);
  if (pid == null) return null;
  const out: Record<string, unknown> = { playerId: pid, player: playerName(pid), filters: f, model: getImpactModel().info };
  const c = getBallColumns();
  for (const role of ["bat", "bowl"] as const) {
    const min = defaultMin(role, f);
    const seasonKey = (i: number) => String(c.season[i]), phaseKey = (i: number) => String(phaseIdx(c.over[i]));
    const season = aggregate(role, f, seasonKey), phase = aggregate(role, f, phaseKey);
    const me = season.byPlayer.get(pid);
    if (!me || !me.balls) { out[role] = null; continue; }
    const all = [...season.byPlayer].filter(([, a]) => a.balls >= min).map(([p, a]) => ({ p, impact: toRow(role, p, a).impact }));
    const better = all.filter((x) => x.impact > toRow(role, pid, me).impact).length;
    out[role] = {
      summary: toRow(role, pid, me),
      rank: me.balls >= min ? { place: better + 1, of: all.length, minBalls: min } : null,
      bySeason: [...season.split].map(([k, mp]) => ({ season: k, ...toRow(role, pid, mp.get(pid) ?? newAcc()) })).filter((x) => x.balls).sort((a, b) => Number(a.season) - Number(b.season)),
      byPhase: f.phase ? [] : [...phase.split].sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, mp]) => ({ phase: ["Powerplay", "Middle overs", "Death overs"][Number(k)], ...toRow(role, pid, mp.get(pid) ?? newAcc()) })).filter((x) => x.balls),
    };
  }
  return out;
}

/** Squad impact for one franchise: its batters while batting for it, its bowlers while bowling for it. */
export function teamImpact(team: string, f: Omit<ImpactFilter, "team">) {
  if (!resolveFranchise(team)) return null;
  const c = getBallColumns(), ff: ImpactFilter = { ...f, team };
  const out: Record<string, unknown> = { team, filters: f, model: getImpactModel().info };
  for (const role of ["bat", "bowl"] as const) {
    const season = aggregate(role, ff, (i) => String(c.season[i])), phase = aggregate(role, ff, (i) => String(phaseIdx(c.over[i])));
    const sum = (mp: Map<number, Acc>) => { const t = newAcc(); for (const a of mp.values()) { t.balls += a.balls; t.runs += a.runs; t.x += a.x; t.outs += a.outs; t.real += a.real; t.xd += a.xd; a.matches.forEach((m) => t.matches.add(m)); } return t; };
    const all = sum(season.byPlayer);
    if (!all.balls) { out[role] = null; continue; }
    const min = f.phase || f.innings || f.opponent || f.venue ? 30 : 120;
    const players = [...season.byPlayer].filter(([, a]) => a.balls >= min).map(([p, a]) => toRow(role, p, a)).sort((a, b) => b.impact - a.impact);
    out[role] = {
      summary: { ...toRow(role, 0, all), player: team },
      byPhase: f.phase ? [] : [...phase.split].sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, mp]) => ({ phase: ["Powerplay", "Middle overs", "Death overs"][Number(k)], ...toRow(role, 0, sum(mp)) })),
      bySeason: [...season.split].map(([k, mp]) => ({ season: k, ...toRow(role, 0, sum(mp)) })).sort((a, b) => Number(a.season) - Number(b.season)),
      top: players.slice(0, 6), bottom: players.length > 8 ? players.slice(-3).reverse() : [],
    };
  }
  return out;
}
