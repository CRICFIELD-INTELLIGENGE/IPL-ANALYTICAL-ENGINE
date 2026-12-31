// Player Intelligence Hub — one player, every question, one filter bar.
//
// Same completed-ball store as the team hub. Filters (season range, phase, innings, opposition,
// ground) apply to every number. "The match" = the other players in the same matches; "everyone" =
// every other player in the same seasons (and innings filter). Nothing is simulated.

import { F_BOWLER_WICKET, F_FACED, F_LEGAL, getBallColumns, getInningsRanges } from "./ball-context";
import { playerName } from "./innings-snapshot";
import { bowlingSubtype, getPlayerMeta } from "./player-profiles";
import { franchiseOf, resolveFranchise, resolveVenue, venueOf } from "./stats-engine";
import { resolvePlayerId } from "./player-summary";

export type HubPhase = "powerplay" | "middle" | "death";
export interface PlayerHubQuery { player: string; from?: number; to?: number; opponent?: string; venue?: string; innings?: 1 | 2; phase?: HubPhase }

const r1 = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);
const r2 = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);
const div = (a: number, b: number) => (b ? a / b : null);
const phaseIdx = (ov: number) => (ov < 6 ? 0 : ov < 15 ? 1 : 2);
const PHASES = ["Powerplay", "Middle overs", "Death overs"] as const;
const PHASE_KEY: HubPhase[] = ["powerplay", "middle", "death"];

interface BatInn { id: number; mi: number; season: string; opp: string; runs: number; balls: number; out: boolean; first: number; fours: number; sixes: number; dots: number; ph: { r: number; b: number; o: number; d: number }[] }
interface BowlInn { id: number; mi: number; season: string; opp: string; balls: number; runs: number; wkts: number; fours: number; sixes: number; dots: number; ph: { b: number; r: number; w: number }[] }
const newPh = () => [0, 1, 2].map(() => ({ r: 0, b: 0, o: 0, d: 0 }));
const newBPh = () => [0, 1, 2].map(() => ({ b: 0, r: 0, w: 0 }));

