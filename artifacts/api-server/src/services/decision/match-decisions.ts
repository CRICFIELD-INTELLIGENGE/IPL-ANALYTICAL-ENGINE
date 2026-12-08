// Tactical Playbook — match-level decisions for a franchise season: toss calls, Impact Player substitutions and
// batting promotions. Observed only. Impact Player swaps come from the raw Cricsheet files (2023 onward), which record
// each substitution with the over it happened in; the warehouse tables do not carry them.

import fs from "node:fs";
import path from "node:path";
import { getBallColumns } from "./ball-context";
import { rawDir } from "./db";
import { playerName } from "./innings-snapshot";
import { allInnings, franchiseOrThrow, matchOf, pct, r1, shortOf, type InningsRec } from "./tactical-common";

export const PROMOTION_GAP = 2; // batting two or more places above his usual slot counts as a promotion

// ── Toss ────────────────────────────────────────────────────────────────────────────────────────────────────────
function tossLine(matches: ReturnType<typeof getBallColumns>["matches"], isUs: (id: number) => boolean) {
  const won = matches.filter((m) => m.tossWinner !== null && isUs(m.tossWinner));
  const field = won.filter((m) => m.tossDecision === "field");
  const bat = won.filter((m) => m.tossDecision === "bat");
  const winPct = (l: typeof won) => pct(l.filter((m) => m.winner !== null && isUs(m.winner)).length, l.filter((m) => m.winner !== null).length);
  return { played: matches.length, tossesWon: won.length, choseField: field.length, choseBat: bat.length, fieldPct: pct(field.length, won.length), winPctAfterField: winPct(field), winPctAfterBat: winPct(bat) };
}

export function tossSeason(team: string, season: number) {
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const all = getBallColumns().matches.filter((m) => Number(m.season) === season);
  const ours = all.filter((m) => us.has(m.team1) || us.has(m.team2));
  const winners = all.filter((m) => m.tossWinner !== null);
  const leagueField = winners.filter((m) => m.tossDecision === "field");
  const decided = winners.filter((m) => m.winner !== null);
  return {
    ours: tossLine(ours, (id) => us.has(id)),
    league: {
      fieldPct: pct(leagueField.length, winners.length),
      tossWinnerWinPct: pct(decided.filter((m) => m.winner === m.tossWinner).length, decided.length),
    },
  };
}

// ── Impact Player ───────────────────────────────────────────────────────────────────────────────────────────────
interface RawDelivery { replacements?: { match?: { in: string; out: string; team: string; reason: string }[] } }
interface RawMatch { info: { teams: string[] }; innings: { team: string; overs?: { over: number; deliveries: RawDelivery[] }[] }[] }
export interface ImpactSub { matchId: string; date: string; team: number; playerIn: string; playerOut: string; over: number; inningsNumber: number; whileBatting: boolean }

const subCache = new Map<number, ImpactSub[] | null>();

/** Every Impact Player substitution of a season (null when the raw match files are not on this server). */
export function impactSubs(season: number): ImpactSub[] | null {
  if (subCache.has(season)) return subCache.get(season)!;
  const dir = rawDir();
  if (!fs.existsSync(dir)) { subCache.set(season, null); return null; }
  const innings = allInnings().filter((r) => r.season === season && r.number <= 2);
  const byMatch = new Map<number, InningsRec[]>();
  for (const r of innings) (byMatch.get(r.matchIdx) ?? byMatch.set(r.matchIdx, []).get(r.matchIdx)!).push(r);
  const out: ImpactSub[] = [];
  for (const [mi, recs] of byMatch) {
    const m = getBallColumns().matches[mi];
    const fp = path.join(dir, `${m.matchId}.json`);
    if (!fs.existsSync(fp)) continue;
    const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as RawMatch;
    // Raw team name → warehouse team id, from who batted in each innings.
    const idOfName = new Map<string, number>();
    raw.innings.forEach((inn, i) => { const rec = recs.find((r) => r.number === i + 1); if (rec) { idOfName.set(inn.team, rec.batTeam); idOfName.set(raw.info.teams.find((t) => t !== inn.team) ?? "", rec.bowlTeam); } });
    raw.innings.slice(0, 2).forEach((inn, i) => {
      for (const o of inn.overs ?? []) for (const d of o.deliveries) for (const s of d.replacements?.match ?? []) {
        if (s.reason !== "impact_player") continue;
        const team = idOfName.get(s.team);
        if (team === undefined) continue;
        out.push({ matchId: m.matchId, date: m.date, team, playerIn: s.in, playerOut: s.out, over: o.over + 1, inningsNumber: i + 1, whileBatting: s.team === inn.team });
      }
    });
  }
  subCache.set(season, out);
  return out;
}

