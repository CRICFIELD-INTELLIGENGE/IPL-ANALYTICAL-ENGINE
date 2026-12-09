// Tactical Playbook — Captaincy Intelligence for a season (Squad HQ › Tactical Intelligence › Captaincy).
//
// Observed behaviour only, from the fielding side's ball data: who bowled which overs, when spin came on, whether the
// best death bowler was saved, what followed an expensive over, how often spin was aligned with the batter's hand, how
// spin use changed by venue and how predictable the over-by-over plan was. Each measure sits next to the league value
// for the same season. Simulated alternatives come from the existing Decision Replay (one match at a time) and are
// linked, not recomputed here. Intent is never inferred: "kept on" is what happened, not why.

import { bowlingForecast } from "./bowling-forecast";
import { battingPromotions, impactPlayerSeason, tossSeason } from "./match-decisions";
import { warehouseVersion, type TacticalMeta } from "./combinations";
import { playerName } from "./innings-snapshot";
import { getPlayerMeta } from "./player-profiles";
import { venueOf } from "./stats-engine";
import { allInnings, archetypeOf, firstSpinOver, franchiseOrThrow, isSpinArchetype, matchOf, pct, r1, rpo, shortOf, type InningsRec } from "./tactical-common";

/** Off-spin and left-arm orthodox/wrist spin turn away from left- and right-handers respectively. */
function awayFromBat(arch: string | null, hand: "L" | "R" | null | undefined): boolean | null {
  if (!arch || !hand || !isSpinArchetype(arch)) return null;
  if (arch === "Off-spin") return hand === "L";
  if (arch === "Leg-spin") return hand === "R";
  if (arch === "Left-arm orthodox" || arch === "Left-arm wrist spin") return hand === "R";
  return null;
}

interface Measures {
  innings: number;
  firstSpin: number[];
  spinOvers: number; overs: number;
  alignedSpin: number; knownSpin: number;
  topShare: number; // mean share of the most common bowler per over slot
  deathSaved: number; deathChances: number;
  keptAfterExp: number; expChances: number;
}

function measure(list: InningsRec[]): Measures {
  const meta = getPlayerMeta();
  const m: Measures = { innings: list.length, firstSpin: [], spinOvers: 0, overs: 0, alignedSpin: 0, knownSpin: 0, topShare: 0, deathSaved: 0, deathChances: 0, keptAfterExp: 0, expChances: 0 };
  // Predictability: for each over 1–20, the share of innings in which the most frequent bowler bowled it.
  const slot = Array.from({ length: 20 }, () => new Map<number, number>());
  // Best death bowler of the side in these innings: most death overs, at least 6.
  const deathOvers = new Map<number, number>();
  for (const r of list) for (const o of r.overs) if (o.over >= 15) deathOvers.set(o.bowler, (deathOvers.get(o.bowler) ?? 0) + 1);
  const ace = [...deathOvers].filter(([, n]) => n >= 6).sort((a, b) => b[1] - a[1])[0]?.[0];

  for (const r of list) {
    const fs = firstSpinOver(r); if (fs !== null) m.firstSpin.push(fs);
    const used = new Map<number, number>();
    r.overs.forEach((o, j) => {
      m.overs++;
      const arch = archetypeOf(o.bowler);
      if (isSpinArchetype(arch)) {
        m.spinOvers++;
        const away = awayFromBat(arch, meta.get(o.striker)?.battingHand);
        if (away !== null) { m.knownSpin++; if (away) m.alignedSpin++; }
      }
      if (o.over < 20) slot[o.over].set(o.bowler, (slot[o.over].get(o.bowler) ?? 0) + 1);
      used.set(o.bowler, (used.get(o.bowler) ?? 0) + 1);
      // After an expensive over, did the bowler bowl again in the innings when he had overs left and the innings went on?
      if (o.conceded >= 12 && (used.get(o.bowler) ?? 0) < 4 && j + 2 < r.overs.length) {
        m.expChances++;
        if (r.overs.slice(j + 1).some((x) => x.bowler === o.bowler)) m.keptAfterExp++;
      }
      // Death preservation: at the start of over 16, did the side's main death bowler still have overs left?
      if (o.over === 15 && ace !== undefined && r.overs.some((x) => x.bowler === ace)) {
        m.deathChances++;
        if ((r.overs.slice(0, j).filter((x) => x.bowler === ace).length) < 4) m.deathSaved++;
      }
    });
  }
  const slotShares = slot.map((s) => { const tot = [...s.values()].reduce((a, b) => a + b, 0); return tot ? Math.max(...s.values()) / tot : null; }).filter((x): x is number => x !== null);
  m.topShare = slotShares.length ? slotShares.reduce((a, b) => a + b, 0) / slotShares.length : 0;
  return m;
}

const view = (m: Measures) => ({
  innings: m.innings,
  meanFirstSpinOver: m.firstSpin.length ? r1(m.firstSpin.reduce((a, b) => a + b, 0) / m.firstSpin.length) : null,
  earlySpinPct: pct(m.firstSpin.filter((x) => x <= 4).length, m.innings),
  spinOverPct: pct(m.spinOvers, m.overs),
  spinAwayFromBatPct: pct(m.alignedSpin, m.knownSpin),
  predictabilityPct: r1(m.topShare * 100),
  deathAceSavedPct: pct(m.deathSaved, m.deathChances),
  keptOnAfterExpensivePct: pct(m.keptAfterExp, m.expChances),
  expensiveOverChances: m.expChances,
});

