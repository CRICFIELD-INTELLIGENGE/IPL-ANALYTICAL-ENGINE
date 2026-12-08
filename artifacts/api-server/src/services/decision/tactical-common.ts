// Tactical Playbook — shared per-innings summaries.
//
// One pass over the IPL ball columns builds a compact record of every innings (phases, overs, batters, bowlers,
// partnerships, the opening stand). Season Review, the Opposition War Room, Captaincy Intelligence and the Gap
// Diagnosis all read these records, so the same ball is never counted two different ways.
//
// "Par" is the league rate for the same season and phase: batters against league batter-runs per ball faced,
// bowlers against league runs conceded per legal ball. It adjusts for era and phase only.

import { F_BOWLER_WICKET, F_FACED, F_LEGAL, F_WICKET, getBallColumns, getInningsRanges, type MatchInfo } from "./ball-context";
import { phaseOf } from "./match-model";
import { bowlingSubtype, getPlayerMeta } from "./player-profiles";
import { franchiseOf, resolveFranchise, type FranchiseRef } from "./stats-engine";
import { officialSquad } from "./playing-xi";

export interface PhaseLine { runs: number; legal: number; wkts: number; faced: number; bnd: number; dots: number }
export interface OverLine { over: number; bowler: number; runs: number; conceded: number; wkts: number; bnd: number; legal: number; striker: number; nonStriker: number }
export interface BatLine { id: number; pos: number; runs: number; faced: number; par: number; out: boolean; entryLegal: number }
export interface BowlLine { id: number; legal: number; conceded: number; wkts: number; par: number; overs: number[] }
export interface PairLine { a: number; b: number; runs: number; legal: number; ended: boolean; endBowler: number | null; startLegal: number }

export interface InningsRec {
  id: number;
  matchIdx: number;
  number: number;
  season: number;
  batTeam: number;
  bowlTeam: number;
  venue: number;
  runs: number;
  wkts: number;
  legal: number;
  phases: [PhaseLine, PhaseLine, PhaseLine];
  overs: OverLine[];
  batters: BatLine[];
  bowlers: BowlLine[];
  pairs: PairLine[];
}

const blankPhase = (): PhaseLine => ({ runs: 0, legal: 0, wkts: 0, faced: 0, bnd: 0, dots: 0 });

let leagueBat: Map<number, number> | null = null; // season*3+phase → batter runs per ball faced
let leagueBowl: Map<number, number> | null = null; // season*3+phase → runs conceded per legal ball
let store: InningsRec[] | null = null;

function buildLeague() {
  if (leagueBat && leagueBowl) return;
  const c = getBallColumns();
  const br = new Map<number, number>(), bf = new Map<number, number>(), cr = new Map<number, number>(), cl = new Map<number, number>();
  for (let i = 0; i < c.n; i++) {
    const k = c.season[i] * 3 + phaseOf(c.over[i]);
    if (c.flags[i] & F_FACED) { br.set(k, (br.get(k) ?? 0) + c.batterRuns[i]); bf.set(k, (bf.get(k) ?? 0) + 1); }
    cr.set(k, (cr.get(k) ?? 0) + c.conceded[i]);
    if (c.flags[i] & F_LEGAL) cl.set(k, (cl.get(k) ?? 0) + 1);
  }
  leagueBat = new Map([...br].map(([k, v]) => [k, v / (bf.get(k) || 1)]));
  leagueBowl = new Map([...cr].map(([k, v]) => [k, v / (cl.get(k) || 1)]));
}

/** League par rates for one season and phase. */
export function leaguePar(season: number, phase: number): { batPerBall: number; concededPerBall: number } {
  buildLeague();
  const k = season * 3 + phase;
  return { batPerBall: leagueBat!.get(k) ?? 0, concededPerBall: leagueBowl!.get(k) ?? 0 };
}

