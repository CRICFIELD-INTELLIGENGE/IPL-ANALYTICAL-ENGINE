// Squad HQ role DNA for the official IPL 2027 squads (retained + traded in) — build step.
//
//   node --import tsx scripts/squad-hq/build-role-dna.ts [--cutoff YYYY-MM-DD]
//
// Reuses the Scout Lab role-DNA method (scripts/auction-2027/build-registry.ts, "Role DNA"):
// 36 months of men's T20 in the warehouse, super overs excluded; phases overs 1-6 / 7-15 / 16-20;
// main job = ≥40% of innings (≥3) or ≥35% of balls bowled; "also" = ≥20% / ≥15%; needs ≥5 innings or ≥60 balls.
// shortcut: thresholds are copied, not imported (build-registry runs on import); move both to one module if either changes.
// Batting hand and bowling style come from player_attributes with their source; missing values stay null.
// Output: artifacts/ipl-analytics/public/data/squad-hq/role-dna-2027.json (read-only inputs, no network).

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { buildOfficialRoom, officialRelease } from "../../src/services/retention/official";
import { readLedger } from "../../src/services/retention/ledger";
import { TEAMS } from "../../src/services/intelligence/schema";

const API = path.resolve(import.meta.dirname, "..", "..");
const ROOT = path.resolve(API, "..", "..");
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const cutoff = arg("--cutoff") ?? new Date().toISOString().slice(0, 10);
const dbPath = process.env.CRICFIELD_SCOUT_DB_PATH ?? path.join(ROOT, "lib", "cricket-data", "global", "warehouse", "global.db");
const out = path.join(ROOT, "artifacts", "ipl-analytics", "public", "data", "squad-hq", "role-dna-2027.json");

const db = new DatabaseSync(dbPath, { readOnly: true });
db.exec("PRAGMA query_only = ON");
const all = <T>(sql: string, ...a: (string | number)[]) => db.prepare(sql).all(...a) as T[];
const one = <T>(sql: string, ...a: (string | number)[]) => db.prepare(sql).get(...a) as T | undefined;

const ROLE_FROM = new Date(Date.parse(cutoff) - 1095 * 86_400_000).toISOString().slice(0, 10);
const PHASE_SQL = "CASE WHEN d.over_no < 6 THEN 0 WHEN d.over_no < 15 THEN 1 ELSE 2 END";
const inWindow = "JOIN matches m ON m.match_id = d.match_id JOIN innings i ON i.match_id = d.match_id AND i.innings_no = d.innings_no AND i.super_over = 0 WHERE m.gender = 'male' AND m.start_date BETWEEN ? AND ?";
const BOWLER_KINDS = "('bowled','caught','caught and bowled','lbw','stumped','hit wicket')";
const BAT_JOBS = ["Top order", "Middle order", "Finisher"] as const;
const BOWL_JOBS = ["New ball", "Middle overs", "Death"] as const;
const r1 = (v: number) => Math.round(v * 10) / 10;