export function captaincySeason(team: string, season: number) {
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const seasonInnings = allInnings().filter((r) => r.season === season && r.number <= 2);
  const ours = seasonInnings.filter((r) => us.has(r.bowlTeam));
  if (!ours.length) throw new Error("no_matches");

  // League: every franchise's own value, then the mean of franchises (so each side counts once).
  const sides = new Map<number, InningsRec[]>();
  for (const r of seasonInnings) { const k = r.bowlTeam; (sides.get(k) ?? sides.set(k, []).get(k)!).push(r); }
  const perSide = [...sides].filter(([id]) => !us.has(id)).map(([, l]) => view(measure(l)));
  const mean = (k: keyof ReturnType<typeof view>) => { const v = perSide.map((x) => x[k]).filter((x): x is number => typeof x === "number"); return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const me = view(measure(ours));
  const league = Object.fromEntries((Object.keys(me) as (keyof typeof me)[]).map((k) => [k, k === "innings" || k === "expensiveOverChances" ? null : mean(k)]));

  // Rotation: each bowler's usage this season (historical forecast, one season).
  const forecast = bowlingForecast({ team: f.short, seasonFrom: season, seasonTo: season });
  // Underused: bowled in at least 4 matches, economy better than the side's, fewer than 3 overs per innings.
  const econ = new Map<number, { runs: number; legal: number; inns: number }>();
  for (const r of ours) for (const b of r.bowlers) { const s = econ.get(b.id) ?? { runs: 0, legal: 0, inns: 0 }; s.runs += b.conceded; s.legal += b.legal; s.inns++; econ.set(b.id, s); }
  const sideRuns = ours.reduce((a, r) => a + r.bowlers.reduce((s, b) => s + b.conceded, 0), 0), sideLegal = ours.reduce((a, r) => a + r.legal, 0);
  const sideEcon = rpo(sideRuns, sideLegal)!;
  const underused = [...econ].filter(([, s]) => s.inns >= 4 && (rpo(s.runs, s.legal) ?? 99) < sideEcon && s.legal / 6 / s.inns < 3)
    .map(([id, s]) => ({ id, name: playerName(id), innings: s.inns, oversPerInnings: r1(s.legal / 6 / s.inns), economy: rpo(s.runs, s.legal) }));

  // Venue adaptation: spin share of overs per venue (venues with at least 2 innings).
  const byVenue = new Map<number, { spin: number; overs: number; inns: number }>();
  for (const r of ours) {
    const s = byVenue.get(r.venue) ?? { spin: 0, overs: 0, inns: 0 };
    s.inns++; for (const o of r.overs) { s.overs++; if (isSpinArchetype(archetypeOf(o.bowler))) s.spin++; }
    byVenue.set(r.venue, s);
  }
  const venues = [...byVenue].filter(([, s]) => s.inns >= 2).map(([v, s]) => ({ venue: venueOf(v)?.name ?? `Venue ${v}`, innings: s.inns, spinOverPct: pct(s.spin, s.overs) })).sort((a, b) => b.innings - a.innings);

  // Matches with a decision replay available (the chase exists), split by whose captaincy it shows.
  const replays = [...new Set(ours.map((r) => r.matchIdx))].map((mi) => {
    const r = ours.find((x) => x.matchIdx === mi)!;
    const m = matchOf(r);
    const opp = shortOf(m.team1 === r.bowlTeam ? m.team2 : m.team1);
    return { matchId: m.matchId, date: m.date, opponent: opp, oursFielding: r.number === 2, won: m.winner === null ? null : us.has(m.winner) };
  }).sort((a, b) => a.date.localeCompare(b.date));

  return {
    team: f.short, season,
    observed: { ours: me, league, sideEconomy: sideEcon },
    rotation: forecast.bowlers.filter((b) => b.innings >= 2),
    spinIntroduction: forecast.spin ?? null,
    underusedBowlers: underused,
    venueAdaptation: venues,
    replayMatches: replays,
    toss: tossSeason(f.short, season),
    impactPlayer: impactPlayerSeason(f.short, season),
    promotions: battingPromotions(f.short, season),
    labels: {
      observed: "Observed from ball-by-ball data.",
      inferred: "Not inferred: the data records who bowled, not why.",
      simulated: "Simulated alternatives: open Decision Replay for a match (model output; chases only).",
    },
    filters: { team: f.short, season },
    sample: { innings: ours.length, leagueSides: perSide.length },
    matchIds: replays.map((r) => r.matchId),
    meta: {
      source: "CricField IPL warehouse (Cricsheet ball-by-ball)",
      warehouseVersion: warehouseVersion(),
      definitions: {
        predictabilityPct: "For each over 1–20, the share of innings in which the most frequent bowler bowled it, averaged over the 20 overs. Higher = more predictable.",
        spinAwayFromBatPct: "Spin overs where the bowler turns the ball away from the batter on strike at the start of the over (off-spin to left-handers; leg-spin and left-arm spin to right-handers).",
        deathAceSavedPct: "Innings in which the side's main death bowler (most overs 16–20, at least 6) still had overs left at the start of over 16.",
        keptOnAfterExpensivePct: "After an over of 12+ runs, the bowler bowled again in the innings (when he had overs left and the innings continued).",
        underused: "Bowled in 4+ innings, economy better than the side's, under 3 overs per innings.",
        league: "Mean of the other franchises' values in the same season.",
      },
    } satisfies TacticalMeta,
  };
}
