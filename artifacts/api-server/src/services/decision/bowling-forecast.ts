// Tactical Playbook — bowling resource forecast.
//
// How a side has used its bowlers, over by over: the chance each bowler bowls each over (given he bowled in the
// innings), phase shares, spells, and what happened after a wicket or an expensive over. Two modes:
//   • historical — one franchise's own innings in a season range (what this side actually did);
//   • projected  — a list of bowlers (e.g. a 2027 squad) using each bowler's own history with any side. This is not a
//     prediction of the new captain's plan, and the response says so.

import { F_BOWLER_WICKET, getBallColumns, getInningsRanges } from "./ball-context";
import { phaseOf } from "./match-model";
import { playerName } from "./innings-snapshot";
import { bowlingSubtype, getPlayerMeta } from "./player-profiles";
import { resolveFranchise } from "./stats-engine";
import { warehouseVersion, type TacticalMeta } from "./combinations";

export const EXPENSIVE_OVER = 12;
export const MIN_FORECAST_INNINGS = 5;

export interface ForecastQuery { team?: string; players?: number[]; seasonFrom?: number; seasonTo?: number }

export interface BowlerForecast {
  id: number;
  name: string;
  archetype: string | null;
  innings: number;
  oversPerInnings: number;
  /** Chance (0–1) of bowling each over 1–20, given he bowled in the innings. */
  overChance: number[];
  phaseShare: { powerplay: number; middle: number; death: number };
  spellsPerInnings: number;
  firstSpellStart: number;
  /** Bowled his next possible over after conceding 12+ / after taking a wicket in an over. Null when never tested. */
  keptOnAfterExpensive: { rate: number; chances: number } | null;
  keptOnAfterWicket: { rate: number; chances: number } | null;
  enoughSample: boolean;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function bowlingForecast(q: ForecastQuery) {
  if (!q.team && !q.players?.length) throw new Error("team_or_players_required");
  const c = getBallColumns();
  const side = q.team ? resolveFranchise(q.team) : undefined;
  if (q.team && !side) throw new Error("unknown_team");
  const sideIds = side ? new Set(side.teamIds) : null;
  const wanted = q.players?.length ? new Set(q.players) : null;
  const meta = getPlayerMeta();

  type Acc = { innings: number; overs: number; byOver: number[]; phase: number[]; spells: number; firstStart: number; exp: [number, number]; wkt: [number, number] };
  const acc = new Map<number, Acc>();
  const matches = new Set<string>();
  let sideInnings = 0;
  const spinFirstOver: number[] = [];

  for (const [start, end] of getInningsRanges().values()) {
    const season = c.season[start];
    if (q.seasonFrom && season < q.seasonFrom) continue;
    if (q.seasonTo && season > q.seasonTo) continue;
    if (sideIds && !sideIds.has(c.bowlingTeam[start])) continue;
    // Overs of this innings: bowler, runs conceded, whether he took a wicket.
    const overs = new Map<number, { bowler: number; runs: number; wicket: boolean }>();
    for (let i = start; i < end; i++) {
      const o = overs.get(c.over[i]) ?? { bowler: c.bowler[i], runs: 0, wicket: false };
      o.runs += c.conceded[i];
      if (c.flags[i] & F_BOWLER_WICKET) o.wicket = true;
      overs.set(c.over[i], o);
    }
    const byBowler = new Map<number, number[]>();
    for (const [ov, o] of overs) (byBowler.get(o.bowler) ?? byBowler.set(o.bowler, []).get(o.bowler)!).push(ov);
    let usedInnings = false;
    for (const [pid, list] of byBowler) {
      if (wanted && !wanted.has(pid)) continue;
      usedInnings = true;
      list.sort((a, b) => a - b);
      const a = acc.get(pid) ?? { innings: 0, overs: 0, byOver: Array(20).fill(0), phase: [0, 0, 0], spells: 0, firstStart: 0, exp: [0, 0], wkt: [0, 0] };
      a.innings++; a.overs += list.length; a.firstStart += list[0] + 1;
      list.forEach((ov, j) => {
        if (ov < 20) a.byOver[ov]++;
        a.phase[phaseOf(ov)]++;
        if (j === 0 || ov - list[j - 1] > 2) a.spells++; // bowlers alternate ends, so a spell's overs are two apart
        // Could he have bowled again two overs later? Only if quota and innings length allow.
        const nextExists = overs.has(ov + 2) && j + 1 < 4;
        if (!nextExists) return;
        const keptOn = list.includes(ov + 2) ? 1 : 0;
        const o = overs.get(ov)!;
        if (o.runs >= EXPENSIVE_OVER) { a.exp[0] += keptOn; a.exp[1]++; }
        if (o.wicket) { a.wkt[0] += keptOn; a.wkt[1]++; }
      });
      acc.set(pid, a);
    }
    if (!usedInnings) continue;
    sideInnings++;
    matches.add(c.matches[c.match[start]].matchId);
    const spin = [...overs].filter(([, o]) => meta.get(o.bowler)?.bowlingType === "spin").map(([ov]) => ov);
    if (side) spinFirstOver.push(spin.length ? Math.min(...spin) + 1 : 0);
  }

  const rows: BowlerForecast[] = [...acc].map(([id, a]) => {
    const m = meta.get(id);
    return {
      id, name: playerName(id), archetype: m ? bowlingSubtype(m) : null,
      innings: a.innings,
      oversPerInnings: r2(a.overs / a.innings),
      overChance: a.byOver.map((n) => r2(n / a.innings)),
      phaseShare: { powerplay: r2(a.phase[0] / a.overs), middle: r2(a.phase[1] / a.overs), death: r2(a.phase[2] / a.overs) },
      spellsPerInnings: r2(a.spells / a.innings),
      firstSpellStart: r2(a.firstStart / a.innings),
      keptOnAfterExpensive: a.exp[1] ? { rate: r2(a.exp[0] / a.exp[1]), chances: a.exp[1] } : null,
      keptOnAfterWicket: a.wkt[1] ? { rate: r2(a.wkt[0] / a.wkt[1]), chances: a.wkt[1] } : null,
      enoughSample: a.innings >= MIN_FORECAST_INNINGS,
    };
  }).sort((x, y) => y.innings - x.innings);

  const spinUsed = spinFirstOver.filter((o) => o > 0);
  return {
    mode: side ? "historical" as const : "projected" as const,
    note: side ? null : "Each bowler's own usage with any side in this window. Not a forecast of a new captain's plan.",
    team: side ? { short: side.short, name: side.name } : null,
    bowlers: rows,
    spin: side ? {
      inningsWithSpin: spinUsed.length,
      meanFirstSpinOver: spinUsed.length ? r2(spinUsed.reduce((s, x) => s + x, 0) / spinUsed.length) : null,
      powerplaySpinRate: sideInnings ? r2(spinUsed.filter((o) => o <= 6).length / sideInnings) : null,
    } : null,
    filters: q,
    sample: { innings: sideInnings, matches: matches.size },
    matchIds: [...matches].slice(0, 100),
    meta: {
      source: "IPL ball-by-ball warehouse (Cricsheet)",
      warehouseVersion: warehouseVersion(c),
      definitions: {
        overChance: "Innings in which he bowled that over ÷ innings in which he bowled at all.",
        spell: "A new spell starts when the gap to his previous over is more than two overs.",
        keptOn: `Bowled two overs later after a ${EXPENSIVE_OVER}+ over (or a wicket over), counted only when that over existed and he had quota left.`,
        enoughSample: `At least ${MIN_FORECAST_INNINGS} innings bowled.`,
        spin: "Spin = bowler typed as spin from ball-speed data; unknown types are not counted as spin.",
      },
    } satisfies TacticalMeta,
  };
}
