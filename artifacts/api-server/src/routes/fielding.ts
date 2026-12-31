import { Router, type IRouter, type Request, type Response } from "express";
import { getSqliteClient } from "@workspace/db";
import pointsTablesJson from "../../data/points-tables.json";
import matchStagesJson from "../../../ipl-analytics/src/data/ipl-match-stages.json";
import { resolveTeamIdsFor, normalizeVenueName } from "../services/stats-aggregator.js";
import { computeSeasonImpact, loadSeasonInputs, type OfficialRow } from "../lib/fielding-season-impact.js";

const router: IRouter = Router();

const CACHE_TTL_MS = 5 * 60 * 1000;
const responseCache = new Map<string, { ts: number; payload: unknown }>();

function getCached<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > CACHE_TTL_MS) {
    responseCache.delete(key);
    return null;
  }
  return hit.payload as T;
}

function setCached(key: string, payload: unknown, res: Response) {
  if (responseCache.size > 250) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, { ts: Date.now(), payload });
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
}

const TEAM_CODE_ALIASES: Record<string, string[]> = {
  SRH: ["SRH", "SH"],
  SH: ["SH", "SRH"],
  PBKS: ["PBKS", "PK", "KXIP"],
  PK: ["PK", "PBKS", "KXIP"],
  DC: ["DC", "DD"],
  RCB: ["RCB"],
  CSK: ["CSK"],
  MI: ["MI"],
  KKR: ["KKR"],
  RR: ["RR"],
  GT: ["GT"],
  LSG: ["LSG"],
};

function resolveTeamRow(db: ReturnType<typeof getSqliteClient>, rawCode: string) {
  const upper = rawCode.trim().toUpperCase();
  const candidates = TEAM_CODE_ALIASES[upper] ?? [upper];
  const placeholders = candidates.map(() => "?").join(",");
  // Codes are reused across franchises (RCB Bangalore/Bengaluru, DC Deccan/Delhi), so take the one with the latest fielding season.
  return db.prepare(`SELECT team_id, name, short_name, color FROM teams WHERE UPPER(short_name) IN (${placeholders})
    ORDER BY (SELECT MAX(season_id) FROM fielding_team_season f WHERE f.team_id = teams.team_id) DESC LIMIT 1`).get(...candidates) as
    | { team_id: number; name: string; short_name: string; color: string }
    | undefined;
}

// Renamed franchises keep their history (current name -> earlier names). Deccan Chargers is a separate franchise, not SRH or DC.
const FRANCHISE_LINEAGE: Record<string, string[]> = {
  "Royal Challengers Bengaluru": ["Royal Challengers Bangalore"],
  "Delhi Capitals": ["Delhi Daredevils"],
  "Punjab Kings": ["Kings XI Punjab"],
};

function franchiseTeamIds(db: ReturnType<typeof getSqliteClient>, team: { team_id: number; name: string }): number[] {
  const names = [team.name, ...(FRANCHISE_LINEAGE[team.name] ?? [])];
  const rows = db.prepare(`SELECT team_id FROM teams WHERE name IN (${names.map(() => "?").join(",")})`).all(...names) as Array<{ team_id: number }>;
  return [...new Set([team.team_id, ...rows.map((r) => r.team_id)])];
}

function normalizeDisplayCode(shortName: string): string {
  if (shortName === "SH") return "SRH";
  if (shortName === "PK") return "PBKS";
  return shortName;
}

function seasonFilterClause(windowParam: string | undefined): { sql: string; params: string[]; label: string } {
  const w = (windowParam ?? "2026").trim();
  if (w === "2025_2026") return { sql: "season_id IN ('2025', '2026')", params: [], label: "2025–2026" };
  if (w === "2024_2026") return { sql: "season_id IN ('2024', '2025', '2026')", params: [], label: "2024–2026" };
  // Callers prefix this with a table alias (fe.${sql}), so it must start with a column name.
  if (w === "2008_2026" || w === "all") return { sql: "season_id IS NOT NULL", params: [], label: "2008–2026" };
  const range = /^(\d{4})_(\d{4})$/.exec(w);
  if (range) return { sql: "season_id BETWEEN ? AND ?", params: [range[1], range[2]], label: `${range[1]}–${range[2]}` };
  return { sql: "season_id = ?", params: [w], label: w };
}

