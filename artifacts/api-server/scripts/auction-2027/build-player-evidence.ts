// Usage: node --import tsx scripts/auction-2027/build-player-evidence.ts
// Reads data/auction-2027/registry.json and the global T20 warehouse (CRICFIELD_SCOUT_DB_PATH or lib/cricket-data/global/warehouse/global.db).
// Writes data/auction-2027/player-evidence.json: the raw batting evidence the classification needs and the registry does not carry —
// exact batting positions, strike rate / dot / boundary rates against pace and spin, and competitions played (cross-format).
// Same window as the registry's role DNA: the 36 months to the registry cutoff, men's T20, super overs excluded.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const API = path.resolve(import.meta.dirname, "..", "..");
const ROOT = path.resolve(API, "..", "..");
const regFile = path.join(API, "data", "auction-2027", "registry.json");
const reg = JSON.parse(fs.readFileSync(regFile, "utf8")) as { version: string; cutoff: string; players: { listSrNo: number; displayName: string; identity: { cricsheetId: string | null } }[] };
const dbPath = process.env.CRICFIELD_SCOUT_DB_PATH ?? path.join(ROOT, "lib", "cricket-data", "global", "warehouse", "global.db");
if (!fs.existsSync(dbPath)) throw new Error(`warehouse not found at ${dbPath} (set CRICFIELD_SCOUT_DB_PATH)`);
const db = new DatabaseSync(dbPath, { readOnly: true });
const all = <T>(sql: string, ...a: (string | number)[]) => db.prepare(sql).all(...a) as T[];

const to = reg.cutoff, from = new Date(Date.parse(to) - 1095 * 864e5).toISOString().slice(0, 10);
const BOWLER_TYPE = "LEFT JOIN (SELECT player_key, MAX(normalized) t FROM player_attributes WHERE attribute = 'bowling_style' AND normalized IN ('pace','spin') GROUP BY player_key) bt ON bt.player_key = d.bowler";
const WINDOW = "JOIN matches m ON m.match_id = d.match_id JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0 WHERE m.gender = 'male' AND m.start_date BETWEEN ? AND ? AND d.wides = 0";
const SPLIT = `SELECT COALESCE(bt.t, 'unknown') vs, COUNT(*) balls, SUM(d.runs_batter) runs, SUM(CASE WHEN d.runs_batter = 0 THEN 1 ELSE 0 END) dots,
  SUM(CASE WHEN d.runs_batter = 4 AND COALESCE(d.non_boundary, 0) = 0 THEN 1 ELSE 0 END) fours, SUM(CASE WHEN d.runs_batter = 6 THEN 1 ELSE 0 END) sixes
  FROM deliveries d ${BOWLER_TYPE} ${WINDOW}`;
type Split = { balls: number; runs: number; dots: number; fours: number; sixes: number };
const bySplit = (rows: (Split & { vs: string })[]) => Object.fromEntries(rows.map(({ vs, ...s }) => [vs, s])) as Record<string, Split>;

console.log(`window ${from} .. ${to}; computing league baselines…`);
const league = bySplit(all(`${SPLIT} GROUP BY vs`, from, to));

const keyOf = db.prepare("SELECT player_key FROM players WHERE cricsheet_id = ?");
const players = reg.players.map((p) => {
  const id = p.identity.cricsheetId;
  const key = id ? (keyOf.get(id) as { player_key: number } | undefined)?.player_key ?? null : null;
  if (key == null) return { listSrNo: p.listSrNo, key: null };
  const bat = bySplit(all(`${SPLIT} AND d.batter = ? GROUP BY vs`, from, to, key));
  const inns = all<{ pos: number; date: string }>(`SELECT s.position pos, m.start_date date FROM scout_batting_innings s JOIN matches m ON m.match_id = s.match_id
    WHERE s.player_key = ? AND m.gender = 'male' AND m.start_date BETWEEN ? AND ? ORDER BY m.start_date DESC`, key, from, to);
  const pos: Record<string, number> = {};
  for (const r of inns) pos[r.pos] = (pos[r.pos] ?? 0) + 1;
  // Career positions only when the window is empty-ish (comeback players), with the last date so the page can say how old it is.
  const careerPos: Record<string, number> = {};
  let careerLast: string | null = null;
  if (inns.length < 5) for (const r of all<{ pos: number; date: string }>(`SELECT s.position pos, m.start_date date FROM scout_batting_innings s JOIN matches m ON m.match_id = s.match_id
    WHERE s.player_key = ? AND m.gender = 'male' AND m.start_date <= ? ORDER BY m.start_date DESC`, key, to)) { careerPos[r.pos] = (careerPos[r.pos] ?? 0) + 1; careerLast ??= r.date; }
  const comps = (since: string) => Object.fromEntries(all<{ code: string; n: number }>(`SELECT c.code, COUNT(DISTINCT mp.match_id) n FROM match_players mp JOIN matches m ON m.match_id = mp.match_id
    JOIN competitions c ON c.competition_id = m.competition_id WHERE mp.player_key = ? AND m.gender = 'male' AND m.start_date BETWEEN ? AND ? GROUP BY c.code`, key, since, to).map((r) => [r.code, r.n]));
  return { listSrNo: p.listSrNo, key, pos, careerPos, careerLast, recentPos: inns.slice(0, 10).map((r) => r.pos), bat, comps: { window: comps(from), career: comps("1900-01-01") } };
});

const out = { registryVersion: reg.version, window: { from, to }, source: "Cricsheet T20 + T20I warehouse (men), super overs excluded; bowler type from player_attributes (pace/spin)", league, players };
fs.writeFileSync(path.join(API, "data", "auction-2027", "player-evidence.json"), JSON.stringify(out));
console.log(`players ${players.length}, linked ${players.filter((p) => p.key != null).length}, with innings ${players.filter((p) => "pos" in p && Object.keys(p.pos!).length).length}`);
