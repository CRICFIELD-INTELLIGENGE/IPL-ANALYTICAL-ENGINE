// Win Probability Added (WPA): how much each ball moved the batting side's chance of winning, credited to the
// batter and charged to the bowler.
//
//   Second innings : the calibrated chase model (match-model.ts), from balls left, runs needed and wickets lost.
//   First innings  : P(bat-first wins) = sum over final totals T of  P(T) x (1 - P(chase wins | target T + 1)),
//                    where the runs still to come are Normal(mu, sigma):
//                      mu    = expected runs to come (the wicket-cost curve) scaled to this ground's par that season
//                      sigma = s x sqrt(overs left), s fitted on our own first innings
//                    then recalibrated with a logistic (Platt) fit against who actually won.
//   WPA of a ball = win probability after - win probability before, for the batting side.
//
// Matches that are not 20 overs a side (rain-reduced) and matches without a result are left out. Super overs are not in the store.
// Method after Himanish Ganjoo, "T20 Metrics: A Primer"; our fit is IPL only and the numbers will differ from his.

import { F_BOWLER_WICKET, F_FACED, F_LEGAL, F_STRIKER_OUT, F_WICKET, getBallColumns, getInningsRanges } from "./ball-context";
import { runsToCome, type ImpactFilter } from "./ball-impact-model";
import { chaseWinProb } from "./match-model";
import { playerName } from "./innings-snapshot";
import { resolvePlayerId } from "./player-summary";
import { resolveFranchise, resolveVenue } from "./stats-engine";
import { venueSeasonPar } from "./venue-par";

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const phaseIdx = (ov: number) => (ov < 6 ? 0 : ov < 15 ? 1 : 2);
const PHASES = ["powerplay", "middle", "death"] as const;

interface Wpa {
  /** Batting side's win probability at the start of each ball (NaN where the match is not modelled). */
  before: Float32Array;
  /** Change in the batting side's win probability caused by the ball. */
  delta: Float32Array;
  info: { balls: number; matches: number; sigmaPerRootOver: number; platt1: { a: number; b: number }; calibration1: Bin[]; states1: number };
}
interface Bin { predicted: number; actual: number; n: number }

let cached: Wpa | null = null;