function roleFor(key: number) {
  const bat = all<{ ph: number; runs: number; balls: number }>(`SELECT ${PHASE_SQL} ph, SUM(d.runs_batter) runs, SUM(CASE WHEN d.wides = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${inWindow} AND d.batter = ? GROUP BY ph`, ROLE_FROM, cutoff, key);
  const bowl = all<{ ph: number; runs: number; balls: number }>(`SELECT ${PHASE_SQL} ph, SUM(d.runs_batter + d.wides + d.noballs) runs, SUM(CASE WHEN d.wides = 0 AND d.noballs = 0 THEN 1 ELSE 0 END) balls FROM deliveries d ${inWindow} AND d.bowler = ? GROUP BY ph`, ROLE_FROM, cutoff, key);
  const wkts = all<{ ph: number; n: number }>(`SELECT ${PHASE_SQL} ph, COUNT(*) n FROM deliveries d JOIN wickets w ON w.match_id = d.match_id AND w.innings_no = d.innings_no AND w.over_no = d.over_no AND w.seq = d.seq
      ${inWindow} AND d.bowler = ? AND w.kind IN ${BOWLER_KINDS} GROUP BY ph`, ROLE_FROM, cutoff, key);
  const positions = all<{ pos: number }>(`WITH mine AS (SELECT DISTINCT d.match_id, d.innings_no FROM deliveries d ${inWindow} AND (d.batter = ? OR d.non_striker = ?)),
      firsts AS (SELECT d.match_id, d.innings_no, d.batter p, MIN(d.over_no * 1000 + d.seq) f FROM deliveries d JOIN mine USING (match_id, innings_no) GROUP BY 1, 2, 3
        UNION ALL SELECT d.match_id, d.innings_no, d.non_striker p, MIN(d.over_no * 1000 + d.seq) f FROM deliveries d JOIN mine USING (match_id, innings_no) GROUP BY 1, 2, 3),
      f2 AS (SELECT match_id, innings_no, p, MIN(f) f FROM firsts GROUP BY 1, 2, 3)
    SELECT 1 + (SELECT COUNT(*) FROM f2 b WHERE b.match_id = a.match_id AND b.innings_no = a.innings_no AND b.f < a.f) pos FROM f2 a WHERE a.p = ?`, ROLE_FROM, cutoff, key, key, key);
  const at = <T extends { ph: number }>(rows: T[], ph: number) => rows.find((r) => r.ph === ph);
  const bowling = [0, 1, 2].map((ph) => { const w = at(bowl, ph); return w && w.balls ? { balls: w.balls, economy: r1((6 * w.runs) / w.balls), wickets: at(wkts, ph)?.n ?? 0 } : null; });
  const batBalls = [0, 1, 2].reduce((s, ph) => s + (at(bat, ph)?.balls ?? 0), 0);
  const innings = positions.length;
  const posBucket = [positions.filter((p) => p.pos <= 3).length, positions.filter((p) => p.pos >= 4 && p.pos <= 5).length, positions.filter((p) => p.pos >= 6 && p.pos <= 8).length];
  const opener = positions.filter((p) => p.pos <= 2).length;
  const bowlBalls = bowling.map((b) => b?.balls ?? 0), totalBowl = bowlBalls.reduce((a, b) => a + b, 0);
  const main: string[] = [], also: string[] = [];
  if (innings >= 5) posBucket.forEach((n, i) => { const s = n / innings; if (s >= 0.4 && n >= 3) main.push(BAT_JOBS[i]); else if (s >= 0.2 && n >= 2) also.push(BAT_JOBS[i]); });
  if (totalBowl >= 60) bowlBalls.forEach((n, i) => { const s = n / totalBowl; if (s >= 0.35) main.push(BOWL_JOBS[i]); else if (s >= 0.15) also.push(BOWL_JOBS[i]); });
  // Opening is a subset of "Top order": batted at 1 or 2 in at least 40% of ≥5 innings.
  if (innings >= 5 && opener / innings >= 0.4 && opener >= 3) main.push("Opener");
  return { jobs: { main, also }, innings, batBalls, opened: opener, bowlBalls: totalBowl, bowling };
}

const attr = (key: number, attribute: string) => one<{ value: string; source: string }>(
  "SELECT value, source FROM player_attributes WHERE player_key = ? AND attribute = ? ORDER BY confidence DESC LIMIT 1", key, attribute) ?? null;

const ledger = readLedger().entries;
const players: Record<string, unknown> = {};
let matched = 0, total = 0;
for (const team of TEAMS) {
  for (const p of buildOfficialRoom(team, officialRelease, ledger, null).players) {
    if (p.decision !== "retained" && p.decision !== "traded_in") continue;
    total++;
    const cs = p.canonicalId?.startsWith("cs:") ? p.canonicalId.slice(3) : null;
    const key = cs ? one<{ player_key: number }>("SELECT player_key FROM players WHERE cricsheet_id = ?", cs)?.player_key ?? null : null;
    if (key == null) { players[p.id] = { team, name: p.name, matched: false }; continue; }
    matched++;
    players[p.id] = { team, name: p.name, matched: true, battingHand: attr(key, "batting_hand"), bowlingStyle: attr(key, "bowling_style"), ...roleFor(key) };
  }
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ version: `role-dna-2027.${cutoff}`, window: { from: ROLE_FROM, to: cutoff }, method: "Scout Lab role DNA (36 months men's T20, Cricsheet warehouse)", matched, total, players }));
console.log(`role DNA: ${matched}/${total} squad players matched → ${path.relative(ROOT, out)}`);
