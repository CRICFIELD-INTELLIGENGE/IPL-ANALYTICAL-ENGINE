// League data API (/api/league/*): read-only aggregates from the multi-league warehouse (global.db).
//
//   GET /api/league/competitions                    — every competition held, with seasons and match counts
//   GET /api/league/:code/seasons                   — season labels for one competition
//   GET /api/league/:code/leaders                   — batting / bowling leaderboard (season, search, sort)
//   GET /api/league/:code/player/:key               — one player's season × phase rows (batting and bowling)
//   GET /api/league/:code/facts                     — standout innings and spells in the latest days of data
//   GET /api/league/:code/recent                    — the latest completed matches with scores and results
//
// No models: these are sums of the warehouse's own per-season, per-phase aggregates. Rates are computed
// here from those sums, never averaged from per-season rates.

import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { isGlobalDbReady, queryAll, queryOne } from "../services/league-db";

const router = Router();

type Comp = { competition_id: number; code: string; name: string };

function requireWarehouse(res: Response): boolean {
  if (isGlobalDbReady()) return true;
  res.status(503).json({ error: "global_warehouse_unavailable", detail: "The global data warehouse is not available on this server." });
  return false;
}

function competition(req: Request, res: Response): Comp | null {
  if (!requireWarehouse(res)) return null;
  const code = String(req.params.code ?? "").toLowerCase();
  const comp = queryOne<Comp>("SELECT competition_id, code, name FROM competitions WHERE code = ?", code);
  if (!comp) {
    res.status(404).json({ error: "unknown_competition", code });
    return null;
  }
  return comp;
}

router.get("/competitions", (_req: Request, res: Response): void => {
  if (!requireWarehouse(res)) return;
  const rows = queryAll<{ code: string; name: string; region: string | null; format: string; matches: number; seasons: number; first_year: number; last_year: number; through: string }>(
    `SELECT c.code, c.name, c.region, c.format, COUNT(DISTINCT m.match_id) matches,
            COUNT(DISTINCT s.season_label) seasons, MIN(s.season_year) first_year, MAX(s.season_year) last_year,
            MAX(m.start_date) through
     FROM competitions c
     JOIN matches m ON m.competition_id = c.competition_id
     JOIN seasons s ON s.competition_id = c.competition_id
     WHERE c.format IN ('T20', 'T20I')
     GROUP BY c.competition_id ORDER BY (c.code = 'ipl') DESC, matches DESC`,
  );
  res.json({ competitions: rows });
});

router.get("/:code/seasons", (req: Request, res: Response): void => {
  const comp = competition(req, res);
  if (!comp) return;
  const seasons = queryAll<{ season_label: string; season_year: number; matches: number }>(
    "SELECT season_label, season_year, matches FROM seasons WHERE competition_id = ? ORDER BY season_year DESC, start_date DESC",
    comp.competition_id,
  );
  res.json({ code: comp.code, name: comp.name, seasons });
});