function build(): Wpa {
  const c = getBallColumns(), n = c.n;
  const ranges = getInningsRanges();

  // Which matches are modelled, and their two innings.
  const inn = new Map<number, { 1?: [number, number]; 2?: [number, number] }>();
  for (const [, r] of ranges) {
    const mi = c.match[r[0]], k = c.inningsNumber[r[0]] as 1 | 2;
    const e = inn.get(mi) ?? {}; e[k] = r; inn.set(mi, e);
  }
  const usable = (mi: number) => { const m = c.matches[mi], e = inn.get(mi); return !!(m?.target && m.target.balls === 120 && m.winner != null && e?.[1] && e?.[2]); };

  // P(chase wins) at the start of a chase, by season and first-innings total.
  const startCache = new Map<number, Float64Array>();
  const chaseStart = (season: number, total: number) => {
    let t = startCache.get(season);
    if (!t) { t = new Float64Array(400).fill(-1); startCache.set(season, t); }
    const k = Math.min(399, Math.max(0, total));
    if (t[k] < 0) t[k] = chaseWinProb(season, 120, k + 1, 0, 120);
    return t[k];
  };

  // Mean and spread of the runs still to come, first innings.
  const mu = new Float32Array(n), total1 = new Map<number, number>();
  const baseline = runsToCome(20, 0);
  inn.forEach((e, mi) => {
    if (!usable(mi)) return;
    const [s, en] = e[1]!, final = c.runsBefore[en - 1] + c.totalRuns[en - 1];
    total1.set(mi, final);
    for (let i = s; i < en; i++) {
      const u = (120 - c.legalBefore[i]) / 6, par = venueSeasonPar(c.venue[i], c.season[i]);
      const k = par ? par / baseline : 1;
      mu[i] = Math.max(0, runsToCome(Math.max(u, 0.17), Math.min(9, c.wicketsBefore[i])) * k);
    }
  });
  let rs = 0, rn = 0;
  inn.forEach((e, mi) => {
    if (!usable(mi)) return;
    const [s, en] = e[1]!, final = total1.get(mi)!;
    for (let i = s; i < en; i++) {
      if (c.legalBefore[i] % 6 !== 0 || c.over[i] > 18) continue;
      const u = (120 - c.legalBefore[i]) / 6, res = final - c.runsBefore[i] - mu[i];
      rs += (res * res) / u; rn++;
    }
  });
  const sPer = Math.sqrt(rs / Math.max(1, rn));

  const rawFirst = (i: number): number => {
    const u = Math.max((120 - c.legalBefore[i]) / 6, 0.17), m = mu[i], sd = Math.max(1.5, sPer * Math.sqrt(u)), season = c.season[i], runs = c.runsBefore[i];
    if (c.wicketsBefore[i] >= 10) return 1 - chaseStart(season, runs);
    const lo = Math.max(0, Math.floor(m - 4 * sd)), hi = Math.ceil(m + 4 * sd);
    let ws = 0, acc = 0;
    for (let t = lo; t <= hi; t += 2) { const w = Math.exp(-0.5 * ((t - m) / sd) ** 2); ws += w; acc += w * (1 - chaseStart(season, runs + t)); }
    return ws ? acc / ws : 1 - chaseStart(season, runs + Math.round(m));
  };

  // Platt calibration against the real result, at the start of every over of every first innings.
  const xs: number[] = [], ys: number[] = [];
  inn.forEach((e, mi) => {
    if (!usable(mi)) return;
    const [s, en] = e[1]!, won = c.matches[mi].winner === c.battingTeam[s] ? 1 : 0;
    for (let i = s; i < en; i++) {
      if (c.legalBefore[i] % 6 !== 0 || (i > s && c.legalBefore[i - 1] === c.legalBefore[i])) continue;
      const p = rawFirst(i);
      if (p <= 0.003 || p >= 0.997) continue;
      xs.push(logit(p)); ys.push(won);
    }
  });
  let a = 0, b = 1;
  for (let it = 0; it < 30; it++) {
    let ga = 0, gb = 0, haa = 0, hab = 0, hbb = 0;
    for (let i = 0; i < xs.length; i++) { const p = sigmoid(a + b * xs[i]), w = p * (1 - p); ga += ys[i] - p; gb += (ys[i] - p) * xs[i]; haa += w; hab += w * xs[i]; hbb += w * xs[i] * xs[i]; }
    const det = haa * hbb - hab * hab; if (Math.abs(det) < 1e-9) break;
    const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det; a += da; b += db;
    if (Math.abs(da) + Math.abs(db) < 1e-7) break;
  }
  const bins = Array.from({ length: 10 }, () => ({ p: 0, w: 0, n: 0 }));
  xs.forEach((x, i) => { const p = sigmoid(a + b * x), k = Math.min(9, Math.floor(p * 10)); bins[k].n++; bins[k].p += p; bins[k].w += ys[i]; });
  const calibration1 = bins.filter((q) => q.n).map((q) => ({ predicted: r1((q.p / q.n) * 100), actual: r1((q.w / q.n) * 100), n: q.n }));

  // Win probability at the start of every ball, then the change each ball causes.
  const before = new Float32Array(n).fill(NaN), delta = new Float32Array(n).fill(NaN);
  let modelled = 0;
  inn.forEach((e, mi) => {
    if (!usable(mi)) return;
    modelled++;
    const m = c.matches[mi], [s1, e1] = e[1]!, [s2, e2] = e[2]!;
    for (let i = s1; i < e1; i++) { const p = rawFirst(i); before[i] = p <= 0 || p >= 1 ? p : sigmoid(a + b * logit(Math.min(0.997, Math.max(0.003, p)))); }
    for (let i = s2; i < e2; i++) before[i] = chaseWinProb(c.season[i], c.ballsLeft[i], Math.max(0, c.runsNeeded[i]), c.wicketsBefore[i], m.target!.balls);
    const chasingWon = m.winner === c.battingTeam[s2];
    for (let i = s1; i < e1; i++) delta[i] = (i + 1 < e1 ? before[i + 1] : 1 - before[s2]) - before[i];
    for (let i = s2; i < e2; i++) delta[i] = (i + 1 < e2 ? before[i + 1] : chasingWon ? 1 : 0) - before[i];
  });
  return { before, delta, info: { balls: n, matches: modelled, sigmaPerRootOver: r2(sPer), platt1: { a: r3(a), b: r3(b) }, calibration1, states1: xs.length } };
}

export function getWpa(): Wpa { return (cached ??= build()); }

/* ─── Aggregation ───────────────────────────────────────────────────────── */

interface Acc { balls: number; wpa: number; matches: Set<number> }
const newAcc = (): Acc => ({ balls: 0, wpa: 0, matches: new Set() });
export interface WpaRow { playerId: number; player: string; balls: number; matches: number; wpa: number; per100: number }

/** A non-striker run-out, or a striker run-out for the bowler's side, cannot be split cleanly between the two players, so those balls are skipped. */
const batterSkips = (fl: number) => !!(fl & F_WICKET) && !(fl & F_STRIKER_OUT) && !(fl & F_BOWLER_WICKET);
const bowlerSkips = (fl: number) => !!(fl & F_WICKET) && !(fl & F_BOWLER_WICKET);

interface Pass { byPlayer: Map<number, Acc>; season: Map<number, Map<number, Acc>>; phase: Map<number, Map<number, Acc>> }

