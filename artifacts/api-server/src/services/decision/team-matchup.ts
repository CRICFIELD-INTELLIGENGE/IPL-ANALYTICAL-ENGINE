// Tactical Board — Team vs Team Matchup Centre.
//
// One franchise against another, from completed IPL balls only:
//   • head to head (window, all time, at the chosen venue, last meetings)
//   • Phase Battle Matrix: A's batting vs B's bowling per phase (and the reverse),
//     each side's record against all opponents, the projection when they meet, and
//     the balls they have actually played against each other
//   • player battles: real batter-vs-bowler head to head between the two squads, and,
//     where a pair has never met, the batter's record against that bowler's style
//   • pressure: each side's batting and bowling in pressure vs calm, chasing/defending/close games
//   • tactical vulnerabilities: only findings that clear a sample floor are returned
//
// Nothing here is simulated. Projections are a multiplicative blend of two indices
// against the league rate in the same window, and are labelled as such.

import { F_BOWLER_WICKET, F_FACED, F_LEGAL, F_WICKET, getBallColumns } from "./ball-context";
import { likelyAttack, likelyBattingOrder, teamSeasonSquad } from "./match-model";
import { playerName } from "./innings-snapshot";
import { bowlingSubtype, getPlayerMeta } from "./player-profiles";
import { resolveFranchise, resolveVenue, venueOf, type FranchiseRef } from "./stats-engine";
import { buildOfficialRoom, officialRelease } from "../retention/official";
import { readLedger } from "../retention/ledger";
import { getSnapshotPlayer } from "../intelligence/service";
import { TEAMS, type Team } from "../intelligence/schema";

export type MatchupWindow = 1 | 3 | 5 | "all";
export type SquadLens = "season" | "2027";
export interface MatchupRequest { team: string; opponent: string; venue?: string; window?: MatchupWindow; lens?: SquadLens }

const PHASES = [
  { key: "powerplay", label: "Powerplay", overs: "1–6" },
  { key: "middle", label: "Middle overs", overs: "7–15" },
  { key: "death", label: "Death overs", overs: "16–20" },
] as const;
const phaseOf = (over: number) => (over < 6 ? 0 : over < 15 ? 1 : 2);
const TYPES = ["all", "pace", "spin"] as const;
type BowlType = (typeof TYPES)[number];

/** Team-level line: legal balls, all runs (incl. extras), wickets, dots, boundaries. */
interface Acc { balls: number; runs: number; wkts: number; dots: number; bnd: number }
const acc = (): Acc => ({ balls: 0, runs: 0, wkts: 0, dots: 0, bnd: 0 });
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

export interface LineOut { balls: number; runRate: number | null; ballsPerWicket: number | null; dotPct: number | null; boundaryPct: number | null }
const line = (a: Acc): LineOut => ({
  balls: a.balls,
  runRate: a.balls ? r2((a.runs / a.balls) * 6) : null,
  ballsPerWicket: a.wkts ? r1(a.balls / a.wkts) : null,
  dotPct: a.balls ? r1((a.dots / a.balls) * 100) : null,
  boundaryPct: a.balls ? r1((a.bnd / a.balls) * 100) : null,
});

/** [phase][type] grid of accumulators. */
type Grid = Acc[][];
const grid = (): Grid => PHASES.map(() => TYPES.map(acc));

// Pressure membership, same rules as the Pressure Genome (pressure-genome.ts contextMask),
// rebuilt on columns: batting = death | close finish | steep chase | collapse rescue;
// bowling = death | close finish | defending a chase on track.
function pressureFlags(c: ReturnType<typeof getBallColumns>, i: number) {
  const over = c.over[i], need = c.runsNeeded[i], left = c.ballsLeft[i], w = c.wicketsBefore[i];
  const chase = c.inningsNumber[i] === 2 && need > 0 && left > 0;
  const rrr = chase ? (need / left) * 6 : 0;
  const death = over >= 15;
  const close = chase && left <= 30 && rrr >= 6 && rrr <= 14 && w <= 8;
  const steep = chase && rrr > 12;
  const defending = chase && over >= 10 && rrr <= 8.5 && w <= 6;
  const rescue = w >= 4 && over < 12;
  return { bat: death || close || steep || rescue, bowl: death || close || defending };
}