// -----------------------------------------------------------------------------
// GET /api/fielding/team/:teamCode
// -----------------------------------------------------------------------------
router.get("/fielding/team/:teamCode", (req: Request, res: Response) => {
  try {
    const db = getSqliteClient();
    const rawCode = String(req.params.teamCode ?? "");
    const team = resolveTeamRow(db, rawCode);
    if (!team) {
      res.status(404).json({ error: "team_not_found", teamCode: rawCode });
      return;
    }
    const displayCode = normalizeDisplayCode(team.short_name);
    const windowParam = typeof req.query.season === "string" ? req.query.season : "2026";
    const cacheKey = `team:${displayCode}:${windowParam}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.json(cached);
      return;
    }
    const sf = seasonFilterClause(windowParam);
    const ids = franchiseTeamIds(db, team);
    const inIds = ids.map(() => "?").join(",");

    const aggRows = db.prepare(`
      SELECT
        SUM(matches) AS matches,
        SUM(legal_balls) AS legal_balls,
        SUM(registered_errors) AS registered_errors,
        SUM(direct_extra_runs) AS direct_extra_runs,
        SUM(direct_runs_saved) AS direct_runs_saved,
        SUM(catches) AS catches,
        SUM(dropped_catches) AS dropped_catches,
        SUM(run_outs) AS run_outs,
        SUM(clear_missed_run_outs) AS clear_missed_run_outs,
        SUM(possible_missed_run_outs) AS possible_missed_run_outs,
        SUM(stumpings) AS stumpings,
        SUM(missed_stumpings) AS missed_stumpings,
        SUM(keeper_errors) AS keeper_errors,
        SUM(ground_misfields) AS ground_misfields,
        SUM(throw_relay_errors) AS throw_relay_errors,
        SUM(boundary_saves) AS boundary_saves,
        SUM(drops_resulting_in_six) AS drops_resulting_in_six,
        ROUND(AVG(coverage_pct), 2) AS coverage_pct
      FROM fielding_team_season
      WHERE team_id IN (${inIds}) AND ${sf.sql}
    `).get(...ids, ...sf.params) as Record<string, number | null> | undefined;

    const phaseRows = db.prepare(`
      SELECT phase_errors_json FROM fielding_team_season
      WHERE team_id IN (${inIds}) AND ${sf.sql}
    `).all(...ids, ...sf.params) as Array<{ phase_errors_json: string }>;

    const phaseErrors = { powerplay: 0, middle: 0, death: 0 };
    for (const pr of phaseRows) {
      try {
        const parsed = JSON.parse(pr.phase_errors_json) as Partial<typeof phaseErrors>;
        phaseErrors.powerplay += parsed.powerplay ?? 0;
        phaseErrors.middle += parsed.middle ?? 0;
        phaseErrors.death += parsed.death ?? 0;
      } catch { /* ignore */ }
    }

    const legalBalls = Number(aggRows?.legal_balls ?? 0);
    const registeredErrors = Number(aggRows?.registered_errors ?? 0);
    const errorsPer100Balls = legalBalls > 0 ? Math.round((registeredErrors * 10000) / legalBalls) / 100 : 0;

    // Season-by-season trend (2024-2026 + historical)
    const seasonTrend = db.prepare(`
      SELECT
        season_id AS seasonId,
        matches,
        legal_balls AS legalBalls,
        registered_errors AS registeredErrors,
        errors_per_100_balls AS errorsPer100Balls,
        direct_extra_runs AS directExtraRuns,
        direct_runs_saved AS directRunsSaved,
        dropped_catches AS droppedCatches,
        clear_missed_run_outs AS clearMissedRunOuts,
        ground_misfields AS groundMisfields,
        throw_relay_errors AS throwRelayErrors,
        keeper_errors AS keeperErrors,
        boundary_saves AS boundarySaves,
        coverage_pct AS coveragePct
      FROM fielding_team_season
      WHERE team_id IN (${inIds})
      ORDER BY season_id ASC
    `).all(...ids) as Array<Record<string, unknown>>;

    // 2024 -> 2026 delta
    const s2024 = seasonTrend.find((r) => r.seasonId === "2024") as Record<string, number> | undefined;
    const s2026 = seasonTrend.find((r) => r.seasonId === "2026") as Record<string, number> | undefined;
    const delta2024to2026 = s2024 && s2026 && s2024.registeredErrors > 0 && s2024.errorsPer100Balls > 0
      ? {
          errorCountPctChange: Math.round(((s2026.registeredErrors - s2024.registeredErrors) / s2024.registeredErrors) * 1000) / 10,
          ratePctChange: Math.round(((s2026.errorsPer100Balls - s2024.errorsPer100Balls) / s2024.errorsPer100Balls) * 1000) / 10,
          fromRate: s2024.errorsPer100Balls,
          toRate: s2026.errorsPer100Balls,
        }
      : null;

    // All 10 franchises 2026 comparison
    const leagueComparison2026 = db.prepare(`
      SELECT
        t.team_id AS teamId,
        t.short_name AS rawCode,
        t.name AS teamName,
        t.color,
        fts.matches,
        fts.legal_balls AS legalBalls,
        fts.registered_errors AS registeredErrors,
        fts.errors_per_100_balls AS errorsPer100Balls,
        fts.direct_extra_runs AS directExtraRuns,
        fts.direct_runs_saved AS directRunsSaved,
        fts.catches,
        fts.dropped_catches AS droppedCatches,
        fts.run_outs AS runOuts,
        fts.clear_missed_run_outs AS clearMissedRunOuts,
        fts.ground_misfields AS groundMisfields,
        fts.throw_relay_errors AS throwRelayErrors,
        fts.keeper_errors AS keeperErrors,
        fts.boundary_saves AS boundarySaves,
        fts.coverage_pct AS coveragePct
      FROM fielding_team_season fts
      JOIN teams t ON t.team_id = fts.team_id
      WHERE fts.season_id = '2026'
      ORDER BY fts.errors_per_100_balls ASC
    `).all().map((r: any) => ({ ...r, teamCode: normalizeDisplayCode(r.rawCode) }));

    // Costly fielding incidents
    const costlyIncidents = db.prepare(`
      SELECT
        fe.event_id AS eventId,
        fe.match_id AS matchId,
        fe.season_id AS seasonId,
        fe.over_num AS overNum,
        fe.ball_num AS ballNum,
        fe.phase,
        fe.pressure_state AS pressureState,
        fe.primary_category AS primaryCategory,
        fe.sub_classification AS subClassification,
        fe.tags_json AS tagsJson,
        fe.direct_run_cost AS directRunCost,
        fe.fielding_position AS fieldingPosition,
        fe.commentary_excerpt AS commentaryExcerpt,
        fe.verification_status AS verificationStatus,
        COALESCE(fp.name, fe.fielder_name_raw, 'Unattributed') AS fielderName,
        fp.player_id AS fielderId,
        COALESCE(bp.name, 'Unknown') AS batterName,
        COALESCE(opp.short_name, 'OPP') AS opponentRaw,
        m.date AS matchDate
      FROM fielding_events fe
      JOIN matches m ON m.match_id = fe.match_id
      LEFT JOIN players fp ON fp.player_id = fe.fielder_id
      LEFT JOIN players bp ON bp.player_id = fe.batter_id
      LEFT JOIN teams opp ON opp.team_id = fe.batting_team_id
      WHERE fe.fielding_team_id IN (${inIds}) AND fe.${sf.sql} AND fe.is_error = 1
      ORDER BY COALESCE(fe.direct_run_cost, 0) DESC,
        CASE WHEN fe.sub_classification = 'drop_resulting_in_six' THEN 3 WHEN fe.sub_classification = 'dropped_catch' THEN 2 ELSE 1 END DESC,
        m.date DESC
      LIMIT 25
    `).all(...ids, ...sf.params).map((r: any) => ({
      ...r,
      opponent: normalizeDisplayCode(r.opponentRaw),
      ballLabel: `${r.overNum}.${r.ballNum}`,
      tags: JSON.parse(r.tagsJson || "[]"),
    }));

    // Top squad fielders
    const squadFielders = db.prepare(`
      SELECT
        fps.player_id AS playerId,
        p.name,
        p.role,
        SUM(fps.matches) AS matches,
        SUM(fps.catches) AS catches,
        SUM(fps.dropped_catches) AS droppedCatches,
        SUM(fps.run_outs) AS runOuts,
        SUM(fps.stumpings) AS stumpings,
        SUM(fps.missed_stumpings) AS missedStumpings,
        SUM(fps.keeper_errors) AS keeperErrors,
        SUM(fps.boundary_saves) AS boundarySaves,
        SUM(fps.ground_saves) AS groundSaves,
        SUM(fps.misfields) AS misfields,
        SUM(fps.throwing_errors) AS throwingErrors,
        SUM(fps.direct_hits) AS directHits,
        SUM(fps.pressure_saves) AS pressureSaves,
        SUM(fps.pressure_errors) AS pressureErrors,
        SUM(COALESCE(fps.direct_runs_saved, 0)) AS directRunsSaved,
        SUM(COALESCE(fps.direct_runs_conceded, 0)) AS directRunsConceded,
        ROUND(SUM(COALESCE(fps.fraa_direct, 0)), 2) AS fraaDirect,
        MAX(fps.primary_position) AS primaryPosition
      FROM fielding_player_season fps
      JOIN players p ON p.player_id = fps.player_id
      WHERE fps.team_id IN (${inIds}) AND fps.${sf.sql}
      GROUP BY fps.player_id, p.name, p.role
      ORDER BY fraaDirect DESC, catches DESC
      LIMIT 30
    `).all(...ids, ...sf.params);

    // Pressure dropped-catch counterfactuals for this team
    const dropCounterfactuals = db.prepare(`
      SELECT
        fim.impact_id AS impactId,
        fim.match_id AS matchId,
        fim.season_id AS seasonId,
        fim.batter_score_when_dropped AS batterScoreWhenDropped,
        fim.subsequent_runs AS subsequentRuns,
        fim.subsequent_boundaries AS subsequentBoundaries,
        fim.partnership_impact AS partnershipImpact,
        fim.expected_wicket_value AS expectedWicketValue,
        fim.win_prob_after_drop AS winProbAfterDrop,
        fim.win_prob_if_caught AS winProbIfCaught,
        fim.counterfactual_wp_diff AS counterfactualWpDiff,
        fim.estimated_catch_prob AS estimatedCatchProb,
        fim.difficulty_adjusted_cost AS difficultyAdjustedCost,
        fe.over_num AS overNum,
        fe.ball_num AS ballNum,
        fe.phase,
        fe.sub_classification AS subClassification,
        fe.commentary_excerpt AS commentaryExcerpt,
        COALESCE(fp.name, fe.fielder_name_raw, 'Unattributed') AS fielderName,
        COALESCE(bp.name, 'Unknown') AS batterName,
        COALESCE(opp.short_name, 'OPP') AS opponentRaw
      FROM fielding_impact_models fim
      JOIN fielding_events fe ON fe.event_id = fim.event_id
      LEFT JOIN players fp ON fp.player_id = fim.fielder_id
      LEFT JOIN players bp ON bp.player_id = fim.batter_id
      LEFT JOIN teams opp ON opp.team_id = fe.batting_team_id
      WHERE fim.fielding_team_id IN (${inIds}) AND fim.${sf.sql}
      ORDER BY fim.counterfactual_wp_diff DESC, fim.subsequent_runs DESC
      LIMIT 15
    `).all(...ids, ...sf.params).map((r: any) => ({
      ...r,
      opponent: normalizeDisplayCode(r.opponentRaw),
      ballLabel: `${r.overNum}.${r.ballNum}`,
    }));

    // Match-by-match 2026 fielding review
    const matchReviews = db.prepare(`
      SELECT
        m.match_id AS matchId,
        m.date,
        m.season_id AS seasonId,
        CASE WHEN m.team1_id = ? THEN t2.short_name ELSE t1.short_name END AS opponentRaw,
        CASE WHEN m.winner_id = ? THEN 1 ELSE 0 END AS won,
        COALESCE(fc.coverage_pct, 0) AS coveragePct,
        COUNT(fe.event_id) AS totalEvents,
        SUM(CASE WHEN fe.is_error = 1 THEN 1 ELSE 0 END) AS errors,
        SUM(CASE WHEN fe.is_save = 1 THEN 1 ELSE 0 END) AS saves,
        SUM(CASE WHEN fe.sub_classification IN ('dropped_catch', 'drop_resulting_in_six') THEN 1 ELSE 0 END) AS drops,
        SUM(CASE WHEN fe.sub_classification IN ('misfield', 'fumble') THEN 1 ELSE 0 END) AS misfields,
        SUM(COALESCE(fe.direct_run_cost, 0)) AS directExtraRuns
      FROM matches m
      JOIN teams t1 ON t1.team_id = m.team1_id
      JOIN teams t2 ON t2.team_id = m.team2_id
      LEFT JOIN fielding_coverage fc ON fc.match_id = m.match_id
      LEFT JOIN fielding_events fe ON fe.match_id = m.match_id AND fe.fielding_team_id = ?
      WHERE (m.team1_id = ? OR m.team2_id = ?) AND m.season_id = '2026'
      GROUP BY m.match_id, m.date, m.season_id, opponentRaw, won, coveragePct
      ORDER BY m.date ASC
    `).all(team.team_id, team.team_id, team.team_id, team.team_id, team.team_id).map((r: any) => ({
      ...r,
      opponent: normalizeDisplayCode(r.opponentRaw),
    }));

    const payload = {
      team: { teamId: team.team_id, code: displayCode, name: team.name, color: team.color },
      window: windowParam,
      windowLabel: sf.label,
      summary: {
        matches: Number(aggRows?.matches ?? 0),
        legalBalls,
        registeredErrors,
        errorsPer100Balls,
        directExtraRuns: Number(aggRows?.direct_extra_runs ?? 0),
        directRunsSaved: Number(aggRows?.direct_runs_saved ?? 0),
        catches: Number(aggRows?.catches ?? 0),
        droppedCatches: Number(aggRows?.dropped_catches ?? 0),
        runOuts: Number(aggRows?.run_outs ?? 0),
        clearMissedRunOuts: Number(aggRows?.clear_missed_run_outs ?? 0),
        possibleMissedRunOuts: Number(aggRows?.possible_missed_run_outs ?? 0),
        stumpings: Number(aggRows?.stumpings ?? 0),
        missedStumpings: Number(aggRows?.missed_stumpings ?? 0),
        keeperErrors: Number(aggRows?.keeper_errors ?? 0),
        groundMisfields: Number(aggRows?.ground_misfields ?? 0),
        throwRelayErrors: Number(aggRows?.throw_relay_errors ?? 0),
        boundarySaves: Number(aggRows?.boundary_saves ?? 0),
        dropsResultingInSix: Number(aggRows?.drops_resulting_in_six ?? 0),
        coveragePct: Number(aggRows?.coverage_pct ?? 0),
      },
      phaseErrors,
      seasonTrend,
      delta2024to2026,
      leagueComparison2026,
      costlyIncidents,
      squadFielders,
      dropCounterfactuals,
      matchReviews,
    };
    setCached(cacheKey, payload, res);
    res.json(payload);
  } catch (err) {
    console.error("Fielding team error:", err);
    res.status(500).json({ error: "fielding_team_error" });
  }
});

// -----------------------------------------------------------------------------
// GET /api/fielding/leaderboard
// -----------------------------------------------------------------------------
router.get("/fielding/leaderboard", (req: Request, res: Response) => {
  try {
    const db = getSqliteClient();
    const windowParam = typeof req.query.season === "string" ? req.query.season : "2008_2026";
    const sf = seasonFilterClause(windowParam);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit ?? 30)));

    const playerLeaders = db.prepare(`
      SELECT
        fps.player_id AS playerId,
        p.name,
        p.role,
        SUM(fps.matches) AS matches,
        SUM(fps.catches) AS catches,
        SUM(fps.dropped_catches) AS droppedCatches,
        SUM(fps.run_outs) AS runOuts,
        SUM(fps.stumpings) AS stumpings,
        SUM(fps.boundary_saves) AS boundarySaves,
        SUM(fps.ground_saves) AS groundSaves,
        SUM(fps.misfields) AS misfields,
        SUM(fps.throwing_errors) AS throwingErrors,
        SUM(fps.direct_hits) AS directHits,
        SUM(fps.pressure_saves) AS pressureSaves,
        SUM(fps.pressure_errors) AS pressureErrors,
        SUM(COALESCE(fps.direct_runs_saved, 0)) AS directRunsSaved,
        SUM(COALESCE(fps.direct_runs_conceded, 0)) AS directRunsConceded,
        ROUND(SUM(COALESCE(fps.fraa_direct, 0)), 2) AS fraaDirect,
        MAX(fps.primary_position) AS primaryPosition
      FROM fielding_player_season fps
      JOIN players p ON p.player_id = fps.player_id
      WHERE fps.${sf.sql}
      GROUP BY fps.player_id, p.name, p.role
      ORDER BY fraaDirect DESC, catches DESC
      LIMIT ?
    `).all(...sf.params, limit);

    const franchiseRankings = db.prepare(`
      SELECT
        t.team_id AS teamId,
        t.short_name AS rawCode,
        t.name AS teamName,
        t.color,
        SUM(fts.matches) AS matches,
        SUM(fts.legal_balls) AS legalBalls,
        SUM(fts.registered_errors) AS registeredErrors,
        CASE WHEN SUM(fts.legal_balls) > 0 THEN ROUND(SUM(fts.registered_errors) * 100.0 / SUM(fts.legal_balls), 2) ELSE 0 END AS errorsPer100Balls,
        SUM(fts.direct_extra_runs) AS directExtraRuns,
        SUM(fts.direct_runs_saved) AS directRunsSaved,
        SUM(fts.catches) AS catches,
        SUM(fts.dropped_catches) AS droppedCatches,
        SUM(fts.run_outs) AS runOuts,
        SUM(fts.stumpings) AS stumpings,
        SUM(fts.boundary_saves) AS boundarySaves,
        ROUND(AVG(fts.coverage_pct), 2) AS coveragePct
      FROM fielding_team_season fts
      JOIN teams t ON t.team_id = fts.team_id
      WHERE fts.${sf.sql}
      GROUP BY t.team_id, t.short_name, t.name, t.color
      ORDER BY errorsPer100Balls ASC
    `).all(...sf.params).map((r: any) => ({ ...r, teamCode: normalizeDisplayCode(r.rawCode) }));

    const historicalStandards = db.prepare(`
      SELECT
        season_id AS seasonId,
        SUM(matches) / 2 AS matches,
        SUM(legal_balls) AS legalBalls,
        SUM(registered_errors) AS registeredErrors,
        CASE WHEN SUM(legal_balls) > 0 THEN ROUND(SUM(registered_errors) * 100.0 / SUM(legal_balls), 2) ELSE 0 END AS errorsPer100Balls,
        SUM(catches) AS catches,
        SUM(dropped_catches) AS droppedCatches,
        SUM(run_outs) AS runOuts,
        SUM(stumpings) AS stumpings,
        SUM(boundary_saves) AS boundarySaves,
        ROUND(AVG(coverage_pct), 2) AS coveragePct
      FROM fielding_team_season
      GROUP BY season_id
      ORDER BY season_id ASC
    `).all();

    res.json({
      window: windowParam,
      windowLabel: sf.label,
      playerLeaders,
      franchiseRankings,
      historicalStandards,
    });
  } catch (err) {
    console.error("Fielding leaderboard error:", err);
    res.status(500).json({ error: "fielding_leaderboard_error" });
  }
});

// -----------------------------------------------------------------------------
// GET /api/fielding/player/:key
// -----------------------------------------------------------------------------
router.get("/fielding/player/:key", async (req: Request, res: Response) => {
  try {
    const db = getSqliteClient();
    const key = decodeURIComponent(String(req.params.key ?? "")).trim();
    let player: { player_id: number; name: string; role: string | null } | undefined;

    if (/^\d+$/.test(key)) {
      player = db.prepare("SELECT player_id, name, role FROM players WHERE player_id = ?").get(Number(key)) as any;
    } else {
      const slugNorm = key.toLowerCase().replace(/-/g, " ");
      player = db.prepare("SELECT player_id, name, role FROM players WHERE LOWER(name) = ? OR LOWER(REPLACE(name, ' ', '-')) = ? LIMIT 1").get(slugNorm, key.toLowerCase()) as any;
    }

    if (!player) {
      res.status(404).json({ error: "player_not_found" });
      return;
    }

    // Match-level filters. With none set the prebuilt season table answers, exactly as before. With any set, the same
    // definitions as scripts/build-fielding-warehouse.ts are re-aggregated from the event table.
    const q = req.query;
    const yr = (v: unknown) => { const n = parseInt(String(v ?? ""), 10); return Number.isFinite(n) ? n : null; };
    const fFrom = yr(q.from), fTo = yr(q.to);
    const fInn = q.innings === "1" || q.innings === "2" ? Number(q.innings) : null;
    const fPhase = q.phase === "powerplay" || q.phase === "middle" || q.phase === "death" ? String(q.phase) : null;
    // Cricsheet labels IPL 2008 and 2010 as "2007/08" and "2009/10"; a plain CAST would read them as 2007 and 2009.
    const SEASON_YEAR = "CAST(CASE m.season_id WHEN '2007/08' THEN '2008' WHEN '2009/10' THEN '2010' ELSE m.season_id END AS INTEGER)";
    const fOpp = q.opponent ? String(q.opponent) : null, fVenue = q.venue ? String(q.venue) : null;
    if (fFrom != null || fTo != null || fInn != null || fPhase != null || fOpp || fVenue) {
      const where: string[] = ["fe.fielder_id = ?"]; const args: any[] = [player.player_id];
      if (fFrom != null) { where.push(`${SEASON_YEAR} >= ?`); args.push(fFrom); }
      if (fTo != null) { where.push(`${SEASON_YEAR} <= ?`); args.push(fTo); }
      if (fInn != null) { where.push("i.innings_number = ?"); args.push(fInn); }
      if (fPhase) { where.push("fe.phase = ?"); args.push(fPhase); }
      if (fOpp) { const ids = (await resolveTeamIdsFor(fOpp)).map(Number).filter(Number.isFinite); where.push(ids.length ? `fe.batting_team_id IN (${ids.join(",")})` : "1 = 0"); }
      if (fVenue) {
        const wanted = normalizeVenueName(fVenue).toLowerCase();
        const vids = (db.prepare("SELECT venue_id, name FROM venues").all() as any[]).filter((v) => normalizeVenueName(String(v.name ?? "")).toLowerCase() === wanted).map((v) => Number(v.venue_id));
        where.push(vids.length ? `m.venue_id IN (${vids.join(",")})` : "1 = 0");
      }
      const base = "FROM fielding_events fe JOIN matches m ON m.match_id = fe.match_id LEFT JOIN innings i ON i.innings_id = fe.innings_id JOIN teams t ON t.team_id = fe.fielding_team_id WHERE " + where.join(" AND ");
      const CATCH = "fe.sub_classification IN ('successful_catch', 'relay_catch')", DROP = "fe.sub_classification IN ('dropped_catch', 'drop_resulting_in_six')";
      const PRESS = "(fe.pressure_state IN ('High', 'Clutch', 'Playoff') OR fe.over_num >= 16)";
      const cols = `COUNT(DISTINCT fe.match_id) AS matches,
        SUM(CASE WHEN ${CATCH} THEN 1 ELSE 0 END) AS catches,
        SUM(CASE WHEN ${DROP} THEN 1 ELSE 0 END) AS droppedCatches,
        SUM(CASE WHEN fe.sub_classification = 'successful_run_out' THEN 1 ELSE 0 END) AS runOuts,
        SUM(CASE WHEN fe.sub_classification IN ('clear_missed_chance', 'possible_missed_chance') THEN 1 ELSE 0 END) AS missedRunOuts,
        SUM(CASE WHEN fe.sub_classification = 'stumping' THEN 1 ELSE 0 END) AS stumpings,
        SUM(CASE WHEN fe.sub_classification = 'missed_stumping' THEN 1 ELSE 0 END) AS missedStumpings,
        SUM(CASE WHEN fe.sub_classification = 'handling_error' THEN 1 ELSE 0 END) AS keeperErrors,
        SUM(CASE WHEN fe.sub_classification = 'clean_stop' THEN 1 ELSE 0 END) AS groundSaves,
        SUM(CASE WHEN fe.sub_classification = 'boundary_save' THEN 1 ELSE 0 END) AS boundarySaves,
        SUM(CASE WHEN fe.sub_classification IN ('misfield', 'fumble') THEN 1 ELSE 0 END) AS misfields,
        SUM(CASE WHEN fe.sub_classification IN ('overthrow', 'inaccurate_throw', 'relay_error') THEN 1 ELSE 0 END) AS throwingErrors,
        SUM(CASE WHEN fe.sub_classification = 'direct_hit' THEN 1 ELSE 0 END) AS directHits,
        SUM(CASE WHEN fe.is_save = 1 AND ${PRESS} THEN 1 ELSE 0 END) AS pressureSaves,
        SUM(CASE WHEN fe.is_error = 1 AND ${PRESS} THEN 1 ELSE 0 END) AS pressureErrors,
        SUM(COALESCE(fe.direct_runs_saved, 0)) AS directRunsSaved,
        SUM(COALESCE(fe.direct_run_cost, 0)) AS directRunsConceded,
        ROUND((SUM(COALESCE(fe.direct_runs_saved, 0)) - SUM(COALESCE(fe.direct_run_cost, 0)))
          + SUM(CASE WHEN ${CATCH} THEN 1 ELSE 0 END) * 1.5 - SUM(CASE WHEN ${DROP} THEN 1 ELSE 0 END) * 6.5
          + SUM(CASE WHEN fe.sub_classification = 'successful_run_out' THEN 1 ELSE 0 END) * 4.0
          + SUM(CASE WHEN fe.sub_classification = 'stumping' THEN 1 ELSE 0 END) * 3.5, 2) AS fraaDirect`;
      const fCareer = db.prepare(`SELECT ${cols} ${base}`).get(...args) as Record<string, number | null>;
      const fSeasons = (db.prepare(`SELECT fe.season_id AS seasonId, t.short_name AS rawCode, ${cols} ${base} GROUP BY fe.season_id, fe.fielding_team_id ORDER BY fe.season_id ASC`).all(...args) as any[])
        .map((r) => ({ ...r, teamCode: normalizeDisplayCode(r.rawCode) }));
      const fFranchise = (db.prepare(`SELECT t.short_name AS rawCode, t.name AS teamName, t.color, ${cols} ${base} GROUP BY t.team_id, t.short_name, t.name, t.color ORDER BY matches DESC`).all(...args) as any[])
        .map((r) => ({ ...r, teamCode: normalizeDisplayCode(r.rawCode) }));
      const fPositions = db.prepare(`SELECT COALESCE(fe.fielding_position, 'Unspecified') AS position, COUNT(*) AS events,
          SUM(CASE WHEN fe.is_save = 1 THEN 1 ELSE 0 END) AS saves, SUM(CASE WHEN fe.is_error = 1 THEN 1 ELSE 0 END) AS errors
        ${base} GROUP BY COALESCE(fe.fielding_position, 'Unspecified') ORDER BY events DESC`).all(...args) as any[];
      const fRecent = db.prepare(`SELECT fe.match_id AS matchId, m.date, m.season_id AS seasonId,
          SUM(CASE WHEN ${CATCH} THEN 1 ELSE 0 END) AS catches,
          SUM(CASE WHEN fe.sub_classification = 'successful_run_out' THEN 1 ELSE 0 END) AS runOuts,
          SUM(CASE WHEN fe.sub_classification = 'stumping' THEN 1 ELSE 0 END) AS stumpings,
          SUM(CASE WHEN fe.is_save = 1 THEN 1 ELSE 0 END) AS saves, SUM(CASE WHEN fe.is_error = 1 THEN 1 ELSE 0 END) AS errors
        ${base} GROUP BY fe.match_id, m.date, m.season_id ORDER BY m.date DESC LIMIT 20`).all(...args) as any[];
      const sumR = (n: number) => fRecent.slice(0, n).reduce((a, m) => ({ matches: a.matches + 1, catches: a.catches + Number(m.catches ?? 0), runOuts: a.runOuts + Number(m.runOuts ?? 0), stumpings: a.stumpings + Number(m.stumpings ?? 0), saves: a.saves + Number(m.saves ?? 0), errors: a.errors + Number(m.errors ?? 0) }), { matches: 0, catches: 0, runOuts: 0, stumpings: 0, saves: 0, errors: 0 });
      const fm = Number(fCareer?.matches ?? 0), fc = Number(fCareer?.catches ?? 0), fd = Number(fCareer?.droppedCatches ?? 0);
      const fCls: string[] = [];
      if (fm >= 5) {
        if (fc >= 20 && fd <= fc * 0.12) fCls.push("Reliable Catcher");
        if (Number(fCareer?.boundarySaves ?? 0) >= 4) fCls.push("Elite Boundary Fielder");
        if (Number(fCareer?.runOuts ?? 0) >= 4 || Number(fCareer?.directHits ?? 0) >= 3) fCls.push("Strong Throwing-Arm");
        if (Number(fCareer?.stumpings ?? 0) >= 5) fCls.push("Wicketkeeping Specialist");
        if (fPositions.some((p) => p.position === "Inner Circle" && p.saves >= 10)) fCls.push("Inner-Circle Specialist");
      }
      res.json({ player, filtered: true, career: fCareer, recent: { last5: sumR(5), last10: sumR(10), last20: sumR(20) }, positions: fPositions, seasonEvolution: fSeasons, franchiseComparison: fFranchise, classifications: fCls });
      return;
    }

    const career = db.prepare(`
      SELECT
        SUM(matches) AS matches,
        SUM(catches) AS catches,
        SUM(dropped_catches) AS droppedCatches,
        SUM(run_outs) AS runOuts,
        SUM(missed_run_outs) AS missedRunOuts,
        SUM(stumpings) AS stumpings,
        SUM(missed_stumpings) AS missedStumpings,
        SUM(keeper_errors) AS keeperErrors,
        SUM(ground_saves) AS groundSaves,
        SUM(boundary_saves) AS boundarySaves,
        SUM(misfields) AS misfields,
        SUM(throwing_errors) AS throwingErrors,
        SUM(direct_hits) AS directHits,
        SUM(pressure_saves) AS pressureSaves,
        SUM(pressure_errors) AS pressureErrors,
        SUM(COALESCE(direct_runs_saved, 0)) AS directRunsSaved,
        SUM(COALESCE(direct_runs_conceded, 0)) AS directRunsConceded,
        ROUND(SUM(COALESCE(fraa_direct, 0)), 2) AS fraaDirect
      FROM fielding_player_season
      WHERE player_id = ?
    `).get(player.player_id) as Record<string, number | null>;

    const seasonEvolution = db.prepare(`
      SELECT
        fps.season_id AS seasonId,
        t.short_name AS rawCode,
        fps.matches,
        fps.catches,
        fps.dropped_catches AS droppedCatches,
        fps.run_outs AS runOuts,
        fps.stumpings,
        fps.boundary_saves AS boundarySaves,
        fps.misfields,
        fps.throwing_errors AS throwingErrors,
        fps.direct_hits AS directHits,
        fps.pressure_saves AS pressureSaves,
        fps.pressure_errors AS pressureErrors,
        fps.fraa_direct AS fraaDirect
      FROM fielding_player_season fps
      JOIN teams t ON t.team_id = fps.team_id
      WHERE fps.player_id = ?
      ORDER BY fps.season_id ASC
    `).all(player.player_id).map((r: any) => ({ ...r, teamCode: normalizeDisplayCode(r.rawCode) }));

    const franchiseComparison = db.prepare(`
      SELECT
        t.short_name AS rawCode,
        t.name AS teamName,
        t.color,
        SUM(fps.matches) AS matches,
        SUM(fps.catches) AS catches,
        SUM(fps.dropped_catches) AS droppedCatches,
        SUM(fps.run_outs) AS runOuts,
        SUM(fps.stumpings) AS stumpings,
        SUM(fps.boundary_saves) AS boundarySaves,
        SUM(fps.misfields) AS misfields,
        ROUND(SUM(COALESCE(fps.fraa_direct, 0)), 2) AS fraaDirect
      FROM fielding_player_season fps
      JOIN teams t ON t.team_id = fps.team_id
      WHERE fps.player_id = ?
      GROUP BY t.team_id, t.short_name, t.name, t.color
      ORDER BY matches DESC
    `).all(player.player_id).map((r: any) => ({ ...r, teamCode: normalizeDisplayCode(r.rawCode) }));

    const positions = db.prepare(`
      SELECT
        COALESCE(fielding_position, 'Unspecified') AS position,
        COUNT(*) AS events,
        SUM(CASE WHEN is_save = 1 THEN 1 ELSE 0 END) AS saves,
        SUM(CASE WHEN is_error = 1 THEN 1 ELSE 0 END) AS errors
      FROM fielding_events
      WHERE fielder_id = ?
      GROUP BY COALESCE(fielding_position, 'Unspecified')
      ORDER BY events DESC
    `).all(player.player_id);

    const recentMatches = db.prepare(`
      SELECT
        fe.match_id AS matchId,
        m.date,
        m.season_id AS seasonId,
        SUM(CASE WHEN fe.sub_classification IN ('successful_catch', 'relay_catch') THEN 1 ELSE 0 END) AS catches,
        SUM(CASE WHEN fe.sub_classification = 'successful_run_out' THEN 1 ELSE 0 END) AS runOuts,
        SUM(CASE WHEN fe.sub_classification = 'stumping' THEN 1 ELSE 0 END) AS stumpings,
        SUM(CASE WHEN fe.is_save = 1 THEN 1 ELSE 0 END) AS saves,
        SUM(CASE WHEN fe.is_error = 1 THEN 1 ELSE 0 END) AS errors
      FROM fielding_events fe
      JOIN matches m ON m.match_id = fe.match_id
      WHERE fe.fielder_id = ?
      GROUP BY fe.match_id, m.date, m.season_id
      ORDER BY m.date DESC
      LIMIT 20
    `).all(player.player_id) as Array<Record<string, any>>;

    const sumRecent = (n: number) => recentMatches.slice(0, n).reduce(
      (acc, m) => ({
        matches: acc.matches + 1,
        catches: acc.catches + Number(m.catches ?? 0),
        runOuts: acc.runOuts + Number(m.runOuts ?? 0),
        stumpings: acc.stumpings + Number(m.stumpings ?? 0),
        saves: acc.saves + Number(m.saves ?? 0),
        errors: acc.errors + Number(m.errors ?? 0),
      }),
      { matches: 0, catches: 0, runOuts: 0, stumpings: 0, saves: 0, errors: 0 },
    );

    // Evidence-based Scout Lab classifications
    const totalCatches = Number(career?.catches ?? 0);
    const totalDrops = Number(career?.droppedCatches ?? 0);
    const totalBoundarySaves = Number(career?.boundarySaves ?? 0);
    const totalStumpings = Number(career?.stumpings ?? 0);
    const totalRunOuts = Number(career?.runOuts ?? 0);
    const totalDirectHits = Number(career?.directHits ?? 0);
    const totalMatches = Number(career?.matches ?? 0);
    const classifications: string[] = [];

    if (totalMatches >= 5) {
      if (totalCatches >= 20 && totalDrops <= totalCatches * 0.12) classifications.push("Reliable Catcher");
      if (totalBoundarySaves >= 4) classifications.push("Elite Boundary Fielder");
      if (totalRunOuts >= 4 || totalDirectHits >= 3) classifications.push("Strong Throwing-Arm");
      if (totalStumpings >= 5) classifications.push("Wicketkeeping Specialist");
      if (positions.some((p: any) => p.position === "Inner Circle" && p.saves >= 10)) classifications.push("Inner-Circle Specialist");
    }

    res.json({
      player,
      career,
      recent: {
        last5: sumRecent(5),
        last10: sumRecent(10),
        last20: sumRecent(20),
      },
      positions,
      seasonEvolution,
      franchiseComparison,
      classifications,
    });
  } catch (err) {
    console.error("Fielding player error:", err);
    res.status(500).json({ error: "fielding_player_error" });
  }
});

// -----------------------------------------------------------------------------
// GET /api/fielding/pressure
// -----------------------------------------------------------------------------
router.get("/fielding/pressure", (req: Request, res: Response) => {
  try {
    const db = getSqliteClient();
    const windowParam = typeof req.query.season === "string" ? req.query.season : "2024_2026";
    const sf = seasonFilterClause(windowParam);
    const limit = Math.min(50, Math.max(5, Number(req.query.limit ?? 20)));

    const dropImpacts = db.prepare(`
      SELECT
        fim.impact_id AS impactId,
        fim.match_id AS matchId,
        fim.season_id AS seasonId,
        fim.batter_score_when_dropped AS batterScoreWhenDropped,
        fim.subsequent_runs AS subsequentRuns,
        fim.subsequent_boundaries AS subsequentBoundaries,
        fim.partnership_impact AS partnershipImpact,
        fim.expected_wicket_value AS expectedWicketValue,
        fim.win_prob_after_drop AS winProbAfterDrop,
        fim.win_prob_if_caught AS winProbIfCaught,
        fim.counterfactual_wp_diff AS counterfactualWpDiff,
        fim.estimated_catch_prob AS estimatedCatchProb,
        fim.difficulty_adjusted_cost AS difficultyAdjustedCost,
        fe.over_num AS overNum,
        fe.ball_num AS ballNum,
        fe.phase,
        fe.pressure_state AS pressureState,
        fe.sub_classification AS subClassification,
        fe.commentary_excerpt AS commentaryExcerpt,
        COALESCE(fp.name, fe.fielder_name_raw, 'Unattributed') AS fielderName,
        COALESCE(bp.name, 'Unknown') AS batterName,
        COALESCE(ft.short_name, 'TEAM') AS fieldingTeamRaw,
        COALESCE(bt.short_name, 'OPP') AS battingTeamRaw
      FROM fielding_impact_models fim
      JOIN fielding_events fe ON fe.event_id = fim.event_id
      LEFT JOIN players fp ON fp.player_id = fim.fielder_id
      LEFT JOIN players bp ON bp.player_id = fim.batter_id
      LEFT JOIN teams ft ON ft.team_id = fim.fielding_team_id
      LEFT JOIN teams bt ON bt.team_id = fe.batting_team_id
      WHERE fim.${sf.sql}
      ORDER BY fim.counterfactual_wp_diff DESC, fim.subsequent_runs DESC
      LIMIT ?
    `).all(...sf.params, limit).map((r: any) => ({
      ...r,
      fieldingTeam: normalizeDisplayCode(r.fieldingTeamRaw),
      battingTeam: normalizeDisplayCode(r.battingTeamRaw),
      ballLabel: `${r.overNum}.${r.ballNum}`,
    }));

    const pressureInterventions = db.prepare(`
      SELECT
        fe.event_id AS eventId,
        fe.match_id AS matchId,
        fe.season_id AS seasonId,
        fe.over_num AS overNum,
        fe.ball_num AS ballNum,
        fe.phase,
        fe.pressure_state AS pressureState,
        fe.primary_category AS primaryCategory,
        fe.sub_classification AS subClassification,
        fe.outcome,
        fe.is_save AS isSave,
        fe.is_error AS isError,
        fe.direct_run_cost AS directRunCost,
        fe.direct_runs_saved AS directRunsSaved,
        fe.commentary_excerpt AS commentaryExcerpt,
        COALESCE(fp.name, fe.fielder_name_raw, 'Unattributed') AS fielderName,
        COALESCE(ft.short_name, 'TEAM') AS fieldingTeamRaw
      FROM fielding_events fe
      LEFT JOIN players fp ON fp.player_id = fe.fielder_id
      LEFT JOIN teams ft ON ft.team_id = fe.fielding_team_id
      WHERE fe.${sf.sql}
        AND (fe.pressure_state IN ('High', 'Clutch', 'Playoff') OR fe.over_num >= 16)
      ORDER BY fe.season_id DESC, fe.event_id DESC
      LIMIT 30
    `).all(...sf.params).map((r: any) => ({
      ...r,
      fieldingTeam: normalizeDisplayCode(r.fieldingTeamRaw),
      ballLabel: `${r.overNum}.${r.ballNum}`,
    }));

    res.json({
      window: windowParam,
      windowLabel: sf.label,
      dropImpacts,
      pressureInterventions,
    });
  } catch (err) {
    console.error("Fielding pressure error:", err);
    res.status(500).json({ error: "fielding_pressure_error" });
  }
});

// -----------------------------------------------------------------------------
// GET /api/fielding/season-impact?season=2026[&team=SRH]
// Actual vs fielding-adjusted NRR and position, league stage only. A scenario, not an official table.
// With team, only that franchise's errors are removed; without, every franchise's are.
// -----------------------------------------------------------------------------
const POINTS_TABLES = pointsTablesJson as Record<string, OfficialRow[]>;
const PLAYOFF_IDS = new Set(Object.keys(matchStagesJson as Record<string, string>));

router.get("/fielding/season-impact", (req: Request, res: Response) => {
  try {
    const season = typeof req.query.season === "string" ? req.query.season : "2026";
    const official = POINTS_TABLES[season];
    if (!official) {
      res.status(404).json({ error: "season_not_found", seasons: Object.keys(POINTS_TABLES) });
      return;
    }
    const code = typeof req.query.team === "string" ? req.query.team.trim().toUpperCase() : "";
    // Codes changed over time (KXIP→PBKS, DD→DC), so resolve the franchise name from the latest table first.
    const latest = POINTS_TABLES[Object.keys(POINTS_TABLES).sort().at(-1)!];
    const franchise = latest.find((r) => r.teamCode === code)?.team ?? code;
    const onlyTeam = code ? official.find((r) => r.team === franchise)?.team : undefined;
    if (code && !onlyTeam) {
      res.status(404).json({ error: "team_not_in_season", teamCode: code, season });
      return;
    }
    const cacheKey = `season-impact:${season}:${onlyTeam ?? "all"}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.json(cached);
      return;
    }
    const payload = { ...computeSeasonImpact({ ...loadSeasonInputs(getSqliteClient(), season, official, PLAYOFF_IDS), onlyTeam }), seasons: Object.keys(POINTS_TABLES) };
    setCached(cacheKey, payload, res);
    res.json(payload);
  } catch (err) {
    console.error("Fielding season impact error:", err);
    res.status(500).json({ error: "fielding_season_impact_error" });
  }
});

