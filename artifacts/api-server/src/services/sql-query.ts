// Read-only SQL over the IPL slice of the warehouse, for the analyst's `sql_query` tool.
// The model writes the SQL; this file decides whether it may run, runs it with a row cap and a time cap,
// and returns the rows with the SQL that produced them so every number can be checked.
import { Worker } from "node:worker_threads";
import { getLeagueDbPath } from "./league-db";

const ALLOWED_TABLES = new Set(["matches", "innings", "deliveries", "players", "teams", "venues", "seasons", "v_batting", "v_bowling", "agg_batting", "agg_bowling", "agg_fielding", "wickets"]);
const MAX_ROWS = 50;
const TIMEOUT_MS = 8_000;

/** Short schema the model sees; IPL is competition_id = 1. */
export const SQL_SCHEMA = `SQLite, read-only, IPL only: always filter competition_id = 1.
matches(match_id, competition_id, season_label, start_date, team1_id, team2_id, venue_id, stage, toss_winner_id, toss_decision, winner_id, win_by_runs, win_by_wickets, player_of_match)
innings(match_id, innings_no, batting_team_id, bowling_team_id, super_over, target_runs)
deliveries(match_id, innings_no, over_no, seq, batter, non_striker, bowler, runs_batter, runs_extras, runs_total, wides, noballs)  -- over_no is 0-based; batter/bowler are players.player_key
wickets(match_id, innings_no, ...)
players(player_key, name, unique_name); teams(team_id, competition_id, name); venues(venue_id, name, city); seasons(competition_id, season_label, season_year)
v_batting(player_key, competition_id, season_label, phase, matches, innings, balls_faced, runs, fours, sixes, dots, dismissals, unique_name, strike_rate, average)  -- phase 'all' = whole season
v_bowling(player_key, competition_id, season_label, phase, matches, innings, legal_balls, runs_conceded, wickets, dots, unique_name, economy, average, strike_rate)
Prefer v_batting / v_bowling (phase = 'all') for season and career totals; use deliveries only for ball-level questions.`;

const BANNED = /\b(attach|detach|pragma|insert|update|delete|drop|alter|create|replace|vacuum|reindex|load_extension|readfile|writefile)\b/i;

/** Returns an error message, or null when the SQL may run. */
export function checkSql(sql: string): string | null {
  const s = sql.trim().replace(/;+\s*$/, "");
  if (!s || s.length > 2000) return "SQL must be between 1 and 2000 characters.";
  if (/;/.test(s)) return "Only one statement is allowed.";
  if (/--|\/\*/.test(s)) return "Comments are not allowed.";
  if (!/^(select|with)\b/i.test(s)) return "Only SELECT queries are allowed.";
  if (BANNED.test(s)) return "That statement is not allowed.";
  if (!/\bcompetition_id\s*(=\s*1\b|in\s*\(\s*1\s*\))/i.test(s)) return "Filter to the IPL with competition_id = 1.";
  const ctes = new Set([...s.matchAll(/\b([a-z_][a-z0-9_]*)\s+as\s*\(/gi)].map((m) => m[1].toLowerCase()));
  for (const m of s.matchAll(/\b(?:from|join)\s+([a-z_][a-z0-9_]*)/gi)) {
    const t = m[1].toLowerCase();
    if (!ALLOWED_TABLES.has(t) && !ctes.has(t)) return `Table "${t}" is not available. Use: ${[...ALLOWED_TABLES].join(", ")}.`;
  }
  return null;
}

const WORKER = `
const { workerData, parentPort } = require("node:worker_threads");
const { DatabaseSync } = require("node:sqlite");
try {
  const db = new DatabaseSync(workerData.path, { readOnly: true });
  db.exec("PRAGMA query_only = ON; PRAGMA temp_store = MEMORY;");
  const rows = db.prepare("SELECT * FROM (" + workerData.sql + ") LIMIT " + workerData.limit).all();
  parentPort.postMessage({ rows: rows.map((r) => ({ ...r })) });
} catch (e) { parentPort.postMessage({ error: String(e && e.message || e) }); }
`;

export type SqlResult = { sql: string; columns: string[]; rows: Record<string, unknown>[]; truncated: boolean } | { sql: string; error: string };

export function runSql(raw: string): Promise<SqlResult> {
  const sql = raw.trim().replace(/;+\s*$/, "");
  const problem = checkSql(sql);
  if (problem) return Promise.resolve({ sql, error: problem });
  return new Promise((resolve) => {
    const worker = new Worker(WORKER, { eval: true, workerData: { path: getLeagueDbPath(), sql, limit: MAX_ROWS + 1 } });
    const timer = setTimeout(() => { void worker.terminate(); resolve({ sql, error: "The query took too long. Narrow it by season, team or player." }); }, TIMEOUT_MS);
    worker.once("message", (m: { rows?: Record<string, unknown>[]; error?: string }) => {
      clearTimeout(timer); void worker.terminate();
      if (m.error || !m.rows) return resolve({ sql, error: m.error ?? "Query failed." });
      const rows = m.rows.slice(0, MAX_ROWS);
      resolve({ sql, columns: Object.keys(rows[0] ?? {}), rows, truncated: m.rows.length > MAX_ROWS });
    });
    worker.once("error", (e: Error) => { clearTimeout(timer); resolve({ sql, error: e.message }); });
  });
}