interface SideStats { bat: Grid; bowl: Grid; batP: Acc; batC: Acc; bowlP: Acc; bowlC: Acc }
const side = (): SideStats => ({ bat: grid(), bowl: grid(), batP: acc(), batC: acc(), bowlP: acc(), bowlC: acc() });

function addBall(a: Acc, runs: number, wkt: boolean, bnd: boolean) {
  a.balls++; a.runs += runs; if (wkt) a.wkts++; if (runs === 0) a.dots++; if (bnd) a.bnd++;
}

export function buildTeamMatchup(req: MatchupRequest) {
  const A = resolveFranchise(req.team), B = resolveFranchise(req.opponent);
  if (!A || !B) throw new Error("unknown_team");
  if (A.name === B.name) throw new Error("same_team");
  const c = getBallColumns();
  const meta = getPlayerMeta();
  let to = 0;
  for (let i = 0; i < c.n; i++) if (c.season[i] > to) to = c.season[i];
  const window = req.window ?? 3;
  const from = window === "all" ? 2008 : to - window + 1;
  const venueRef = req.venue ? resolveVenue(req.venue) : undefined;
  const aIds = new Set(A.teamIds), bIds = new Set(B.teamIds);

  const league = side(), sa = side(), sb = side();
  const meetAB = grid(), meetBA = grid(); // [A bats vs B bowls], [B bats vs A bowls]
  for (let i = 0; i < c.n; i++) {
    const s = c.season[i];
    if (s < from || s > to || !(c.flags[i] & F_LEGAL)) continue;
    const p = phaseOf(c.over[i]);
    const t = meta.get(c.bowler[i])?.bowlingType;
    const ti = t === "pace" ? 1 : t === "spin" ? 2 : -1;
    const runs = c.totalRuns[i], wkt = (c.flags[i] & F_WICKET) !== 0, bnd = c.batterRuns[i] === 4 || c.batterRuns[i] === 6;
    const pf = pressureFlags(c, i);
    const put = (g: Grid) => { addBall(g[p][0], runs, wkt, bnd); if (ti > 0) addBall(g[p][ti], runs, wkt, bnd); };
    put(league.bat);
    addBall(pf.bat ? league.batP : league.batC, runs, wkt, bnd);
    addBall(pf.bowl ? league.bowlP : league.bowlC, runs, wkt, bnd);
    const bt = c.battingTeam[i], ft = c.bowlingTeam[i];
    if (aIds.has(bt)) { put(sa.bat); addBall(pf.bat ? sa.batP : sa.batC, runs, wkt, bnd); }
    if (bIds.has(bt)) { put(sb.bat); addBall(pf.bat ? sb.batP : sb.batC, runs, wkt, bnd); }
    if (aIds.has(ft)) { put(sa.bowl); addBall(pf.bowl ? sa.bowlP : sa.bowlC, runs, wkt, bnd); }
    if (bIds.has(ft)) { put(sb.bowl); addBall(pf.bowl ? sb.bowlP : sb.bowlC, runs, wkt, bnd); }
    if (aIds.has(bt) && bIds.has(ft)) put(meetAB);
    if (bIds.has(bt) && aIds.has(ft)) put(meetBA);
  }
  league.bowl = league.bat; // every league ball is both batted and bowled

  const results = matchResults(A, B, from, to, venueRef?.venueIds);
  const battles = { ab: phaseBattle(A, B, sa.bat, sb.bowl, meetAB, league.bat), ba: phaseBattle(B, A, sb.bat, sa.bowl, meetBA, league.bat) };
  const squads = squadsFor(A, B, to, req.lens ?? "season");
  const players = { ab: playerBattles(squads.a.batters, squads.b.bowlers), ba: playerBattles(squads.b.batters, squads.a.bowlers) };
  const pressure = { team: pressureCard(sa, league, results.a), opponent: pressureCard(sb, league, results.b) };
  const vulnerabilities = [
    ...findVulnerabilities(A, sa, sb, B, league, results.a, from),
    ...findVulnerabilities(B, sb, sa, A, league, results.b, from),
  ].sort((x, y) => y.score - x.score).slice(0, 10);

  return {
    team: { short: A.short, name: A.name },
    opponent: { short: B.short, name: B.name },
    window: { from, to, label: window === "all" ? "All IPL seasons" : window === 1 ? `${to} season` : `${from}–${to}` },
    venue: venueRef ? { key: venueRef.key, name: venueRef.name } : null,
    headToHead: results.h2h,
    phaseBattles: battles,
    playerBattles: { lens: squads.lens, note: squads.note, ...players },
    pressure,
    vulnerabilities,
    method: {
      projection: "Projected rate = league rate × (batting side's rate ÷ league) × (bowling side's rate ÷ league), each side against all opponents in the window. A statistical blend, not a simulation.",
      edge: "An edge needs the projection to move at least 0.35 runs per over, or a wicket every 15% fewer/more balls, from the league rate.",
      pressure: "Pressure balls use the Pressure Genome rules: batting = death overs, close finishes, steep chases, collapse rescues; bowling = death overs, close finishes, defending a chase on track.",
      battles: "Batter-vs-bowler records are IPL career head to head (minimum 10 balls). Style projections use the batter's IPL record against that bowling style (minimum 30 balls) and are not head-to-head evidence.",
      vulnerabilities: "Shown only when the cell has at least 120 balls (pressure: 240) in the window and differs clearly from the league.",
    },
  };
}