const leadersQuery = z.object({
  role: z.enum(["bat", "bowl"]).default("bat"),
  season: z.string().trim().max(16).optional(),
  phase: z.enum(["all", "powerplay", "middle", "death"]).default("all"),
  sort: z.string().default(""),
  q: z.string().trim().max(60).optional(),
  minBalls: z.coerce.number().int().min(0).max(5000).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

// Sort keys are whitelisted: the SQL text below never contains client input.
const BAT_SORT: Record<string, { expr: string; dir: "DESC" | "ASC"; volume: boolean }> = {
  runs: { expr: "SUM(runs)", dir: "DESC", volume: true },
  avg: { expr: "CAST(SUM(runs) AS REAL) / NULLIF(SUM(dismissals), 0)", dir: "DESC", volume: false },
  sr: { expr: "SUM(runs) * 100.0 / NULLIF(SUM(balls_faced), 0)", dir: "DESC", volume: false },
  sixes: { expr: "SUM(sixes)", dir: "DESC", volume: true },
};
const BOWL_SORT: Record<string, { expr: string; dir: "DESC" | "ASC"; volume: boolean }> = {
  wickets: { expr: "SUM(wickets)", dir: "DESC", volume: true },
  econ: { expr: "SUM(runs_conceded) * 6.0 / NULLIF(SUM(legal_balls), 0)", dir: "ASC", volume: false },
  avg: { expr: "CAST(SUM(runs_conceded) AS REAL) / NULLIF(SUM(wickets), 0)", dir: "ASC", volume: false },
  sr: { expr: "CAST(SUM(legal_balls) AS REAL) / NULLIF(SUM(wickets), 0)", dir: "ASC", volume: false },
};

router.get("/:code/leaders", (req: Request, res: Response): void => {
  const comp = competition(req, res);
  if (!comp) return;
  const parsed = leadersQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_query", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
    return;
  }
  const { role, season, phase, q, limit } = parsed.data;
  const table = role === "bat" ? BAT_SORT : BOWL_SORT;
  const sortKey = parsed.data.sort || (role === "bat" ? "runs" : "wickets");
  const sort = table[sortKey];
  if (!sort) {
    res.status(400).json({ error: "invalid_sort", allowed: Object.keys(table) });
    return;
  }
  // Rate sorts need a floor or one lucky innings tops the list; volume sorts do not.
  const minBalls = parsed.data.minBalls ?? (sort.volume ? 0 : role === "bat" ? 120 : 120);
  const ballsCol = role === "bat" ? "balls_faced" : "legal_balls";
  const like = q ? `%${q.toLowerCase()}%` : null;
  const params: (string | number | null)[] = [comp.competition_id, phase, season ?? null, season ?? null, like, like, like];
  const select = role === "bat"
    ? `SUM(matches) matches, SUM(innings) innings, SUM(balls_faced) balls, SUM(runs) runs, SUM(fours) fours, SUM(sixes) sixes,
       SUM(dots) dots, SUM(dismissals) dismissals`
    : `SUM(matches) matches, SUM(innings) innings, SUM(legal_balls) balls, SUM(runs_conceded) runs, SUM(wickets) wickets,
       SUM(dots) dots, SUM(fours) fours, SUM(sixes) sixes`;
  const rows = queryAll<Record<string, number | string>>(
    `SELECT a.player_key key, COALESCE(p.unique_name, p.name) name, ${select}
     FROM ${role === "bat" ? "agg_batting" : "agg_bowling"} a JOIN players p USING (player_key)
     WHERE a.competition_id = ? AND a.phase = ? AND (? IS NULL OR a.season_label = ?)
       AND (? IS NULL OR LOWER(COALESCE(p.unique_name, p.name)) LIKE ? OR LOWER(p.name) LIKE ?)
     GROUP BY a.player_key HAVING SUM(${ballsCol}) >= ${Number(minBalls)}
     ORDER BY (${sort.expr} IS NULL), ${sort.expr} ${sort.dir}, name LIMIT ${Number(limit)}`,
    ...params,
  );
  const leaders = rows.map((r) => {
    const balls = Number(r.balls), runs = Number(r.runs), dots = Number(r.dots);
    if (role === "bat") {
      const out = Number(r.dismissals);
      return { key: r.key, name: r.name, matches: r.matches, innings: r.innings, balls, runs, fours: r.fours, sixes: r.sixes,
        dismissals: out, avg: out ? +(runs / out).toFixed(1) : null, sr: balls ? +((runs * 100) / balls).toFixed(1) : null, dotPct: balls ? +((dots * 100) / balls).toFixed(1) : null };
    }
    const wk = Number(r.wickets);
    return { key: r.key, name: r.name, matches: r.matches, innings: r.innings, balls, runs, wickets: wk,
      econ: balls ? +((runs * 6) / balls).toFixed(2) : null, avg: wk ? +(runs / wk).toFixed(1) : null, sr: wk ? +(balls / wk).toFixed(1) : null, dotPct: balls ? +((dots * 100) / balls).toFixed(1) : null };
  });
  res.json({ code: comp.code, name: comp.name, role, phase, season: season ?? null, sort: sortKey, minBalls, leaders });
});

router.get("/:code/player/:key", (req: Request, res: Response): void => {
  const comp = competition(req, res);
  if (!comp) return;
  const key = Number(req.params.key);
  if (!Number.isInteger(key) || key <= 0) {
    res.status(400).json({ error: "invalid_player_key" });
    return;
  }
  const player = queryOne<{ key: number; name: string }>("SELECT player_key key, COALESCE(unique_name, name) name FROM players WHERE player_key = ?", key);
  if (!player) {
    res.status(404).json({ error: "unknown_player" });
    return;
  }
  const batting = queryAll(
    `SELECT season_label season, phase, matches, innings, balls_faced balls, runs, fours, sixes, dots, dismissals
     FROM agg_batting WHERE player_key = ? AND competition_id = ? ORDER BY season_label`, key, comp.competition_id);
  const bowling = queryAll(
    `SELECT season_label season, phase, matches, innings, legal_balls balls, runs_conceded runs, wickets, dots, fours, sixes
     FROM agg_bowling WHERE player_key = ? AND competition_id = ? ORDER BY season_label`, key, comp.competition_id);
  res.json({ code: comp.code, name: comp.name, player, batting, bowling });
});

/** Wicket kinds credited to the bowler; run outs, retirements and the like are not. */
const BOWLER_WICKETS = "('bowled','caught','lbw','stumped','caught and bowled','hit wicket')";

const factsQuery = z.object({ days: z.coerce.number().int().min(1).max(365).default(30), season: z.string().regex(/^\d{4}(\/\d{2})?$/).optional() });

router.get("/:code/facts", (req: Request, res: Response): void => {
  const comp = competition(req, res);
  if (!comp) return;
  const parsed = factsQuery.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "invalid_query" }); return; }
  const anchor = queryOne<{ d: string | null }>("SELECT MAX(start_date) d FROM matches WHERE competition_id = ?", comp.competition_id)?.d;
  if (!anchor) { res.json({ code: comp.code, through: null, from: null, topScore: null, mostSixes: null, bestFigures: null }); return; }
  // "Last N days of data": counted back from this league's newest match, not from today, so a league between seasons still has facts.
  const from = queryOne<{ d: string }>("SELECT date(?, ?) d", anchor, `-${parsed.data.days} days`)!.d;
  // A season label narrows to that whole season (the IPL home page's "season in numbers"); otherwise the last N days.
  const season = parsed.data.season;
  const win = season ? "SELECT match_id FROM matches WHERE competition_id = ? AND season_label = ?" : "SELECT match_id FROM matches WHERE competition_id = ? AND start_date >= ? AND start_date <= ?";
  const wp: (string | number)[] = season ? [comp.competition_id, season] : [comp.competition_id, from, anchor];
  const batting = `SELECT d.match_id, d.innings_no, d.batter, SUM(d.runs_batter) runs,
      SUM(CASE WHEN d.wides = 0 THEN 1 ELSE 0 END) balls,
      SUM(CASE WHEN d.runs_batter = 6 AND d.non_boundary = 0 THEN 1 ELSE 0 END) sixes
    FROM deliveries d JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0
    WHERE d.match_id IN (${win}) GROUP BY d.match_id, d.innings_no, d.batter`;
  const label = (orderBy: string) => queryOne<Record<string, string | number>>(
    `SELECT COALESCE(p.unique_name, p.name) player, b.runs, b.balls, b.sixes, m.start_date date, t.name against
     FROM (${batting}) b JOIN players p ON p.player_key = b.batter JOIN matches m ON m.match_id = b.match_id
     JOIN innings i ON i.match_id = b.match_id AND i.innings_no = b.innings_no JOIN teams t ON t.team_id = i.bowling_team_id
     ORDER BY ${orderBy} LIMIT 1`, ...wp) ?? null;
  const bestFigures = queryOne<Record<string, string | number>>(
    `WITH w AS (
       SELECT d.match_id, d.innings_no, d.bowler, COUNT(*) wk FROM wickets k
       JOIN deliveries d ON d.match_id = k.match_id AND d.innings_no = k.innings_no AND d.over_no = k.over_no AND d.seq = k.seq
       WHERE k.kind IN ${BOWLER_WICKETS} AND k.match_id IN (${win}) GROUP BY d.match_id, d.innings_no, d.bowler),
     r AS (
       SELECT d.match_id, d.innings_no, d.bowler, SUM(d.runs_batter + d.wides + d.noballs) runs,
              SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls
       FROM deliveries d WHERE d.match_id IN (${win}) GROUP BY d.match_id, d.innings_no, d.bowler)
     SELECT COALESCE(p.unique_name, p.name) player, w.wk wickets, r.runs, r.balls, m.start_date date, t.name against
     FROM w JOIN r USING (match_id, innings_no, bowler) JOIN players p ON p.player_key = w.bowler
     JOIN matches m ON m.match_id = w.match_id JOIN innings i ON i.match_id = w.match_id AND i.innings_no = w.innings_no
     JOIN teams t ON t.team_id = i.batting_team_id
     ORDER BY w.wk DESC, r.runs ASC LIMIT 1`,
    ...wp, ...wp) ?? null;
  res.json({ code: comp.code, name: comp.name, days: parsed.data.days, season: season ?? null, from, through: anchor,
    topScore: label("b.runs DESC, b.balls ASC"), mostSixes: label("b.sixes DESC, b.runs DESC"), bestFigures });
});