export function allInnings(): InningsRec[] {
  if (store) return store;
  buildLeague();
  const c = getBallColumns();
  const out: InningsRec[] = [];
  for (const [id, [start, end]] of getInningsRanges()) {
    const season = c.season[start];
    const rec: InningsRec = {
      id, matchIdx: c.match[start], number: c.inningsNumber[start], season, batTeam: c.battingTeam[start], bowlTeam: c.bowlingTeam[start], venue: c.venue[start],
      runs: 0, wkts: 0, legal: 0, phases: [blankPhase(), blankPhase(), blankPhase()], overs: [], batters: [], bowlers: [], pairs: [],
    };
    const bat = new Map<number, BatLine>(), bowl = new Map<number, BowlLine>(), pairs = new Map<string, PairLine>();
    let order = 0;
    const seat = (pid: number) => {
      let b = bat.get(pid);
      if (!b) { b = { id: pid, pos: ++order, runs: 0, faced: 0, par: 0, out: false, entryLegal: rec.legal }; bat.set(pid, b); }
      return b;
    };
    for (let i = start; i < end; i++) {
      const f = c.flags[i], ph = phaseOf(c.over[i]), k = season * 3 + ph;
      // Batting order: striker before non-striker on the first ball they appear together.
      seat(c.batter[i]); seat(c.nonStriker[i]);
      let ov = rec.overs.at(-1);
      if (!ov || ov.over !== c.over[i]) {
        ov = { over: c.over[i], bowler: c.bowler[i], runs: 0, conceded: 0, wkts: 0, bnd: 0, legal: 0, striker: c.batter[i], nonStriker: c.nonStriker[i] };
        rec.overs.push(ov);
      }
      const p = rec.phases[ph];
      p.runs += c.totalRuns[i]; rec.runs += c.totalRuns[i];
      ov.runs += c.totalRuns[i]; ov.conceded += c.conceded[i];
      const isBnd = (f & F_FACED) && (c.batterRuns[i] === 4 || c.batterRuns[i] === 6);
      if (f & F_LEGAL) { p.legal++; rec.legal++; ov.legal++; if (c.totalRuns[i] === 0) p.dots++; }
      if (f & F_FACED) {
        p.faced++;
        const b = bat.get(c.batter[i])!;
        b.runs += c.batterRuns[i]; b.faced++; b.par += leagueBat!.get(k) ?? 0;
        if (isBnd) { p.bnd++; ov.bnd++; }
      }
      if (f & F_WICKET) {
        p.wkts++; rec.wkts++;
        const outId = c.outPlayer[i] >= 0 ? c.outPlayer[i] : c.batter[i];
        const ob = bat.get(outId); if (ob) ob.out = true;
      }
      if (f & F_BOWLER_WICKET) ov.wkts++;
      let bw = bowl.get(c.bowler[i]);
      if (!bw) { bw = { id: c.bowler[i], legal: 0, conceded: 0, wkts: 0, par: 0, overs: [] }; bowl.set(c.bowler[i], bw); }
      bw.conceded += c.conceded[i];
      if (f & F_LEGAL) { bw.legal++; bw.par += leagueBowl!.get(k) ?? 0; }
      if (f & F_BOWLER_WICKET) bw.wkts++;
      if (bw.overs.at(-1) !== c.over[i]) bw.overs.push(c.over[i]);
      // Partnership: the unordered pair at the crease.
      const [a, b2] = c.batter[i] < c.nonStriker[i] ? [c.batter[i], c.nonStriker[i]] : [c.nonStriker[i], c.batter[i]];
      const pk = `${a}-${b2}`;
      let pr = pairs.get(pk);
      if (!pr) { pr = { a, b: b2, runs: 0, legal: 0, ended: false, endBowler: null, startLegal: rec.legal - ((f & F_LEGAL) ? 1 : 0) }; pairs.set(pk, pr); }
      pr.runs += c.totalRuns[i];
      if (f & F_LEGAL) pr.legal++;
      if (f & F_WICKET) { pr.ended = true; pr.endBowler = f & F_BOWLER_WICKET ? c.bowler[i] : null; }
    }
    rec.batters = [...bat.values()];
    rec.bowlers = [...bowl.values()];
    rec.pairs = [...pairs.values()];
    out.push(rec);
  }
  store = out;
  return out;
}

export function matchOf(rec: InningsRec): MatchInfo { return getBallColumns().matches[rec.matchIdx]; }

export function franchiseOrThrow(code: string): FranchiseRef {
  const f = resolveFranchise(code);
  if (!f) throw new Error("unknown_team");
  return f;
}

export const shortOf = (teamId: number) => franchiseOf(teamId)?.short ?? `T${teamId}`;

/** The opening stand: the first pair of the innings (null when the innings has no balls). */
export const openingStand = (r: InningsRec): PairLine | null => r.pairs[0] ?? null;

export function archetypeOf(pid: number): string | null {
  const m = getPlayerMeta().get(pid);
  return m ? bowlingSubtype(m) : null;
}
export const isSpinArchetype = (a: string | null) => !!a && /spin|Off|Leg|orthodox/i.test(a);

export const rpo = (runs: number, legal: number) => (legal ? Math.round((runs / legal) * 60) / 10 : null);
export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);
export const r1 = (x: number) => Math.round(x * 10) / 10;

/** First over (1-based) a spinner bowled, or null. */
export function firstSpinOver(r: InningsRec): number | null {
  for (const o of r.overs) if (isSpinArchetype(archetypeOf(o.bowler))) return o.over + 1;
  return null;
}

export const PHASES = ["Powerplay", "Middle", "Death"] as const;

/** The official 2027 retained squad of a franchise (any of its team ids may carry the current short name). */
export function squad2027(teamIds: number[]): { ids: number[]; unrated: string[] } | null {
  for (const id of teamIds) { const s = officialSquad(id); if (s) return s; }
  return null;
}