/* ─── Head to head and results ───────────────────────────────────────────── */

function matchResults(A: FranchiseRef, B: FranchiseRef, from: number, to: number, venueIds?: number[]) {
  const c = getBallColumns();
  const aIds = new Set(A.teamIds), bIds = new Set(B.teamIds), vIds = new Set(venueIds ?? []);
  // Who batted first in each match.
  const firstBat = new Map<number, number>();
  // The warehouse's margin columns are empty, so margins come from the innings themselves.
  const tot = new Map<number, [number, number, number]>(); // first runs, second runs, second wickets
  for (let i = 0; i < c.n; i++) {
    const mi = c.match[i], inn = c.inningsNumber[i];
    if (inn === 1 && !firstBat.has(mi)) firstBat.set(mi, c.battingTeam[i]);
    if (inn !== 1 && inn !== 2) continue;
    const t = tot.get(mi) ?? [0, 0, 0];
    if (inn === 1) t[0] += c.totalRuns[i]; else { t[1] += c.totalRuns[i]; if (c.flags[i] & F_WICKET) t[2]++; }
    tot.set(mi, t);
  }
  const marginOf = (mi: number, winner: number | null): { runs: number } | { wickets: number } | null => {
    const t = tot.get(mi), bat1 = firstBat.get(mi);
    if (winner === null || !t || bat1 === undefined || t[0] === t[1]) return null; // ties / super overs
    return winner === bat1 ? (t[0] > t[1] ? { runs: t[0] - t[1] } : null) : t[1] > t[0] ? { wickets: 10 - t[2] } : null;
  };
  const blank = () => ({ played: 0, won: 0, lost: 0, noResult: 0 });
  const h2hAll = blank(), h2hWin = blank(), atVenue = blank(), batFirst = blank(), chasing = blank();
  const bySeason = new Map<number, { won: number; lost: number; noResult: number }>();
  const recent: { date: string; season: number; venue: string | null; winner: string | null; margin: string | null; battedFirst: string | null }[] = [];
  const team = () => ({ chasing: blank(), defending: blank(), close: blank() });
  const res = { a: team(), b: team() };
  const tally = (t: ReturnType<typeof blank>, won: boolean | null) => { t.played++; if (won === null) t.noResult++; else if (won) t.won++; else t.lost++; };
  c.matches.forEach((m, mi) => {
    const s = Number(m.season);
    const inWin = s >= from && s <= to;
    const bat1 = firstBat.get(mi);
    const mg = marginOf(mi, m.winner);
    const close = mg !== null && ("runs" in mg ? mg.runs <= 10 : mg.wickets <= 3);
    for (const [key, ids] of [["a", aIds], ["b", bIds]] as const) {
      if (!inWin || !(ids.has(m.team1) || ids.has(m.team2)) || bat1 === undefined) continue;
      const won = m.winner === null ? null : ids.has(m.winner);
      tally(ids.has(bat1) ? res[key].defending : res[key].chasing, won);
      if (close) tally(res[key].close, won);
    }
    const meet = (aIds.has(m.team1) && bIds.has(m.team2)) || (aIds.has(m.team2) && bIds.has(m.team1));
    if (!meet) return;
    const won = m.winner === null ? null : aIds.has(m.winner);
    tally(h2hAll, won);
    if (vIds.size && vIds.has(m.venue)) tally(atVenue, won);
    if (inWin) {
      tally(h2hWin, won);
      const e = bySeason.get(s) ?? { won: 0, lost: 0, noResult: 0 };
      if (won === null) e.noResult++; else if (won) e.won++; else e.lost++;
      bySeason.set(s, e);
      if (bat1 !== undefined) tally(aIds.has(bat1) ? batFirst : chasing, won);
    }
    recent.push({
      date: m.date, season: s, venue: venueOf(m.venue)?.name ?? null,
      winner: m.winner === null ? null : aIds.has(m.winner) ? A.short : B.short,
      margin: mg === null ? null : "runs" in mg ? `${mg.runs} run${mg.runs === 1 ? "" : "s"}` : `${mg.wickets} wicket${mg.wickets === 1 ? "" : "s"}`,
      battedFirst: bat1 === undefined ? null : aIds.has(bat1) ? A.short : B.short,
    });
  });
  recent.sort((x, y) => y.date.localeCompare(x.date));
  return {
    h2h: {
      allTime: h2hAll, window: h2hWin, atVenue: vIds.size ? atVenue : null,
      teamBattingFirst: batFirst, teamChasing: chasing,
      bySeason: [...bySeason.entries()].sort((x, y) => x[0] - y[0]).map(([season, v]) => ({ season, ...v })),
      lastMeetings: recent.slice(0, 6),
    },
    a: res.a, b: res.b,
  };
}