// -----------------------------------------------------------------------------
// GET /api/fielding/match/:matchId
// -----------------------------------------------------------------------------
router.get("/fielding/match/:matchId", (req: Request, res: Response) => {
  try {
    const db = getSqliteClient();
    const matchId = String(req.params.matchId ?? "");
    const coverage = db.prepare("SELECT * FROM fielding_coverage WHERE match_id = ?").get(matchId) ?? null;
    const events = db.prepare(`
      SELECT
        fe.*,
        COALESCE(fp.name, fe.fielder_name_raw, 'Unattributed') AS fielderName,
        COALESCE(bp.name, 'Unknown') AS batterName,
        COALESCE(ft.short_name, 'TEAM') AS fieldingTeamRaw
      FROM fielding_events fe
      LEFT JOIN players fp ON fp.player_id = fe.fielder_id
      LEFT JOIN players bp ON bp.player_id = fe.batter_id
      LEFT JOIN teams ft ON ft.team_id = fe.fielding_team_id
      WHERE fe.match_id = ?
      ORDER BY fe.innings_id ASC, fe.over_num ASC, fe.ball_num ASC
    `).all(matchId).map((r: any) => ({
      ...r,
      fieldingTeam: normalizeDisplayCode(r.fieldingTeamRaw),
      tags: JSON.parse(r.tags_json || "[]"),
    }));
    res.json({ matchId, coverage, events });
  } catch (err) {
    console.error("Fielding match error:", err);
    res.status(500).json({ error: "fielding_match_error" });
  }
});

export default router;