function pass(role: "bat" | "bowl", f: ImpactFilter): Pass {
  const c = getBallColumns(), w = getWpa();
  const opp = f.opponent ? resolveFranchise(f.opponent) : undefined, oppIds = new Set(opp?.teamIds ?? []);
  const ven = f.venue ? resolveVenue(f.venue) : undefined, venIds = new Set(ven?.venueIds ?? []);
  const tm = f.team ? resolveFranchise(f.team) : undefined, tmIds = new Set(tm?.teamIds ?? []);
  const wantPhase = f.phase ? PHASES.indexOf(f.phase) : -1;
  const out: Pass = { byPlayer: new Map(), season: new Map(), phase: new Map() };
  const bump = (m: Map<number, Map<number, Acc>>, key: number, pid: number, d: number, match: number, count: boolean) => {
    const inner = m.get(key) ?? m.set(key, new Map()).get(key)!, a = inner.get(pid) ?? inner.set(pid, newAcc()).get(pid)!;
    if (count) a.balls++; a.wpa += d; a.matches.add(match);
  };
  for (let i = 0; i < c.n; i++) {
    const d = w.delta[i]; if (Number.isNaN(d)) continue;
    const ov = c.over[i]; if (ov > 19) continue;
    if (f.from != null && c.season[i] < f.from) continue;
    if (f.to != null && c.season[i] > f.to) continue;
    if (f.innings && c.inningsNumber[i] !== f.innings) continue;
    if (ven && !venIds.has(c.venue[i])) continue;
    if (wantPhase >= 0 && phaseIdx(ov) !== wantPhase) continue;
    const fl = c.flags[i];
    let pid: number, val: number, counts: boolean;
    if (role === "bat") {
      if (!(fl & F_FACED) || batterSkips(fl)) continue;
      if (opp && !oppIds.has(c.bowlingTeam[i])) continue;
      if (tm && !tmIds.has(c.battingTeam[i])) continue;
      pid = c.batter[i]; val = d; counts = true;
    } else {
      if (bowlerSkips(fl)) continue;
      if (opp && !oppIds.has(c.battingTeam[i])) continue;
      if (tm && !tmIds.has(c.bowlingTeam[i])) continue;
      pid = c.bowler[i]; val = -d; counts = !!(fl & F_LEGAL);
    }
    const a = out.byPlayer.get(pid) ?? out.byPlayer.set(pid, newAcc()).get(pid)!;
    if (counts) a.balls++; a.wpa += val; a.matches.add(c.match[i]);
    bump(out.season, c.season[i], pid, val, c.match[i], counts);
    bump(out.phase, phaseIdx(ov), pid, val, c.match[i], counts);
  }
  return out;
}

const toRow = (pid: number, a: Acc): WpaRow => ({ playerId: pid, player: playerName(pid), balls: a.balls, matches: a.matches.size, wpa: r2(a.wpa), per100: a.balls ? r2((a.wpa / a.balls) * 100) : 0 });
const defaultMin = (role: "bat" | "bowl", f: ImpactFilter) => (f.opponent || f.venue || f.phase || f.innings ? 60 : role === "bat" ? 300 : 240);

/** WPA is in wins: the sum of every ball's change in win probability, so +2.0 means the player added about two wins over the balls counted. per100 is wins per 100 balls. */
export function wpaLeaderboard(role: "bat" | "bowl", f: ImpactFilter, minBalls?: number, limit = 25) {
  const min = minBalls ?? defaultMin(role, f);
  const all = [...pass(role, f).byPlayer];
  const rows = all.filter(([, a]) => a.balls >= min).map(([pid, a]) => toRow(pid, a)).sort((x, y) => y.wpa - x.wpa);
  const total = r2(all.reduce((t, [, a]) => t + a.wpa, 0)); // everyone, not just those above the ball minimum
  return { role, filters: f, minBalls: min, qualified: rows.length, total, top: rows.slice(0, limit), bottom: rows.slice(-Math.min(limit, 10)).reverse(), model: getWpa().info };
}

export function playerWpa(player: string, f: ImpactFilter) {
  const pid = resolvePlayerId(player);
  if (pid == null) return null;
  const part = (role: "bat" | "bowl") => {
    const p = pass(role, f), a = p.byPlayer.get(pid);
    if (!a) return null;
    const min = defaultMin(role, f), ranked = [...p.byPlayer].filter(([, x]) => x.balls >= min).sort((x, y) => y[1].wpa - x[1].wpa);
    const at = ranked.findIndex(([k]) => k === pid);
    const rank = at >= 0 ? { place: at + 1, of: ranked.length, minBalls: min } : null;
    const pick = (m: Map<number, Map<number, Acc>>) => [...m].map(([k, mp]) => ({ k, a: mp.get(pid) })).filter((x) => x.a).sort((x, y) => x.k - y.k);
    return {
      ...toRow(pid, a), rank,
      bySeason: pick(p.season).map((x) => ({ season: x.k, balls: x.a!.balls, wpa: r2(x.a!.wpa) })),
      byPhase: pick(p.phase).map((x) => ({ phase: PHASES[x.k], balls: x.a!.balls, wpa: r2(x.a!.wpa) })),
    };
  };
  const batting = part("bat"), bowling = part("bowl");
  return { playerId: pid, player: playerName(pid), filters: f, batting, bowling, total: r2((batting?.wpa ?? 0) + (bowling?.wpa ?? 0)), model: getWpa().info };
}