/* ─── Phase Battle Matrix ────────────────────────────────────────────────── */

const RR_EDGE = 0.35, BPW_EDGE = 0.15;

function phaseBattle(bat: FranchiseRef, bowl: FranchiseRef, batG: Grid, bowlG: Grid, meet: Grid, lg: Grid) {
  const phases = PHASES.map((ph, p) => {
    const L = lg[p][0], Bt = batG[p][0], Bw = bowlG[p][0];
    const lRR = L.runs / Math.max(1, L.balls), lWR = L.wkts / Math.max(1, L.balls);
    const ok = Bt.balls >= 60 && Bw.balls >= 60;
    const projRR = ok ? lRR * (Bt.runs / Bt.balls / lRR) * (Bw.runs / Bw.balls / lRR) * 6 : null;
    const projWR = ok && Bt.wkts && Bw.wkts ? lWR * (Bt.wkts / Bt.balls / lWR) * (Bw.wkts / Bw.balls / lWR) : null;
    const leagueRR = lRR * 6, leagueBPW = lWR ? 1 / lWR : null;
    const projBPW = projWR ? 1 / projWR : null;
    const runEdge = projRR === null ? 0 : projRR - leagueRR;
    const wktEdge = projBPW && leagueBPW ? projBPW / leagueBPW - 1 : 0; // + = wickets fall slower (batting edge)
    const batPts = (runEdge >= RR_EDGE ? 1 : runEdge <= -RR_EDGE ? -1 : 0) + (wktEdge >= BPW_EDGE ? 1 : wktEdge <= -BPW_EDGE ? -1 : 0);
    const edge = projRR === null ? "insufficient" : batPts > 0 ? "batting" : batPts < 0 ? "bowling" : "even";
    const spinShare = Bw.balls ? r1((bowlG[p][2].balls / Bw.balls) * 100) : null;
    const typeRows = (["pace", "spin"] as const).map((t, k) => ({ type: t, bat: line(batG[p][k + 1]), bowl: line(bowlG[p][k + 1]), league: line(lg[p][k + 1]) }));
    const note = edge === "insufficient" ? `Not enough balls in this window for ${bat.short} batting or ${bowl.short} bowling in the ${ph.label.toLowerCase()}.`
      : edge === "even" ? `Projected ${projRR!.toFixed(1)} an over against a league ${leagueRR.toFixed(1)}: no clear edge.`
      : edge === "batting" ? `${bat.short} batting edge: projected ${projRR!.toFixed(1)} an over${projBPW ? `, a wicket every ${projBPW.toFixed(0)} balls` : ""} (league ${leagueRR.toFixed(1)}${leagueBPW ? `, ${leagueBPW.toFixed(0)}` : ""}).`
      : `${bowl.short} bowling edge: projected ${projRR!.toFixed(1)} an over${projBPW ? `, a wicket every ${projBPW.toFixed(0)} balls` : ""} (league ${leagueRR.toFixed(1)}${leagueBPW ? `, ${leagueBPW.toFixed(0)}` : ""}).`;
    return {
      key: ph.key, label: ph.label, overs: ph.overs,
      batting: line(Bt), bowling: line(Bw), league: line(L), meetings: line(meet[p][0]),
      projected: { runRate: projRR === null ? null : r2(projRR), ballsPerWicket: projBPW === null ? null : r1(projBPW) },
      edge, edgeRuns: projRR === null ? null : r2(runEdge), spinSharePct: spinShare, byType: typeRows, note,
    };
  });
  return { batting: bat.short, bowling: bowl.short, phases };
}

