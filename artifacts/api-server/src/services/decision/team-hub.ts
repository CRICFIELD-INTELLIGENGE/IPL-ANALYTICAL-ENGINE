// Team Intelligence Hub — one franchise, every question, one filter bar.
//
// Everything here comes from the same completed-ball store the rest of the decision layer uses
// (getBallColumns). Filters (season range, opposition, ground, innings) apply to every number, and
// "league" is every other franchise's matches under the same season / ground / innings filters,
// with this franchise's own matches left out. Nothing is simulated.

import { F_BOWLER_WICKET, F_FACED, F_LEGAL, F_STRIKER_OUT, F_WICKET, getBallColumns } from "./ball-context";
import { playerName } from "./innings-snapshot";
import { getFranchiseRefs, resolveFranchise, resolveVenue, venueOf } from "./stats-engine";
import { venuePar } from "./venue-par";

export interface TeamHubQuery { team: string; from?: number; to?: number; opponent?: string; venue?: string; innings?: 1 | 2 }

interface OverAcc { runs: number; balls: number; wkts: number; faced: number; bnd: number; dots: number }
const newOvers = (): OverAcc[] => Array.from({ length: 20 }, () => ({ runs: 0, balls: 0, wkts: 0, faced: 0, bnd: 0, dots: 0 }));
const rate = (a: OverAcc) => (a.balls ? (a.runs / a.balls) * 6 : null);
const r2 = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);

const BUCKETS: [string, number, number][] = [["Under 140", 0, 139], ["140–159", 140, 159], ["160–179", 160, 179], ["180–199", 180, 199], ["200–219", 200, 219], ["220+", 220, 999]];
const bucketOf = (runs: number) => BUCKETS.findIndex(([, lo, hi]) => runs >= lo && runs <= hi);