export function buildPlayerHub(q: PlayerHubQuery) {
  const pid = resolvePlayerId(q.player);
  if (pid == null) return null;
  const meta = getPlayerMeta();
  const me = meta.get(pid)!;
  const c = getBallColumns();
  if (!c.n) throw new Error("ball store unavailable");
  const opp = q.opponent ? resolveFranchise(q.opponent) : undefined;
  const ven = q.venue ? resolveVenue(q.venue) : undefined;
  const venIds = new Set(ven?.venueIds ?? []);
  const oppIds = new Set(opp?.teamIds ?? []);
  const wantPhase = q.phase ? PHASE_KEY.indexOf(q.phase) : -1;
  const typeOf = (id: number) => { const m = meta.get(id); return (m && bowlingSubtype(m)) ?? "Style not confirmed"; };

  // Options (unfiltered) and team history.
  const seasons = new Set<number>(), oppSet = new Map<string, string>(), venSet = new Map<string, string>();
  const teamMatches = new Map<string, Set<number>>();
  const allMatches = new Set<number>();

  const innB = new Map<number, BatInn>(), innW = new Map<number, BowlInn>();
  const vsType = new Map<string, { b: number; r: number; o: number; d: number; bnd: number }>();
  const outType = new Map<string, number>();
  const vsBowler = new Map<number, { b: number; r: number; o: number; d: number }>();
  const vsBatter = new Map<number, { b: number; r: number; w: number; d: number }>();
  const hand = new Map<string, { b: number; r: number; w: number; d: number }>();
  const batOv = Array.from({ length: 20 }, () => ({ r: 0, b: 0, o: 0 })), bowlOv = Array.from({ length: 20 }, () => ({ r: 0, b: 0, w: 0 }));
  const lgBat = Array.from({ length: 20 }, () => ({ r: 0, b: 0, o: 0 })), lgBowl = Array.from({ length: 20 }, () => ({ r: 0, b: 0, w: 0 }));
  const batMatches = new Set<number>(), bowlMatches = new Set<number>();

  const yearOk = (i: number) => (q.from == null || c.season[i] >= q.from) && (q.to == null || c.season[i] <= q.to);
  const inOk = (i: number) => !q.innings || c.inningsNumber[i] === q.innings;
  const venOk = (i: number) => !ven || venIds.has(c.venue[i]);

  // Pass 1: this player's balls.
  for (let i = 0; i < c.n; i++) {
    const isBat = c.batter[i] === pid, isOut = c.outPlayer[i] === pid, isBowl = c.bowler[i] === pid;
    if (!isBat && !isOut && !isBowl) continue;
    const mi = c.match[i];
    allMatches.add(mi);
    seasons.add(c.season[i]);
    const batting = isBat || isOut;
    const otherTeam = batting ? c.bowlingTeam[i] : c.battingTeam[i];
    const ownTeam = batting ? c.battingTeam[i] : c.bowlingTeam[i];
    const of = franchiseOf(otherTeam); if (of) oppSet.set(of.short, of.name);
    const own = franchiseOf(ownTeam); if (own) (teamMatches.get(own.short) ?? teamMatches.set(own.short, new Set()).get(own.short)!).add(mi);
    const vr = venueOf(c.venue[i]); if (vr) venSet.set(vr.key, vr.name);

    if (!yearOk(i) || !inOk(i) || !venOk(i)) continue;
    if (opp && !oppIds.has(otherTeam)) continue;
    const ov = c.over[i]; if (ov > 19) continue;
    const ph = phaseIdx(ov);
    if (wantPhase >= 0 && ph !== wantPhase) continue;
    const f = c.flags[i];
    const oppShort = of?.short ?? "?";

    if (batting) {
      batMatches.add(mi);
      const e = innB.get(c.innings[i]) ?? { id: c.innings[i], mi, season: String(c.season[i]), opp: oppShort, runs: 0, balls: 0, out: false, first: ov, fours: 0, sixes: 0, dots: 0, ph: newPh() };
      innB.set(c.innings[i], e);
      if (isBat) {
        const br = c.batterRuns[i];
        e.runs += br; e.ph[ph].r += br;
        if (f & F_FACED) {
          e.balls++; e.ph[ph].b++; batOv[ov].r += br; batOv[ov].b++;
          if (br === 4) e.fours++; if (br === 6) e.sixes++;
          if (c.totalRuns[i] === 0) { e.dots++; e.ph[ph].d++; }
          const t = typeOf(c.bowler[i]); const x = vsType.get(t) ?? { b: 0, r: 0, o: 0, d: 0, bnd: 0 };
          x.b++; x.r += br; if (c.totalRuns[i] === 0) x.d++; if (br >= 4) x.bnd++; vsType.set(t, x);
          const bw = vsBowler.get(c.bowler[i]) ?? { b: 0, r: 0, o: 0, d: 0 }; bw.b++; bw.r += br; if (c.totalRuns[i] === 0) bw.d++; vsBowler.set(c.bowler[i], bw);
        }
      }
      if (isOut) {
        e.out = true; e.ph[ph].o++; batOv[ov].o++;
        const t = f & F_BOWLER_WICKET ? typeOf(c.bowler[i]) : "Run out / other";
        outType.set(t, (outType.get(t) ?? 0) + 1);
        const x = vsType.get(typeOf(c.bowler[i])); if (x && isBat && (f & F_BOWLER_WICKET)) x.o++;
        const bw = vsBowler.get(c.bowler[i]); if (bw) bw.o++;
      }
    } else if (isBowl) {
      bowlMatches.add(mi);
      const e = innW.get(c.innings[i]) ?? { id: c.innings[i], mi, season: String(c.season[i]), opp: oppShort, balls: 0, runs: 0, wkts: 0, fours: 0, sixes: 0, dots: 0, ph: newBPh() };
      innW.set(c.innings[i], e);
      const cr = c.conceded[i];
      e.runs += cr; e.ph[ph].r += cr; bowlOv[ov].r += cr;
      if (f & F_LEGAL) { e.balls++; e.ph[ph].b++; bowlOv[ov].b++; if (c.totalRuns[i] === 0) e.dots++; }
      if (c.batterRuns[i] === 4) e.fours++; if (c.batterRuns[i] === 6) e.sixes++;
      const hb = meta.get(c.batter[i])?.battingHand ?? "?"; const hk = hb === "L" ? "Left-handers" : hb === "R" ? "Right-handers" : "Hand not confirmed";
      const h = hand.get(hk) ?? { b: 0, r: 0, w: 0, d: 0 }; h.r += cr; if (f & F_LEGAL) { h.b++; if (c.totalRuns[i] === 0) h.d++; } hand.set(hk, h);
      const vb = vsBatter.get(c.batter[i]) ?? { b: 0, r: 0, w: 0, d: 0 }; if (f & F_FACED) { vb.b++; vb.r += c.batterRuns[i]; if (c.totalRuns[i] === 0) vb.d++; } vsBatter.set(c.batter[i], vb);
      if (f & F_BOWLER_WICKET) { e.wkts++; e.ph[ph].w++; bowlOv[ov].w++; h.w++; vb.w++; }
    }
  }

  // Pass 2: "the match" and "everyone".
  const others = { bat: { r: 0, b: 0, o: 0, ph: [0, 1, 2].map(() => ({ r: 0, b: 0, o: 0 })) }, bowl: { r: 0, b: 0, w: 0, ph: [0, 1, 2].map(() => ({ r: 0, b: 0, w: 0 })) } };
  for (let i = 0; i < c.n; i++) {
    const ov = c.over[i]; if (ov > 19) continue;
    const mi = c.match[i], f = c.flags[i];
    const isPlayerBall = c.batter[i] === pid || c.outPlayer[i] === pid || c.bowler[i] === pid;
    if (isPlayerBall) continue;
    const ph = phaseIdx(ov);
    const passPhase = wantPhase < 0 || ph === wantPhase;
    if (yearOk(i) && inOk(i)) {
      if (f & F_FACED) { lgBat[ov].r += c.batterRuns[i]; lgBat[ov].b++; }
      if (c.outPlayer[i] >= 0 && (f & F_FACED || true)) lgBat[ov].o++;
      lgBowl[ov].r += c.conceded[i]; if (f & F_LEGAL) lgBowl[ov].b++; if (f & F_BOWLER_WICKET) lgBowl[ov].w++;
    }
    if (!passPhase || !inOk(i)) continue;
    if (batMatches.has(mi)) {
      if (f & F_FACED) { others.bat.r += c.batterRuns[i]; others.bat.b++; others.bat.ph[ph].r += c.batterRuns[i]; others.bat.ph[ph].b++; }
      if (c.outPlayer[i] >= 0) { others.bat.o++; others.bat.ph[ph].o++; }
    }
    if (bowlMatches.has(mi)) {
      others.bowl.r += c.conceded[i]; others.bowl.ph[ph].r += c.conceded[i];
      if (f & F_LEGAL) { others.bowl.b++; others.bowl.ph[ph].b++; }
      if (f & F_BOWLER_WICKET) { others.bowl.w++; others.bowl.ph[ph].w++; }
    }
  }

  // Batting position per innings, from first appearance at the crease.
  const ranges = getInningsRanges();
  const posStats = new Map<number, { inn: number; runs: number; outs: number; balls: number }>();
  for (const e of innB.values()) {
    const rg = ranges.get(e.id); let pos = 0;
    if (rg) { const seen: number[] = []; for (let i = rg[0]; i < rg[1] && pos === 0; i++) { for (const p of [c.batter[i], c.nonStriker[i]]) if (!seen.includes(p)) { seen.push(p); if (p === pid) { pos = seen.length; break; } } } }
    if (!pos) continue;
    const s = posStats.get(pos) ?? { inn: 0, runs: 0, outs: 0, balls: 0 }; s.inn++; s.runs += e.runs; s.balls += e.balls; if (e.out) s.outs++; posStats.set(pos, s);
  }

  const dateOf = (mi: number) => c.matches[mi].date.replace(/\//g, "-");
  const bat = [...innB.values()].sort((a, b) => dateOf(a.mi).localeCompare(dateOf(b.mi)));
  const bowl = [...innW.values()].sort((a, b) => dateOf(a.mi).localeCompare(dateOf(b.mi)));
  const batTot = bat.reduce((s, e) => ({ runs: s.runs + e.runs, balls: s.balls + e.balls, fours: s.fours + e.fours, sixes: s.sixes + e.sixes, dots: s.dots + e.dots, outs: s.outs + (e.out ? 1 : 0) }), { runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, outs: 0 });
  const bowlTot = bowl.reduce((s, e) => ({ balls: s.balls + e.balls, runs: s.runs + e.runs, wkts: s.wkts + e.wkts, fours: s.fours + e.fours, sixes: s.sixes + e.sixes, dots: s.dots + e.dots }), { balls: 0, runs: 0, wkts: 0, fours: 0, sixes: 0, dots: 0 });
  const oSR = (o: { r: number; b: number }) => div(o.r * 100, o.b);
  const oEcon = (o: { r: number; b: number }) => div(o.r * 6, o.b);
  const overs = (b: number) => Math.floor(b / 6) + (b % 6) / 10;
  const figs = (e: BowlInn) => `${e.wkts}/${e.runs}`;

  const groupBat = (key: (e: BatInn) => string) => {
    const m = new Map<string, BatInn[]>(); for (const e of bat) { const k = key(e); (m.get(k) ?? m.set(k, []).get(k)!).push(e); }
    return [...m].map(([k, rows]) => { const runs = rows.reduce((s, e) => s + e.runs, 0), balls = rows.reduce((s, e) => s + e.balls, 0), outs = rows.filter((e) => e.out).length; return { key: k, innings: rows.length, runs, balls, outs, avg: r1(div(runs, outs)), strikeRate: r1(div(runs * 100, balls)), fifties: rows.filter((e) => e.runs >= 50 && e.runs < 100).length, hundreds: rows.filter((e) => e.runs >= 100).length, highest: Math.max(...rows.map((e) => e.runs)), fours: rows.reduce((s, e) => s + e.fours, 0), sixes: rows.reduce((s, e) => s + e.sixes, 0), boundaryPct: r1(div(rows.reduce((s, e) => s + e.fours + e.sixes, 0) * 100, balls)), dotPct: r1(div(rows.reduce((s, e) => s + e.dots, 0) * 100, balls)), phaseSR: [0, 1, 2].map((p) => r1(div(rows.reduce((s, e) => s + e.ph[p].r, 0) * 100, rows.reduce((s, e) => s + e.ph[p].b, 0)))) }; });
  };
  const hi = bat.reduce((b, e) => (e.runs > b.runs ? e : b), { runs: -1, out: true } as BatInn);

  const batting = bat.length ? {
    summary: {
      innings: bat.length, notOuts: bat.filter((e) => !e.out).length, runs: batTot.runs, balls: batTot.balls, outs: batTot.outs, avg: r1(div(batTot.runs, batTot.outs)), strikeRate: r1(div(batTot.runs * 100, batTot.balls)),
      highest: hi.runs, highestNotOut: !hi.out, fifties: bat.filter((e) => e.runs >= 50 && e.runs < 100).length, hundreds: bat.filter((e) => e.runs >= 100).length, fours: batTot.fours, sixes: batTot.sixes,
      dotPct: r1(div(batTot.dots * 100, batTot.balls)), boundaryPct: r1(div((batTot.fours + batTot.sixes) * 100, batTot.balls)), ducks: bat.filter((e) => e.runs === 0 && e.out).length,
    },
    phases: PHASES.map((label, p) => { const r = bat.reduce((s, e) => s + e.ph[p].r, 0), b = bat.reduce((s, e) => s + e.ph[p].b, 0), o = bat.reduce((s, e) => s + e.ph[p].o, 0), d = bat.reduce((s, e) => s + e.ph[p].d, 0); return { label, runs: r, balls: b, outs: o, avg: r1(div(r, o)), strikeRate: r1(div(r * 100, b)), dotPct: r1(div(d * 100, b)), everyoneSR: r1(oSR(others.bat.ph[p])) }; }),
    bySeason: groupBat((e) => e.season).sort((a, b) => Number(b.key) - Number(a.key)),
    byOpponent: groupBat((e) => e.opp).sort((a, b) => b.runs - a.runs),
    latest: bat.slice(-12).reverse().map((e) => ({ id: c.matches[e.mi].matchId, date: dateOf(e.mi), opp: e.opp, runs: e.runs, balls: e.balls, notOut: !e.out })),
    form: bat.slice(-10).map((e) => ({ runs: e.runs, notOut: !e.out, date: dateOf(e.mi) })),
    inningsChart: bat.map((e) => ({ id: c.matches[e.mi].matchId, date: dateOf(e.mi), runs: e.runs, balls: e.balls, notOut: !e.out })),
    vsBowlerType: [...vsType].map(([type, x]) => ({ type, balls: x.b, runs: x.r, outs: x.o, strikeRate: r1(div(x.r * 100, x.b)), ballsPerOut: r1(div(x.b, x.o)), dotPct: r1(div(x.d * 100, x.b)), boundaryPct: r1(div(x.bnd * 100, x.b)) })).sort((a, b) => b.balls - a.balls),
    howOut: [...outType].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    position: [...posStats].sort((a, b) => a[0] - b[0]).map(([pos, s]) => ({ pos, innings: s.inn, runs: s.runs, outs: s.outs, avg: r1(div(s.runs, s.outs)), strikeRate: r1(div(s.runs * 100, s.balls)) })),
    vsMatch: {
      strikeRate: { v: r1(div(batTot.runs * 100, batTot.balls)), others: r1(oSR(others.bat)) },
      average: { v: r1(div(batTot.runs, batTot.outs)), others: r1(div(others.bat.r, others.bat.o)) },
      runsAbovePar: others.bat.b ? Math.round(batTot.runs - (others.bat.r / others.bat.b) * batTot.balls) : null,
    },
    overByOver: batOv.map((x, i) => ({ over: i + 1, balls: x.b, strikeRate: r1(div(x.r * 100, x.b)), everyoneSR: r1(div(lgBat[i].r * 100, lgBat[i].b)), ballsPerOut: r1(div(x.b, x.o)) })),
  } : null;

  const bowling = bowl.length ? {
    summary: {
      innings: bowl.length, wickets: bowlTot.wkts, overs: overs(bowlTot.balls), economy: r2(div(bowlTot.runs * 6, bowlTot.balls)), average: r1(div(bowlTot.runs, bowlTot.wkts)), strikeRate: r1(div(bowlTot.balls, bowlTot.wkts)),
      best: [...bowl].sort((a, b) => b.wkts - a.wkts || a.runs - b.runs)[0] ? figs([...bowl].sort((a, b) => b.wkts - a.wkts || a.runs - b.runs)[0]) : null, fourW: bowl.filter((e) => e.wkts === 4).length, fiveW: bowl.filter((e) => e.wkts >= 5).length,
      dotPct: r1(div(bowlTot.dots * 100, bowlTot.balls)), fours: bowlTot.fours, sixes: bowlTot.sixes,
    },
    phases: PHASES.map((label, p) => { const b = bowl.reduce((s, e) => s + e.ph[p].b, 0), r = bowl.reduce((s, e) => s + e.ph[p].r, 0), w = bowl.reduce((s, e) => s + e.ph[p].w, 0); return { label, wickets: w, overs: overs(b), economy: r2(div(r * 6, b)), average: r1(div(r, w)), everyoneEcon: r2(oEcon(others.bowl.ph[p])) }; }),
    bySeason: Object.values(bowl.reduce<Record<string, { season: string; balls: number; runs: number; wkts: number }>>((m, e) => { const x = (m[e.season] ??= { season: e.season, balls: 0, runs: 0, wkts: 0 }); x.balls += e.balls; x.runs += e.runs; x.wkts += e.wkts; return m; }, {})).sort((a, b) => Number(b.season) - Number(a.season)).map((x) => ({ season: x.season, wickets: x.wkts, overs: overs(x.balls), economy: r2(div(x.runs * 6, x.balls)), average: r1(div(x.runs, x.wkts)) })),
    latest: bowl.slice(-12).reverse().map((e) => ({ id: c.matches[e.mi].matchId, date: dateOf(e.mi), opp: e.opp, overs: overs(e.balls), figures: figs(e) })),
    vsHand: [...hand].map(([label, x]) => ({ label, overs: overs(x.b), runs: x.r, wickets: x.w, economy: r2(div(x.r * 6, x.b)), average: r1(div(x.r, x.w)), dotPct: r1(div(x.d * 100, x.b)) })),
    vsMatch: { economy: { v: r2(div(bowlTot.runs * 6, bowlTot.balls)), others: r2(oEcon(others.bowl)) }, runsSaved: others.bowl.b ? Math.round((others.bowl.r / others.bowl.b) * bowlTot.balls - bowlTot.runs) : null },
    overByOver: bowlOv.map((x, i) => ({ over: i + 1, balls: x.b, economy: r2(div(x.r * 6, x.b)), everyoneEcon: r2(div(lgBowl[i].r * 6, lgBowl[i].b)), ballsPerWicket: r1(div(x.b, x.w)) })),
  } : null;

  const teams = [...teamMatches].map(([short, s]) => ({ short, matches: s.size })).sort((a, b) => b.matches - a.matches);
  return {
    player: { id: pid, name: me.name, fullName: me.fullName, country: me.country, battingHand: me.battingHand, bowlingStyle: me.bowlingStyle, teams },
    filters: { from: q.from ?? null, to: q.to ?? null, opponent: opp?.short ?? null, venue: ven?.name ?? null, innings: q.innings ?? null, phase: q.phase ?? null },
    options: {
      seasons: [...seasons].sort((a, b) => b - a),
      opponents: [...oppSet].map(([short, name]) => ({ short, name })).sort((a, b) => a.name.localeCompare(b.name)),
      venues: [...venSet].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name)),
    },
    matches: new Set([...batMatches, ...bowlMatches]).size,
    totalMatches: allMatches.size,
    batting, bowling,
    matchups: {
      vsBowlers: [...vsBowler].map(([id, x]) => ({ id, player: playerName(id), type: typeOf(id), balls: x.b, runs: x.r, outs: x.o, strikeRate: r1(div(x.r * 100, x.b)), dotPct: r1(div(x.d * 100, x.b)) })).sort((a, b) => b.balls - a.balls).slice(0, 25),
      vsBatters: [...vsBatter].map(([id, x]) => ({ id, player: playerName(id), balls: x.b, runs: x.r, wickets: x.w, strikeRate: r1(div(x.r * 100, x.b)), dotPct: r1(div(x.d * 100, x.b)) })).filter((x) => x.balls > 0).sort((a, b) => b.balls - a.balls).slice(0, 25),
    },
    notes: ["\"The match\" = the other players in the same matches, same filters. \"Everyone\" = every other player in the same seasons and innings filter.", "Fielding (catches, run-outs) and ball-tracking data are not in this ball store, so they are not shown here."],
  };
}