/* ─── Squads and player battles ──────────────────────────────────────────── */

function retained2027(short: string): number[] {
  if (!TEAMS.includes(short as Team)) return [];
  const room = buildOfficialRoom(short as Team, officialRelease, readLedger().entries, null);
  return room.players
    .filter((p) => p.decision === "retained" || p.decision === "traded_in")
    .map((p) => (p.canonicalId ? getSnapshotPlayer(p.canonicalId)?.warehouseId ?? null : null))
    .filter((x): x is number => x !== null);
}

function squadsFor(A: FranchiseRef, B: FranchiseRef, season: number, lens: SquadLens) {
  if (lens === "2027") {
    const { bowled } = careerLines();
    // Only regular bowlers (120+ IPL balls) count as bowlers, so part-timers don't fill the battles.
    const mk = (f: FranchiseRef) => { const ids = retained2027(f.short); return { batters: ids, bowlers: ids.filter((id) => (bowled.get(id) ?? 0) >= 120) }; };
    return { lens, note: "Players retained or traded in for IPL 2027 who have IPL records. Auction buys are not known yet.", a: mk(A), b: mk(B) };
  }
  const mk = (f: FranchiseRef) => { const sq = teamSeasonSquad(f.teamIds, season); return { batters: likelyBattingOrder(sq, 8), bowlers: likelyAttack(sq, 7) }; };
  return { lens, note: `Most-used batting order and attack in ${season}.`, a: mk(A), b: mk(B) };
}

interface PairAcc { balls: number; runs: number; outs: number; dots: number }
let careerCache: { bat: Map<number, PairAcc>; vsSub: Map<string, PairAcc>; pairs: Map<string, PairAcc>; bowled: Map<number, number> } | null = null;