export function buildTeamHub(q: TeamHubQuery) {
  const F = resolveFranchise(q.team);
  if (!F) return null;
  const c = getBallColumns();
  if (!c.n) throw new Error("ball store unavailable");
  const mine = new Set(F.teamIds);
  const opp = q.opponent ? resolveFranchise(q.opponent) : undefined;
  const ven = q.venue ? resolveVenue(q.venue) : undefined;
  const M = c.matches.length;

  // Per-match innings totals, from balls.
  const bt = [new Int16Array(M).fill(-1), new Int16Array(M).fill(-1)];
  const runs = [new Int16Array(M), new Int16Array(M)];
  const wk = [new Int8Array(M), new Int8Array(M)];
  const lb = [new Int16Array(M), new Int16Array(M)];
  for (let i = 0; i < c.n; i++) {
    const n = c.inningsNumber[i] - 1;
    if (n < 0 || n > 1) continue;
    const mi = c.match[i];
    bt[n][mi] = c.battingTeam[i];
    runs[n][mi] += c.totalRuns[i];
    if (c.flags[i] & F_WICKET) wk[n][mi]++;
    if (c.flags[i] & F_LEGAL) lb[n][mi]++;
  }

  const inSeasons = (mi: number) => {
    const y = Number(c.matches[mi].season);
    return (q.from == null || y >= q.from) && (q.to == null || y <= q.to);
  };
  const involves = (mi: number) => mine.has(c.matches[mi].team1) || mine.has(c.matches[mi].team2);
  const otherTeam = (mi: number) => (mine.has(c.matches[mi].team1) ? c.matches[mi].team2 : c.matches[mi].team1);

  // Option lists use every match of the franchise, whatever the filters.
  const seasons = new Set<number>(); const oppMap = new Map<string, string>(); const venMap = new Map<string, string>();
  const inc = new Uint8Array(M); const league = new Uint8Array(M);
  for (let mi = 0; mi < M; mi++) {
    const m = c.matches[mi];
    if (bt[0][mi] < 0) continue;
    if (involves(mi)) {
      seasons.add(Number(m.season));
      const of = c.matches[mi] && getFranchiseRefs().find((f) => f.teamIds.includes(otherTeam(mi)));
      if (of) oppMap.set(of.short, of.name);
      const v = venueOf(m.venue); if (v) venMap.set(v.key, v.name);
      if (!inSeasons(mi)) continue;
      if (opp && !opp.teamIds.includes(otherTeam(mi))) continue;
      if (ven && venueOf(m.venue)?.key !== ven.key) continue;
      if (q.innings && !mine.has(bt[q.innings - 1][mi])) continue;
      inc[mi] = 1;
    } else if (inSeasons(mi) && (!ven || venueOf(m.venue)?.key === ven.key)) league[mi] = 1;
  }

  // Ball pass: over-by-over, players, league baselines.
  const bat = newOvers(), bowl = newOvers(), lgBat = newOvers(), lgBowl = newOvers();
  const batters = new Map<number, { runs: number; balls: number; outs: number; ms: Set<number> }>();
  const bowlers = new Map<number, { balls: number; runs: number; wkts: number; ms: Set<number> }>();
  const overBat = new Map<string, { balls: number; runs: number }>();
  const overBowl = new Map<string, { balls: number; runs: number; wkts: number }>();
  const add = (a: OverAcc, i: number, faced: boolean) => {
    const f = c.flags[i];
    a.runs += c.totalRuns[i];
    if (f & F_LEGAL) a.balls++;
    if (f & F_WICKET) a.wkts++;
    if (faced && (f & F_FACED)) { a.faced++; if (c.batterRuns[i] >= 4) a.bnd++; }
    if ((f & F_LEGAL) && c.totalRuns[i] === 0) a.dots++;
  };
  for (let i = 0; i < c.n; i++) {
    const mi = c.match[i]; const ov = c.over[i];
    if (ov > 19) continue;
    const inn = c.inningsNumber[i];
    if (inc[mi]) {
      if (mine.has(c.battingTeam[i])) {
        add(bat[ov], i, true);
        const b = batters.get(c.batter[i]) ?? { runs: 0, balls: 0, outs: 0, ms: new Set<number>() };
        if (c.flags[i] & F_FACED) b.balls++;
        b.runs += c.batterRuns[i];
        if (c.flags[i] & F_STRIKER_OUT) b.outs++;
        b.ms.add(mi); batters.set(c.batter[i], b);
        const k = `${ov}|${c.batter[i]}`; const o = overBat.get(k) ?? { balls: 0, runs: 0 };
        if (c.flags[i] & F_FACED) o.balls++; o.runs += c.batterRuns[i]; overBat.set(k, o);
      } else if (mine.has(c.bowlingTeam[i])) {
        add(bowl[ov], i, true);
        const b = bowlers.get(c.bowler[i]) ?? { balls: 0, runs: 0, wkts: 0, ms: new Set<number>() };
        if (c.flags[i] & F_LEGAL) b.balls++;
        b.runs += c.conceded[i];
        if (c.flags[i] & F_BOWLER_WICKET) b.wkts++;
        b.ms.add(mi); bowlers.set(c.bowler[i], b);
        const k = `${ov}|${c.bowler[i]}`; const o = overBowl.get(k) ?? { balls: 0, runs: 0, wkts: 0 };
        if (c.flags[i] & F_LEGAL) o.balls++; o.runs += c.conceded[i]; if (c.flags[i] & F_BOWLER_WICKET) o.wkts++; overBowl.set(k, o);
      }
    } else if (league[mi]) {
      if (!q.innings || inn === q.innings) add(lgBat[ov], i, true);
      if (!q.innings || inn === 3 - q.innings) add(lgBowl[ov], i, true);
    }
  }

  const overRows = (a: OverAcc[], lg: OverAcc[], per: Map<string, { balls: number; runs: number; wkts?: number }>, side: "bat" | "bowl") =>
    a.map((x, ov) => {
      const l = lg[ov];
      const top = [...per.entries()].filter(([k]) => Number(k.split("|")[0]) === ov).sort((p, q2) => q2[1].balls - p[1].balls).slice(0, 3)
        .map(([k, v]) => ({ player: playerName(Number(k.split("|")[1])), balls: v.balls, rate: side === "bat" ? r2(v.balls ? (v.runs / v.balls) * 100 : null) : r2(v.balls ? (v.runs / v.balls) * 6 : null), wkts: v.wkts ?? 0 }));
      return {
        over: ov + 1, balls: x.balls, runsPerOver: r2(rate(x)), leagueRunsPerOver: r2(rate(l)),
        diff: rate(x) != null && rate(l) != null ? r2(rate(x)! - rate(l)!) : null,
        ballsPerWicket: x.wkts ? Math.round(x.balls / x.wkts) : null, leagueBallsPerWicket: l.wkts ? Math.round(l.balls / l.wkts) : null,
        boundaryPct: pct(x.bnd, x.faced), leagueBoundaryPct: pct(l.bnd, l.faced), dotPct: pct(x.dots, x.balls), leagueDotPct: pct(l.dots, l.balls), top,
      };
    });
  const phase = (a: OverAcc[], lo: number, hi: number) => a.slice(lo, hi).reduce((s, x) => ({ runs: s.runs + x.runs, balls: s.balls + x.balls, wkts: s.wkts + x.wkts }), { runs: 0, balls: 0, wkts: 0 });
  const phases = (a: OverAcc[], lg: OverAcc[]) => ([["Powerplay", 0, 6], ["Middle overs", 6, 15], ["Death overs", 15, 20]] as const).map(([label, lo, hi]) => {
    const x = phase(a, lo, hi), l = phase(lg, lo, hi);
    return { label, overs: `${lo + 1}–${hi}`, runsPerOver: r2(x.balls ? (x.runs / x.balls) * 6 : null), leagueRunsPerOver: r2(l.balls ? (l.runs / l.balls) * 6 : null), ballsPerWicket: x.wkts ? r2(x.balls / x.wkts) : null, leagueBallsPerWicket: l.wkts ? r2(l.balls / l.wkts) : null };
  });

  // Match-level results.
  interface Res { mi: number; id: string; date: string; season: string; res: "W" | "L" | "N"; opp: string; venue: string; own: string; theirs: string; margin: string | null; marginType: string | null; marginValue: number | null; batFirst: boolean; stage: string | null }
  const list: Res[] = [];
  const score = (n: number, mi: number) => `${runs[n][mi]}/${wk[n][mi]}`;
  for (let mi = 0; mi < M; mi++) {
    if (!inc[mi]) continue;
    const m = c.matches[mi];
    const batFirst = mine.has(bt[0][mi]);
    const of = getFranchiseRefs().find((f) => f.teamIds.includes(otherTeam(mi)));
    list.push({
      mi, id: m.matchId, date: m.date, season: m.season,
      res: m.winner == null ? "N" : mine.has(m.winner) ? "W" : "L",
      opp: of?.short ?? "?", venue: venueOf(m.venue)?.name ?? "", own: batFirst ? score(0, mi) : score(1, mi), theirs: batFirst ? score(1, mi) : score(0, mi),
      margin: m.marginType && m.marginValue != null ? `${m.marginValue} ${m.marginType === "wickets" ? "wkts" : "runs"}` : null,
      marginType: m.marginType, marginValue: m.marginValue, batFirst, stage: m.stage,
    });
  }
  list.sort((a, b) => a.date.replace(/\//g, "-").localeCompare(b.date.replace(/\//g, "-")));
  const decided = list.filter((r) => r.res !== "N");
  const won = decided.filter((r) => r.res === "W").length;
  const rec = (rows: Res[]) => ({ played: rows.length, won: rows.filter((r) => r.res === "W").length, lost: rows.filter((r) => r.res === "L").length });
  const isClose = (r: Res) => r.marginType != null && r.marginValue != null && (r.marginType === "runs" ? r.marginValue <= 10 : r.marginValue <= 2);
  const isBig = (r: Res) => r.marginType != null && r.marginValue != null && (r.marginType === "runs" ? r.marginValue >= 40 : r.marginValue >= 8);
  const teamTotals = list.map((r) => (r.batFirst ? runs[0][r.mi] : runs[1][r.mi]));
  const firstInn = list.filter((r) => r.batFirst).map((r) => runs[0][r.mi]);

  const streak = (kind: "W" | "L") => {
    let best = { len: 0, from: "", to: "" }, cur = 0, start = "";
    for (const r of decided) {
      if (r.res === kind) { if (!cur) start = r.date; cur++; if (cur > best.len) best = { len: cur, from: start, to: r.date }; } else cur = 0;
    }
    return best;
  };
  let run = { kind: "", len: 0 };
  for (const r of [...decided].reverse()) { if (!run.kind) run = { kind: r.res, len: 1 }; else if (r.res === run.kind) run.len++; else break; }

  const bySeason = new Map<string, Res[]>(); const byOpp = new Map<string, Res[]>(); const byVen = new Map<string, Res[]>();
  for (const r of list) {
    (bySeason.get(r.season) ?? bySeason.set(r.season, []).get(r.season)!).push(r);
    (byOpp.get(r.opp) ?? byOpp.set(r.opp, []).get(r.opp)!).push(r);
    const vk = venueOf(c.matches[r.mi].venue)?.key ?? r.venue;
    (byVen.get(vk) ?? byVen.set(vk, []).get(vk)!).push(r);
  }
  const winPct = (rows: Res[]) => { const d = rows.filter((r) => r.res !== "N"); return pct(d.filter((r) => r.res === "W").length, d.length); };

  // Ground baselines (all franchises, same season range): how often does chasing win there?
  const base = new Map<string, { dec: number; chase: number }>();
  for (let mi = 0; mi < M; mi++) {
    const m = c.matches[mi]; if (bt[0][mi] < 0 || m.winner == null || !inSeasons(mi)) continue;
    const k = venueOf(m.venue)?.key; if (!k) continue;
    const b = base.get(k) ?? { dec: 0, chase: 0 }; b.dec++; if (m.winner === bt[1][mi]) b.chase++; base.set(k, b);
  }

  // Chasing by target / defending by total, against the league.
  const chaseT = BUCKETS.map(() => ({ p: 0, w: 0, lp: 0, lw: 0 })), defT = BUCKETS.map(() => ({ p: 0, w: 0, lp: 0, lw: 0 }));
  for (let mi = 0; mi < M; mi++) {
    const m = c.matches[mi]; if (bt[0][mi] < 0 || m.winner == null) continue;
    if (inc[mi]) {
      if (mine.has(bt[1][mi]) && m.target) { const b = bucketOf(m.target.runs); if (b >= 0) { chaseT[b].p++; if (mine.has(m.winner)) chaseT[b].w++; } }
      if (mine.has(bt[0][mi])) { const b = bucketOf(runs[0][mi]); if (b >= 0) { defT[b].p++; if (mine.has(m.winner)) defT[b].w++; } }
    } else if (league[mi]) {
      if (m.target) { const b = bucketOf(m.target.runs); if (b >= 0) { chaseT[b].lp++; if (m.winner === bt[1][mi]) chaseT[b].lw++; } }
      const b = bucketOf(runs[0][mi]); if (b >= 0) { defT[b].lp++; if (m.winner === bt[0][mi]) defT[b].lw++; }
    }
  }
  const bucketRows = (t: typeof chaseT) => t.map((x, i) => ({ label: BUCKETS[i][0], played: x.p, won: x.w, winPct: pct(x.w, x.p), leagueWinPct: pct(x.lw, x.lp) }));

  const tossWon = list.filter((r) => c.matches[r.mi].tossWinner != null && mine.has(c.matches[r.mi].tossWinner!));
  const tossRow = (label: string, rows: Res[]) => ({ label, ...rec(rows), winPct: winPct(rows) });

  const players = (kind: "bat" | "bowl") => kind === "bat"
    ? [...batters.entries()].map(([id, b]) => ({ id, player: playerName(id), matches: b.ms.size, runs: b.runs, balls: b.balls, avg: b.outs ? r2(b.runs / b.outs) : null, strikeRate: r2(b.balls ? (b.runs / b.balls) * 100 : null) })).sort((a, b) => b.runs - a.runs).slice(0, 15)
    : [...bowlers.entries()].map(([id, b]) => ({ id, player: playerName(id), matches: b.ms.size, wickets: b.wkts, overs: Math.floor(b.balls / 6) + (b.balls % 6) / 10, economy: r2(b.balls ? (b.runs / b.balls) * 6 : null), average: b.wkts ? r2(b.runs / b.wkts) : null })).sort((a, b) => b.wickets - a.wickets).slice(0, 15);
  const used = new Map<number, number>();
  for (const [id, b] of batters) used.set(id, b.ms.size);
  for (const [id, b] of bowlers) { const s = new Set([...(batters.get(id)?.ms ?? []), ...b.ms]); used.set(id, s.size); }
  const mostUsed = [...used.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, n]) => ({ id, player: playerName(id), matches: n, runs: batters.get(id)?.runs ?? 0, wickets: bowlers.get(id)?.wkts ?? 0 }));

  const finalsRow = (r: Res) => ({ id: r.id, date: r.date, season: r.season, stage: r.stage!, opp: r.opp, res: r.res });

  return {
    team: { short: F.short, name: F.name },
    filters: { from: q.from ?? null, to: q.to ?? null, opponent: opp?.short ?? null, venue: ven?.name ?? null, innings: q.innings ?? null },
    options: {
      seasons: [...seasons].sort((a, b) => b - a),
      opponents: [...oppMap].map(([short, name]) => ({ short, name })).sort((a, b) => a.name.localeCompare(b.name)),
      venues: [...venMap].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name)),
    },
    sample: list.length,
    overview: {
      played: list.length, won, lost: decided.length - won, noResult: list.length - decided.length, winPct: pct(won, decided.length),
      chasing: rec(decided.filter((r) => !r.batFirst)), battingFirst: rec(decided.filter((r) => r.batFirst)),
      avgFirstInnings: firstInn.length ? Math.round(firstInn.reduce((a, b) => a + b, 0) / firstInn.length) : null,
      highestTotal: teamTotals.length ? Math.max(...teamTotals) : null,
      // a winning chase stops early, so it is not a real 'low': count only innings that ran their course (batted first, or lost)
      lowestTotal: (() => { const t = list.filter((r) => r.batFirst || r.res === "L").map((r) => (r.batFirst ? runs[0][r.mi] : runs[1][r.mi])); return t.length ? Math.min(...t) : null; })(),
      runsScored: teamTotals.reduce((x, y) => x + y, 0),
      // Team rates over the same filtered matches as everything else here: runs per 100 legal balls, runs per over.
      battingSr: (() => { const r = bat.reduce((s, x) => s + x.runs, 0), b = bat.reduce((s, x) => s + x.balls, 0); return r2(b ? (r / b) * 100 : null); })(),
      bowlingEcon: (() => { const r = bowl.reduce((s, x) => s + x.runs, 0), b = bowl.reduce((s, x) => s + x.balls, 0); return r2(b ? (r / b) * 6 : null); })(),
      runsConceded: list.reduce((x, r) => x + (r.batFirst ? runs[1][r.mi] : runs[0][r.mi]), 0),
      tossWonPct: pct(tossWon.length, list.length),
      bySeason: [...bySeason].sort((a, b) => Number(b[0]) - Number(a[0])).map(([season, rows]) => ({ season, ...rec(rows), noResult: rows.filter((r) => r.res === "N").length, winPct: winPct(rows) })),
    },
    players: { batters: players("bat"), bowlers: players("bowl"), mostUsed },
    analysis: {
      battingPhases: phases(bat, lgBat), bowlingPhases: phases(bowl, lgBowl),
      chasingByTarget: bucketRows(chaseT), defendingByTotal: bucketRows(defT),
      toss: [tossRow("Lost toss", list.filter((r) => !tossWon.includes(r))), tossRow("Won toss, chose to field", tossWon.filter((r) => c.matches[r.mi].tossDecision === "field")), tossRow("Won toss, chose to bat", tossWon.filter((r) => c.matches[r.mi].tossDecision === "bat"))],
    },
    overByOver: { batting: overRows(bat, lgBat, overBat, "bat"), bowling: overRows(bowl, lgBowl, overBowl, "bowl") },
    results: {
      closeGames: { ...rec(list.filter(isClose)), rows: list.filter(isClose).slice(-12).reverse().map((r) => ({ id: r.id, date: r.date, opp: r.opp, res: r.res, margin: r.margin })) },
      bigWins: list.filter((r) => r.res === "W" && isBig(r)).length, heavyDefeats: list.filter((r) => r.res === "L" && isBig(r)).length,
      bestWinningRun: streak("W"), longestLosingRun: streak("L"), currentRun: run,
      form: decided.slice(-10).map((r) => r.res),
      knockouts: list.filter((r) => r.stage).reverse().map(finalsRow),
      headToHead: [...byOpp].map(([opp2, rows]) => ({ opp: opp2, ...rec(rows), noResult: rows.filter((r) => r.res === "N").length })).sort((a, b) => b.played - a.played),
      grounds: [...byVen].map(([key, rows]) => {
        const bf = rows.filter((r) => r.batFirst && r.res !== "N"), ch = rows.filter((r) => !r.batFirst && r.res !== "N"), b = base.get(key);
        return { name: venueOf(c.matches[rows[0].mi].venue)?.name ?? rows[0].venue, ...rec(rows), winPct: winPct(rows), battingFirstWinPct: winPct(bf), chasingWinPct: winPct(ch), groundChasingWinPct: b ? pct(b.chase, b.dec) : null, groundMatches: b?.dec ?? null, batFirstInnings: rows.filter((r) => r.batFirst).length, par: venuePar(key)?.latest?.par ?? null, parSeason: venuePar(key)?.latest?.season ?? null, avgFirstInnings: rows.filter((r) => r.batFirst).length ? Math.round(rows.filter((r) => r.batFirst).reduce((s, r) => s + runs[0][r.mi], 0) / rows.filter((r) => r.batFirst).length) : null };
      }).sort((a, b) => b.played - a.played),
      recent: list.slice(-15).reverse().map((r) => ({ id: r.id, date: r.date, season: r.season, opp: r.opp, venue: r.venue, own: r.own, theirs: r.theirs, res: r.res, margin: r.margin })),
    },
    notes: ["League = every other franchise's matches under the same season, ground and innings filters; this franchise's own matches are left out.", "Innings filter keeps matches where this team batted in that innings (1 = batted first, 2 = chased)."],
  };
}