export function impactPlayerSeason(team: string, season: number) {
  if (season < 2023) return { available: false as const, reason: "The Impact Player rule began in 2023." };
  const all = impactSubs(season);
  if (!all) return { available: false as const, reason: "Substitution records are not loaded on this server." };
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const ours = all.filter((s) => us.has(s.team));
  const summary = (l: ImpactSub[]) => ({
    subs: l.length,
    whileBattingPct: pct(l.filter((s) => s.whileBatting).length, l.length),
    meanOver: l.length ? r1(l.reduce((a, s) => a + s.over, 0) / l.length) : null,
    beforeOver7Pct: pct(l.filter((s) => s.over <= 6).length, l.length),
  });
  const count = (key: "playerIn" | "playerOut") => {
    const c = new Map<string, number>();
    for (const s of ours) c.set(s[key], (c.get(s[key]) ?? 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, times]) => ({ name, times }));
  };
  const sides = new Set(all.map((s) => s.team));
  const leagueSides = [...sides].filter((id) => !us.has(id)).map((id) => summary(all.filter((s) => s.team === id)));
  const mean = (k: "whileBattingPct" | "meanOver" | "beforeOver7Pct") => { const v = leagueSides.map((x) => x[k]).filter((x): x is number => x !== null); return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  return {
    available: true as const,
    ours: summary(ours),
    league: { whileBattingPct: mean("whileBattingPct"), meanOver: mean("meanOver"), beforeOver7Pct: mean("beforeOver7Pct") },
    mostUsedIn: count("playerIn"),
    mostReplaced: count("playerOut"),
    matches: ours.map((s) => ({ matchId: s.matchId, date: s.date, playerIn: s.playerIn, playerOut: s.playerOut, over: s.over, whileBatting: s.whileBatting })).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

// ── Batting promotions ──────────────────────────────────────────────────────────────────────────────────────────
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };

export function battingPromotions(team: string, season: number) {
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const season_ = allInnings().filter((r) => r.season === season && r.number <= 2);
  const count = (l: InningsRec[]) => {
    const slots = new Map<number, number[]>();
    for (const r of l) for (const b of r.batters) (slots.get(b.id) ?? slots.set(b.id, []).get(b.id)!).push(b.pos);
    const usual = new Map([...slots].filter(([, p]) => p.length >= 3).map(([id, p]) => [id, median(p)]));
    const rows: { r: InningsRec; id: number; pos: number; usual: number; runs: number; faced: number; par: number; entryLegal: number }[] = [];
    for (const r of l) for (const b of r.batters) { const u = usual.get(b.id); if (u !== undefined && b.pos <= u - PROMOTION_GAP) rows.push({ r, id: b.id, pos: b.pos, usual: u, runs: b.runs, faced: b.faced, par: b.par, entryLegal: b.entryLegal }); }
    return { rows, innings: l.length };
  };
  const ours = count(season_.filter((r) => us.has(r.batTeam)));
  const bySide = new Map<number, InningsRec[]>();
  for (const r of season_) if (!us.has(r.batTeam)) (bySide.get(r.batTeam) ?? bySide.set(r.batTeam, []).get(r.batTeam)!).push(r);
  const leagueRates = [...bySide.values()].map((l) => { const c = count(l); return c.rows.length / c.innings; });
  const net = (rows: typeof ours.rows) => rows.length ? r1(rows.reduce((a, x) => a + x.runs - x.par, 0) / rows.length) : null;
  return {
    promotions: ours.rows.length,
    perMatch: ours.innings ? r1(ours.rows.length / ours.innings) : null,
    leaguePerMatch: leagueRates.length ? r1(leagueRates.reduce((a, b) => a + b, 0) / leagueRates.length) : null,
    runsVsParPerPromotion: net(ours.rows),
    rows: ours.rows.map((x) => {
      const m = matchOf(x.r);
      return { matchId: m.matchId, date: m.date, opponent: shortOf(x.r.bowlTeam), player: playerName(x.id), usualSlot: x.usual, batted: x.pos, enteredOver: Math.floor(x.entryLegal / 6) + 1, runs: x.runs, balls: x.faced, runsVsPar: r1(x.runs - x.par) };
    }).sort((a, b) => a.date.localeCompare(b.date)),
  };
}