/** IPL career: each batter's overall line, line vs each bowling subtype, and every batter–bowler pair. */
function careerLines() {
  if (careerCache) return careerCache;
  const c = getBallColumns(), meta = getPlayerMeta();
  const bat = new Map<number, PairAcc>(), vsSub = new Map<string, PairAcc>(), pairs = new Map<string, PairAcc>();
  const bowled = new Map<number, number>();
  const subs = new Map<number, string | null>();
  const sub = (b: number) => { if (!subs.has(b)) { const m = meta.get(b); subs.set(b, m ? bowlingSubtype(m) : null); } return subs.get(b)!; };
  const add = (m: Map<string | number, PairAcc>, k: string | number, r: number, o: boolean) => {
    const a = m.get(k) ?? { balls: 0, runs: 0, outs: 0, dots: 0 };
    a.balls++; a.runs += r; if (o) a.outs++; if (r === 0) a.dots++; m.set(k, a);
  };
  for (let i = 0; i < c.n; i++) {
    if (c.flags[i] & F_LEGAL) bowled.set(c.bowler[i], (bowled.get(c.bowler[i]) ?? 0) + 1);
    if (!(c.flags[i] & F_FACED)) continue;
    const b = c.batter[i], w = c.bowler[i], r = c.batterRuns[i];
    const out = c.outPlayer[i] === b && (c.flags[i] & F_BOWLER_WICKET) !== 0;
    add(bat as Map<string | number, PairAcc>, b, r, out);
    add(pairs as Map<string | number, PairAcc>, `${b}:${w}`, r, out);
    const s = sub(w);
    if (s) add(vsSub as Map<string | number, PairAcc>, `${b}:${s}`, r, out);
  }
  careerCache = { bat, vsSub, pairs, bowled };
  return careerCache;
}

const WICKET_RUNS = 20; // runs-equivalent of a dismissal when ranking battles

function playerBattles(batters: number[], bowlers: number[]) {
  const { bat, vsSub, pairs } = careerLines();
  const meta = getPlayerMeta();
  const h2h: { batter: string; bowler: string; bowlerStyle: string | null; balls: number; runs: number; outs: number; dotPct: number; strikeRate: number; batterCareerSR: number; edgePer100: number; winner: "batter" | "bowler" | "even"; confidence: "High" | "Medium" | "Low" }[] = [];
  const style: { batter: string; bowler: string; style: string; balls: number; strikeRate: number; ballsPerOut: number | null; batterCareerSR: number; diffSR: number }[] = [];
  for (const b of batters) {
    const car = bat.get(b);
    if (!car || car.balls < 60) continue;
    const rpb = car.runs / car.balls, opb = car.outs / car.balls;
    for (const w of bowlers) {
      if (w === b) continue;
      const pr = pairs.get(`${b}:${w}`);
      const s = meta.get(w) ? bowlingSubtype(meta.get(w)!) : null;
      if (pr && pr.balls >= 10) {
        const value = (pr.runs - pr.balls * rpb) - WICKET_RUNS * (pr.outs - pr.balls * opb);
        const shrunk = (value / pr.balls) * 100 * (pr.balls / (pr.balls + 30));
        h2h.push({
          batter: playerName(b), bowler: playerName(w), bowlerStyle: s, balls: pr.balls, runs: pr.runs, outs: pr.outs,
          dotPct: r1((pr.dots / pr.balls) * 100), strikeRate: r1((pr.runs / pr.balls) * 100), batterCareerSR: r1(rpb * 100),
          edgePer100: r1(shrunk), winner: shrunk >= 8 ? "batter" : shrunk <= -8 ? "bowler" : "even",
          confidence: pr.balls >= 36 ? "High" : pr.balls >= 18 ? "Medium" : "Low",
        });
      } else if (s && !/unknown/.test(s)) {
        const v = vsSub.get(`${b}:${s}`);
        if (v && v.balls >= 30) style.push({
          batter: playerName(b), bowler: playerName(w), style: s, balls: v.balls, strikeRate: r1((v.runs / v.balls) * 100),
          ballsPerOut: v.outs ? r1(v.balls / v.outs) : null, batterCareerSR: r1(rpb * 100), diffSR: r1((v.runs / v.balls - rpb) * 100),
        });
      }
    }
  }
  const batterWins = h2h.filter((x) => x.winner === "batter").sort((x, y) => y.edgePer100 - x.edgePer100).slice(0, 5);
  const bowlerWins = h2h.filter((x) => x.winner === "bowler").sort((x, y) => x.edgePer100 - y.edgePer100).slice(0, 5);
  // One style projection per batter: their biggest gap against a bowler they have not faced enough.
  const seen = new Set<string>();
  const projections = style.sort((x, y) => Math.abs(y.diffSR) - Math.abs(x.diffSR)).filter((x) => Math.abs(x.diffSR) >= 15 && !seen.has(x.batter) && seen.add(x.batter)).slice(0, 4);
  return { batterWins, bowlerWins, projections, pairsWithHistory: h2h.length };
}