router.get("/:code/recent", (req: Request, res: Response): void => {
  const comp = competition(req, res);
  if (!comp) return;
  const limit = Math.min(12, Math.max(1, Number(req.query.limit) || 6));
  const matches = queryAll<{ match_id: number; date: string; stage: string | null; n: number | null; t1: string; t2: string; winner: string | null; result: string | null; by_runs: number | null; by_wkts: number | null }>(
    `SELECT m.match_id, m.start_date date, m.stage, m.event_match_number n, t1.name t1, t2.name t2, w.name winner, m.result, m.win_by_runs by_runs, m.win_by_wickets by_wkts
     FROM matches m JOIN teams t1 ON t1.team_id = m.team1_id JOIN teams t2 ON t2.team_id = m.team2_id LEFT JOIN teams w ON w.team_id = m.winner_id
     WHERE m.competition_id = ? ORDER BY m.start_date DESC, m.match_id DESC LIMIT ?`, comp.competition_id, limit);
  const out = matches.map((m) => {
    const innings = queryAll<{ team: string; runs: number; wkts: number; balls: number }>(
      `SELECT t.name team, SUM(d.runs_total) runs,
              (SELECT COUNT(*) FROM wickets k WHERE k.match_id = i.match_id AND k.innings_no = i.innings_no) wkts,
              SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls
       FROM innings i JOIN teams t ON t.team_id = i.batting_team_id JOIN deliveries d ON d.match_id = i.match_id AND d.innings_no = i.innings_no
       WHERE i.match_id = ? AND i.super_over = 0 GROUP BY i.innings_no ORDER BY i.innings_no`, m.match_id);
    const text = m.winner
      ? `${m.winner} won by ${m.by_runs ? `${m.by_runs} runs` : m.by_wkts ? `${m.by_wkts} wickets` : "super over / method"}`
      : m.result ? `Match ${m.result}` : "No result";
    return { date: m.date, stage: m.stage, number: m.n, team1: m.t1, team2: m.t2, result: text,
      innings: innings.map((x) => ({ team: x.team, score: `${x.runs}/${x.wkts}`, overs: `${Math.floor(x.balls / 6)}.${x.balls % 6}` })) };
  });
  res.json({ code: comp.code, name: comp.name, through: matches[0]?.date ?? null, matches: out });
});

export default router;
