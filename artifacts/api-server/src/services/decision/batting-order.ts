// Tactical Playbook — a dynamic batting order for the 2027 retained squad: for each match situation (how many
// wickets are down and when the batter walks in), which retained batter has done best in it over the last three IPL
// seasons (any franchise), measured as runs above par per 100 balls. Where the best option sits lower in the curated
// 2027 XI than the situation needs, it is listed as a situational promotion. Observed record only; no projection.

import { playerName } from "./innings-snapshot";
import { curatedXiPosition } from "./player-tactical";
import { allInnings, franchiseOrThrow, r1, squad2027, type BatLine } from "./tactical-common";

export const MIN_BALLS = 40; // a batter needs 40 balls in a situation to be considered for it

export const SITUATIONS = [
  { key: "open", label: "Opening the innings", when: "Over 1, no wicket down", slot: 2, test: (b: BatLine) => b.pos <= 2 },
  { key: "earlyWicket", label: "Early wicket in the powerplay", when: "One down inside the first six overs", slot: 3, test: (b: BatLine) => b.pos === 3 && b.entryLegal < 36 },
  { key: "collapse", label: "Powerplay collapse", when: "Two or more down inside the first six overs", slot: 4, test: (b: BatLine) => b.pos >= 4 && b.entryLegal < 36 },
  { key: "middle", label: "Middle overs", when: "Walking in between overs 7 and 15", slot: 5, test: (b: BatLine) => b.pos >= 3 && b.entryLegal >= 36 && b.entryLegal < 90 },
  { key: "death", label: "Finishing", when: "Walking in from over 16", slot: 7, test: (b: BatLine) => b.pos >= 3 && b.entryLegal >= 90 },
] as const;

const cache = new Map<string, ReturnType<typeof build>>();
export function battingOrderPlan(team: string) {
  const f = franchiseOrThrow(team);
  if (!cache.has(f.short)) cache.set(f.short, build(f.short, f.teamIds));
  return cache.get(f.short)!;
}

function build(short: string, teamIds: number[]) {
  const squad = squad2027(teamIds);
  const ids = new Set(squad?.ids ?? []);
  const inns = allInnings().filter((r) => r.number <= 2);
  const latest = Math.max(...inns.map((r) => r.season));
  const since = latest - 2;
  const agg = new Map<string, { inns: number; balls: number; runs: number; par: number; outs: number }>();
  for (const r of inns) {
    if (r.season < since) continue;
    for (const b of r.batters) {
      if (!ids.has(b.id)) continue;
      for (const s of SITUATIONS) {
        if (!s.test(b)) continue;
        const k = `${b.id}:${s.key}`;
        const a = agg.get(k) ?? { inns: 0, balls: 0, runs: 0, par: 0, outs: 0 };
        a.inns++; a.balls += b.faced; a.runs += b.runs; a.par += b.par; a.outs += b.out ? 1 : 0;
        agg.set(k, a);
      }
    }
  }
  const posOf = curatedXiPosition;

  const situations = SITUATIONS.map((s) => {
    const candidates = [...ids].map((id) => {
      const a = agg.get(`${id}:${s.key}`);
      if (!a || a.balls < MIN_BALLS) return null;
      return { id, name: playerName(id), innings: a.inns, balls: a.balls, strikeRate: r1((a.runs / a.balls) * 100), average: a.outs ? r1(a.runs / a.outs) : null, runsAbovePar100: r1(((a.runs - a.par) / a.balls) * 100), xiPosition: posOf(id) };
    }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.runsAbovePar100 - a.runsAbovePar100);
    // The pick comes from the preferred XI; bench players are listed only as options.
    const best = candidates.find((c) => c.xiPosition !== null) ?? null;
    return { key: s.key, label: s.label, when: s.when, best, alternatives: candidates.filter((c) => c !== best).slice(0, 3) };
  });

  const promotions = situations.flatMap((s) => {
    const sit = SITUATIONS.find((x) => x.key === s.key)!;
    const b = s.best;
    if (!b || b.xiPosition === null || b.xiPosition <= sit.slot || b.runsAbovePar100 <= 0) return [];
    return [{ player: b.name, xiPosition: b.xiPosition, promoteTo: sit.slot, situation: s.label, when: s.when, runsAbovePar100: b.runsAbovePar100, balls: b.balls }];
  });

  return { team: short, window: `${since}–${latest}`, minBalls: MIN_BALLS, situations, promotions, unrated: squad?.unrated ?? [] };
}