/* ─── Pressure ───────────────────────────────────────────────────────────── */

type Results = ReturnType<typeof matchResults>["a"];

function pressureCard(s: SideStats, lg: SideStats, res: Results) {
  const ratio = (p: Acc, c: Acc) => (p.balls && c.balls ? r2((p.runs / p.balls) / (c.runs / c.balls)) : null);
  return {
    batting: { pressure: line(s.batP), calm: line(s.batC), ratio: ratio(s.batP, s.batC), leagueRatio: ratio(lg.batP, lg.batC) },
    bowling: { pressure: line(s.bowlP), calm: line(s.bowlC), ratio: ratio(s.bowlP, s.bowlC), leagueRatio: ratio(lg.bowlP, lg.bowlC) },
    results: res,
  };
}

/* ─── Tactical vulnerabilities ───────────────────────────────────────────── */

export interface Vulnerability { team: string; side: "batting" | "bowling" | "results"; title: string; evidence: string; exploit: string | null; severity: "High" | "Medium"; balls: number; score: number }

function findVulnerabilities(T: FranchiseRef, s: SideStats, opp: SideStats, O: FranchiseRef, lg: SideStats, res: Results, from: number): Vulnerability[] {
  const out: Vulnerability[] = [];
  const typeName = { pace: "pace", spin: "spin" } as const;
  for (let p = 0; p < 3; p++) for (const k of [1, 2] as const) {
    const t = TYPES[k] as Exclude<BowlType, "all">, L = lg.bat[p][k], ph = PHASES[p].label.toLowerCase();
    if (L.balls < 500) continue;
    const lRR = L.runs / L.balls, lBPW = L.wkts ? L.balls / L.wkts : Infinity;
    // Batting against this type in this phase.
    const c = s.bat[p][k];
    if (c.balls >= 120) {
      const rrI = c.runs / c.balls / lRR, bpw = c.wkts ? c.balls / c.wkts : Infinity, bpwI = bpw / lBPW;
      if (rrI <= 0.9 || bpwI <= 0.75) {
        const o = opp.bowl[p][k], oAll = opp.bowl[p][0];
        const share = oAll.balls ? Math.round((o.balls / oAll.balls) * 100) : 0;
        const oEco = o.balls >= 60 ? ((o.runs / o.balls) * 6).toFixed(1) : null;
        out.push({
          team: T.short, side: "batting",
          title: `${T.short} batting vs ${typeName[t]} in the ${ph}`,
          evidence: `${((c.runs / c.balls) * 6).toFixed(1)} an over, a wicket every ${Number.isFinite(bpw) ? bpw.toFixed(0) : "—"} balls (league ${(lRR * 6).toFixed(1)}, ${Number.isFinite(lBPW) ? lBPW.toFixed(0) : "—"}) · ${c.balls} balls since ${from}`,
          exploit: o.balls >= 60 ? `${O.short} bowl ${share}% ${typeName[t]} in the ${ph}${oEco ? ` at ${oEco} an over` : ""}.` : null,
          severity: rrI <= 0.85 || bpwI <= 0.65 ? "High" : "Medium", balls: c.balls,
          score: (1 - Math.min(rrI, 1)) * 100 + (1 - Math.min(bpwI, 1)) * 50 + Math.min(20, c.balls / 30),
        });
      }
    }
    // Bowling of this type in this phase.
    const b = s.bowl[p][k];
    if (b.balls >= 120) {
      const ecoI = b.runs / b.balls / lRR, bpw = b.wkts ? b.balls / b.wkts : Infinity, bpwI = bpw / lBPW;
      if (ecoI >= 1.1 || bpwI >= 1.4) {
        const o = opp.bat[p][k];
        const oRR = o.balls >= 60 ? ((o.runs / o.balls) * 6).toFixed(1) : null;
        out.push({
          team: T.short, side: "bowling",
          title: `${T.short} ${typeName[t]} bowling in the ${ph}`,
          evidence: `${((b.runs / b.balls) * 6).toFixed(1)} an over, a wicket every ${Number.isFinite(bpw) ? bpw.toFixed(0) : "—"} balls (league ${(lRR * 6).toFixed(1)}, ${Number.isFinite(lBPW) ? lBPW.toFixed(0) : "—"}) · ${b.balls} balls since ${from}`,
          exploit: oRR ? `${O.short} score ${oRR} an over against ${typeName[t]} in the ${ph}.` : null,
          severity: ecoI >= 1.15 || bpwI >= 1.6 ? "High" : "Medium", balls: b.balls,
          score: (Math.min(ecoI, 2) - 1) * 100 + Math.min(1, Math.max(0, bpwI - 1)) * 50 + Math.min(20, b.balls / 30),
        });
      }
    }
  }
  // Pressure batting: fades more than the league does.
  const tr = s.batP.balls >= 240 && s.batC.balls ? (s.batP.runs / s.batP.balls) / (s.batC.runs / s.batC.balls) : null;
  const lr = (lg.batP.runs / Math.max(1, lg.batP.balls)) / (lg.batC.runs / Math.max(1, lg.batC.balls));
  const tw = s.batP.wkts / Math.max(1, s.batP.balls), lw = lg.batP.wkts / Math.max(1, lg.batP.balls);
  if (tr !== null && (tr <= lr - 0.08 || tw >= lw * 1.25)) out.push({
    team: T.short, side: "batting", title: `${T.short} batting under pressure`,
    evidence: `Scoring rate under pressure is ${Math.round(tr * 100)}% of their calm rate (league ${Math.round(lr * 100)}%), a wicket every ${(1 / Math.max(tw, 1e-9)).toFixed(0)} pressure balls (league ${(1 / lw).toFixed(0)}) · ${s.batP.balls} pressure balls since ${from}`,
    exploit: null, severity: tr <= lr - 0.15 ? "High" : "Medium", balls: s.batP.balls, score: (lr - tr) * 150 + 10,
  });
  // Bowling under pressure leaks more than the league does.
  const br = s.bowlP.balls >= 240 && s.bowlC.balls ? (s.bowlP.runs / s.bowlP.balls) / (s.bowlC.runs / s.bowlC.balls) : null;
  const lbr = (lg.bowlP.runs / Math.max(1, lg.bowlP.balls)) / (lg.bowlC.runs / Math.max(1, lg.bowlC.balls));
  if (br !== null && br >= lbr + 0.08) out.push({
    team: T.short, side: "bowling", title: `${T.short} bowling under pressure`,
    evidence: `Concede ${Math.round(br * 100)}% of their calm-ball rate under pressure (league ${Math.round(lbr * 100)}%) · ${s.bowlP.balls} pressure balls since ${from}`,
    exploit: null, severity: br >= lbr + 0.15 ? "High" : "Medium", balls: s.bowlP.balls, score: (br - lbr) * 150 + 10,
  });
  // Chasing / defending records.
  for (const [k, label] of [["chasing", "chasing"], ["defending", "defending a total"]] as const) {
    const r = res[k], dec = r.won + r.lost;
    if (dec >= 8 && r.won / dec <= 0.35) out.push({
      team: T.short, side: "results", title: `${T.short} ${label}`,
      evidence: `Won ${r.won} of ${dec} decided matches ${label === "chasing" ? "batting second" : "batting first"} since ${from}`,
      exploit: k === "chasing" ? `Bat first against ${T.short} if conditions allow.` : `Put ${T.short} in if conditions allow.`,
      severity: r.won / dec <= 0.25 ? "High" : "Medium", balls: 0, score: (0.5 - r.won / dec) * 100,
    });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, 6);
}
