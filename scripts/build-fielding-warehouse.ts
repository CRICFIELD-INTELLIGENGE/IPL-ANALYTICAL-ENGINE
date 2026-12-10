import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { likelyFalseIncident } from "../artifacts/api-server/src/lib/fielding-season-impact.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = process.env.CRICFIELD_DB_PATH
  ? path.resolve(process.env.CRICFIELD_DB_PATH)
  : path.resolve(__dirname, "..", "sqlite.db");

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA busy_timeout = 10000");

// 1. Ensure all 8 fielding warehouse tables exist
db.exec(`
CREATE TABLE IF NOT EXISTS fielding_events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id TEXT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
  innings_id INTEGER NOT NULL REFERENCES innings(innings_id) ON DELETE CASCADE,
  delivery_id INTEGER NOT NULL REFERENCES deliveries(delivery_id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  fielding_team_id INTEGER REFERENCES teams(team_id),
  batting_team_id INTEGER REFERENCES teams(team_id),
  fielder_id INTEGER REFERENCES players(player_id),
  fielder_name_raw TEXT,
  batter_id INTEGER REFERENCES players(player_id),
  bowler_id INTEGER REFERENCES players(player_id),
  over_num INTEGER NOT NULL,
  ball_num INTEGER NOT NULL,
  phase TEXT NOT NULL,
  pressure_state TEXT NOT NULL DEFAULT 'Standard',
  primary_category TEXT NOT NULL,
  sub_classification TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  outcome TEXT NOT NULL,
  is_error INTEGER NOT NULL DEFAULT 0,
  is_save INTEGER NOT NULL DEFAULT 0,
  direct_run_cost INTEGER,
  direct_runs_saved INTEGER,
  fielding_position TEXT,
  source_ref TEXT NOT NULL,
  commentary_excerpt TEXT,
  verification_status TEXT NOT NULL DEFAULT 'commentary_derived',
  confidence REAL NOT NULL DEFAULT 0.75
);
CREATE INDEX IF NOT EXISTS idx_fe_match_innings ON fielding_events(match_id, innings_id);
CREATE INDEX IF NOT EXISTS idx_fe_team_season ON fielding_events(fielding_team_id, season_id);
CREATE INDEX IF NOT EXISTS idx_fe_fielder_season ON fielding_events(fielder_id, season_id);
CREATE INDEX IF NOT EXISTS idx_fe_delivery ON fielding_events(delivery_id);

CREATE TABLE IF NOT EXISTS fielding_opportunities (
  opportunity_id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER REFERENCES fielding_events(event_id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
  delivery_id INTEGER NOT NULL REFERENCES deliveries(delivery_id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  fielding_team_id INTEGER REFERENCES teams(team_id),
  fielder_id INTEGER REFERENCES players(player_id),
  opportunity_type TEXT NOT NULL,
  converted INTEGER NOT NULL,
  difficulty_score REAL,
  expected_conversion_prob REAL,
  source_ref TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fo_team_season ON fielding_opportunities(fielding_team_id, season_id);
CREATE INDEX IF NOT EXISTS idx_fo_fielder ON fielding_opportunities(fielder_id);

CREATE TABLE IF NOT EXISTS fielding_event_participants (
  participant_id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES fielding_events(event_id) ON DELETE CASCADE,
  player_id INTEGER REFERENCES players(player_id),
  player_name_raw TEXT,
  role_in_event TEXT NOT NULL,
  sequence_order INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_fep_event ON fielding_event_participants(event_id);
CREATE INDEX IF NOT EXISTS idx_fep_player ON fielding_event_participants(player_id);

CREATE TABLE IF NOT EXISTS fielding_player_season (
  player_id INTEGER NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  team_id INTEGER NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  matches INTEGER NOT NULL DEFAULT 0,
  catches INTEGER NOT NULL DEFAULT 0,
  dropped_catches INTEGER NOT NULL DEFAULT 0,
  run_outs INTEGER NOT NULL DEFAULT 0,
  missed_run_outs INTEGER NOT NULL DEFAULT 0,
  stumpings INTEGER NOT NULL DEFAULT 0,
  missed_stumpings INTEGER NOT NULL DEFAULT 0,
  keeper_errors INTEGER NOT NULL DEFAULT 0,
  ground_saves INTEGER NOT NULL DEFAULT 0,
  boundary_saves INTEGER NOT NULL DEFAULT 0,
  misfields INTEGER NOT NULL DEFAULT 0,
  throwing_errors INTEGER NOT NULL DEFAULT 0,
  direct_hits INTEGER NOT NULL DEFAULT 0,
  pressure_saves INTEGER NOT NULL DEFAULT 0,
  pressure_errors INTEGER NOT NULL DEFAULT 0,
  direct_runs_saved INTEGER,
  direct_runs_conceded INTEGER,
  fraa_direct REAL,
  cae REAL,
  primary_position TEXT,
  PRIMARY KEY (player_id, season_id, team_id)
);

CREATE TABLE IF NOT EXISTS fielding_team_season (
  team_id INTEGER NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  matches INTEGER NOT NULL DEFAULT 0,
  legal_balls INTEGER NOT NULL DEFAULT 0,
  registered_errors INTEGER NOT NULL DEFAULT 0,
  errors_per_100_balls REAL NOT NULL DEFAULT 0.0,
  direct_extra_runs INTEGER NOT NULL DEFAULT 0,
  direct_runs_saved INTEGER NOT NULL DEFAULT 0,
  catches INTEGER NOT NULL DEFAULT 0,
  dropped_catches INTEGER NOT NULL DEFAULT 0,
  run_outs INTEGER NOT NULL DEFAULT 0,
  clear_missed_run_outs INTEGER NOT NULL DEFAULT 0,
  possible_missed_run_outs INTEGER NOT NULL DEFAULT 0,
  stumpings INTEGER NOT NULL DEFAULT 0,
  missed_stumpings INTEGER NOT NULL DEFAULT 0,
  keeper_errors INTEGER NOT NULL DEFAULT 0,
  ground_misfields INTEGER NOT NULL DEFAULT 0,
  throw_relay_errors INTEGER NOT NULL DEFAULT 0,
  boundary_saves INTEGER NOT NULL DEFAULT 0,
  drops_resulting_in_six INTEGER NOT NULL DEFAULT 0,
  pressure_saves INTEGER NOT NULL DEFAULT 0,
  pressure_errors INTEGER NOT NULL DEFAULT 0,
  phase_errors_json TEXT NOT NULL,
  coverage_pct REAL NOT NULL DEFAULT 0.0,
  PRIMARY KEY (team_id, season_id)
);

CREATE TABLE IF NOT EXISTS fielding_coverage (
  match_id TEXT PRIMARY KEY REFERENCES matches(match_id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  total_deliveries INTEGER NOT NULL DEFAULT 0,
  commentary_deliveries INTEGER NOT NULL DEFAULT 0,
  coverage_pct REAL NOT NULL DEFAULT 0.0,
  has_cricsheet_dismissals INTEGER NOT NULL DEFAULT 1,
  source_quality TEXT NOT NULL DEFAULT 'commentary_partial'
);

CREATE TABLE IF NOT EXISTS fielding_benchmarks (
  benchmark_id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_code TEXT NOT NULL,
  season_id TEXT NOT NULL,
  source TEXT NOT NULL,
  registered_errors INTEGER,
  errors_per_100_balls REAL,
  direct_extra_runs INTEGER,
  dropped_catches INTEGER,
  clear_missed_run_outs INTEGER,
  ground_misfields INTEGER,
  throw_relay_errors INTEGER,
  keeper_handling_errors INTEGER,
  notes TEXT,
  UNIQUE (team_code, season_id, source)
);

CREATE TABLE IF NOT EXISTS fielding_impact_models (
  impact_id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES fielding_events(event_id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
  delivery_id INTEGER NOT NULL,
  season_id TEXT NOT NULL,
  batter_id INTEGER REFERENCES players(player_id),
  fielder_id INTEGER REFERENCES players(player_id),
  fielding_team_id INTEGER REFERENCES teams(team_id),
  batter_score_when_dropped INTEGER,
  subsequent_runs INTEGER,
  subsequent_boundaries INTEGER,
  partnership_impact INTEGER,
  expected_wicket_value REAL,
  win_prob_after_drop REAL,
  win_prob_if_caught REAL,
  counterfactual_wp_diff REAL,
  estimated_catch_prob REAL,
  difficulty_adjusted_cost REAL,
  fraa_direct REAL,
  model_version TEXT NOT NULL DEFAULT 'v1.0-counterfactual'
);
CREATE INDEX IF NOT EXISTS idx_fim_event ON fielding_impact_models(event_id);
CREATE INDEX IF NOT EXISTS idx_fim_match ON fielding_impact_models(match_id);
CREATE INDEX IF NOT EXISTS idx_fim_season ON fielding_impact_models(season_id);
`);

console.log("Clearing previous fielding warehouse rows...");
db.exec(`
DELETE FROM fielding_impact_models;
DELETE FROM fielding_event_participants;
DELETE FROM fielding_opportunities;
DELETE FROM fielding_events;
DELETE FROM fielding_player_season;
DELETE FROM fielding_team_season;
DELETE FROM fielding_coverage;
DELETE FROM fielding_benchmarks;
`);

// Helper: phase normalization
function normalizePhase(overNum: number, phaseCol?: string | null): "powerplay" | "middle" | "death" {
  if (phaseCol === "powerplay" || phaseCol === "middle" || phaseCol === "death") return phaseCol;
  if (overNum < 6) return "powerplay";
  if (overNum < 15) return "middle";
  return "death";
}

function isHighPressure(pressureState: string | null, overNum: number): boolean {
  if (pressureState === "High" || pressureState === "Clutch" || pressureState === "Playoff") return true;
  return overNum >= 16;
}

// Build player lookup maps
interface PlayerRow { player_id: number; name: string; role: string | null }
const allPlayers = db.prepare("SELECT player_id, name, role FROM players").all() as PlayerRow[];
const playerMap = new Map<number, PlayerRow>();
const surnameToPlayers = new Map<string, PlayerRow[]>();
for (const p of allPlayers) {
  playerMap.set(p.player_id, p);
  const parts = p.name.trim().split(/\s+/);
  const surname = parts[parts.length - 1].toLowerCase();
  if (surname.length >= 3) {
    const arr = surnameToPlayers.get(surname) ?? [];
    arr.push(p);
    surnameToPlayers.set(surname, arr);
  }
}

// Build match -> team -> player roster from deliveries (batters + bowlers + dismissal fielders)
const matchTeamRoster = new Map<string, Set<number>>();
console.log("Building match-team player rosters...");
const rosterRows = db.prepare(`
  SELECT d.match_id, i.batting_team_id, i.bowling_team_id, d.batter_id, d.bowler_id, dis.fielder_id
  FROM deliveries d
  JOIN innings i ON i.innings_id = d.innings_id
  LEFT JOIN dismissals dis ON dis.delivery_id = d.delivery_id
`).all() as Array<{
  match_id: string;
  batting_team_id: number;
  bowling_team_id: number;
  batter_id: number | null;
  bowler_id: number | null;
  fielder_id: number | null;
}>;

for (const r of rosterRows) {
  if (r.batter_id && r.batting_team_id) {
    const k = `${r.match_id}:${r.batting_team_id}`;
    let s = matchTeamRoster.get(k);
    if (!s) { s = new Set(); matchTeamRoster.set(k, s); }
    s.add(r.batter_id);
  }
  if (r.bowler_id && r.bowling_team_id) {
    const k = `${r.match_id}:${r.bowling_team_id}`;
    let s = matchTeamRoster.get(k);
    if (!s) { s = new Set(); matchTeamRoster.set(k, s); }
    s.add(r.bowler_id);
  }
  if (r.fielder_id && r.bowling_team_id) {
    const k = `${r.match_id}:${r.bowling_team_id}`;
    let s = matchTeamRoster.get(k);
    if (!s) { s = new Set(); matchTeamRoster.set(k, s); }
    s.add(r.fielder_id);
  }
}

function matchFielderFromCommentary(
  commentary: string,
  matchId: string,
  fieldingTeamId: number | null,
  batterId: number | null,
): { playerId: number | null; rawName: string | null } {
  if (!fieldingTeamId) return { playerId: null, rawName: null };
  const roster = matchTeamRoster.get(`${matchId}:${fieldingTeamId}`);
  if (!roster || roster.size === 0) return { playerId: null, rawName: null };

  const lower = commentary.toLowerCase();
  const candidates: Array<{ playerId: number; name: string; score: number }> = [];

  for (const pid of roster) {
    if (pid === batterId) continue;
    const p = playerMap.get(pid);
    if (!p) continue;
    const fullNameLower = p.name.toLowerCase();
    const parts = fullNameLower.split(/\s+/);
    const surname = parts[parts.length - 1];
    if (lower.includes(fullNameLower)) {
      candidates.push({ playerId: pid, name: p.name, score: 100 });
    } else if (surname.length >= 4 && new RegExp(`\\b${surname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(commentary)) {
      candidates.push({ playerId: pid, name: p.name, score: 50 });
    }
  }
  if (candidates.length === 0) return { playerId: null, rawName: null };
  candidates.sort((a, b) => b.score - a.score);
  return { playerId: candidates[0].playerId, rawName: candidates[0].name };
}

function inferPositionFromZone(zone: string | null, commentary: string): string | null {
  const c = commentary.toLowerCase();
  if (/\bslip\b|\bfirst slip\b|\bsecond slip\b/.test(c)) return "Slips";
  if (/\bkeeper\b|\bwicketkeeper\b|\bbehind the stumps\b/.test(c)) return "Wicketkeeper";
  if (/\blong-on\b|\blong on\b|\blong-off\b|\blong off\b|\bdeep midwicket\b|\bdeep square\b|\bdeep cover\b|\bdeep point\b|\bthird man\b|\bfine leg\b|\bboundary\b|\bropes\b/.test(c)) {
    return "Boundary";
  }
  if (/\bcover\b|\bpoint\b|\bmid-off\b|\bmid off\b|\bmid-on\b|\bmid on\b|\bsquare leg\b|\bshort\b|\bgully\b/.test(c)) {
    return "Inner Circle";
  }
  if (zone) {
    if (/deep|long|fine|third/i.test(zone)) return "Boundary";
    return "Inner Circle";
  }
  return null;
}

// -----------------------------------------------------------------------------
// P0: Extract completed dismissals (catches, caught & bowled, run-outs, stumpings)
// -----------------------------------------------------------------------------
console.log("Extracting P0 dismissals...");
const p0Rows = db.prepare(`
  SELECT
    dis.dismissal_id, dis.delivery_id, dis.kind, dis.fielder_id, dis.player_out_id,
    d.match_id, d.innings_id, d.over_num, d.ball_num, d.batter_id, d.bowler_id,
    d.phase, d.pressure_state,
    i.batting_team_id, i.bowling_team_id,
    m.season_id,
    dc.zone, dc.commentary
  FROM dismissals dis
  JOIN deliveries d ON d.delivery_id = dis.delivery_id
  JOIN innings i ON i.innings_id = d.innings_id
  JOIN matches m ON m.match_id = d.match_id
  LEFT JOIN delivery_commentary dc ON dc.delivery_id = d.delivery_id
  WHERE dis.kind IN ('caught', 'caught and bowled', 'run out', 'stumped')
`).all() as Array<{
  dismissal_id: number;
  delivery_id: number;
  kind: string;
  fielder_id: number | null;
  player_out_id: number | null;
  match_id: string;
  innings_id: number;
  over_num: number;
  ball_num: number;
  batter_id: number | null;
  bowler_id: number | null;
  phase: string | null;
  pressure_state: string | null;
  batting_team_id: number | null;
  bowling_team_id: number | null;
  season_id: string;
  zone: string | null;
  commentary: string | null;
}>;

const insertEventStmt = db.prepare(`
  INSERT INTO fielding_events (
    match_id, innings_id, delivery_id, season_id, fielding_team_id, batting_team_id,
    fielder_id, fielder_name_raw, batter_id, bowler_id, over_num, ball_num,
    phase, pressure_state, primary_category, sub_classification, tags_json,
    outcome, is_error, is_save, direct_run_cost, direct_runs_saved,
    fielding_position, source_ref, commentary_excerpt, verification_status, confidence
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertOppStmt = db.prepare(`
  INSERT INTO fielding_opportunities (
    event_id, match_id, delivery_id, season_id, fielding_team_id, fielder_id,
    opportunity_type, converted, difficulty_score, expected_conversion_prob, source_ref
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertPartStmt = db.prepare(`
  INSERT INTO fielding_event_participants (
    event_id, player_id, player_name_raw, role_in_event, sequence_order
  ) VALUES (?, ?, ?, ?, ?)
`);

const dismissalDeliverySet = new Set<number>();

db.exec("BEGIN");
for (const r of p0Rows) {
  dismissalDeliverySet.add(r.delivery_id);
  const phase = normalizePhase(r.over_num, r.phase);
  const pState = r.pressure_state ?? "Standard";
  const highPressure = isHighPressure(pState, r.over_num);
  const comm = r.commentary ?? "";
  const isRelay = r.kind === "caught" && /\brelay\b|\bparries\b|\bthrows it back\b|\bteam catch\b/i.test(comm);

  let primaryCategory = "Catching";
  let subClassification = "successful_catch";
  let oppType = "catch";
  let fielderId = r.fielder_id;

  if (r.kind === "caught and bowled") {
    fielderId = r.bowler_id;
    subClassification = "successful_catch";
  } else if (r.kind === "run out") {
    primaryCategory = "Run-outs";
    subClassification = "successful_run_out";
    oppType = "run_out";
  } else if (r.kind === "stumped") {
    primaryCategory = "Wicketkeeping";
    subClassification = "stumping";
    oppType = "stumping";
  } else if (isRelay) {
    subClassification = "relay_catch";
  }

  const tags = [`${primaryCategory}:${subClassification}`];
  if (isRelay) tags.push("Catching:catch_assist");
  if (highPressure) tags.push("Pressure fielding:pressure_save");

  const fielderName = fielderId ? (playerMap.get(fielderId)?.name ?? null) : null;
  const pos = r.kind === "stumped" ? "Wicketkeeper" : inferPositionFromZone(r.zone, comm);
  const sourceRef = comm ? "cricsheet+commentary" : "cricsheet_dismissal";

  const res = insertEventStmt.run(
    r.match_id, r.innings_id, r.delivery_id, r.season_id, r.bowling_team_id, r.batting_team_id,
    fielderId, fielderName, r.batter_id, r.bowler_id, r.over_num, r.ball_num,
    phase, pState, primaryCategory, subClassification, JSON.stringify(tags),
    "success", 0, 1, null, null,
    pos, sourceRef, comm ? comm.slice(0, 260) : null, "verified_dismissal", 1.0
  );
  const eventId = Number(res.lastInsertRowid);

  insertOppStmt.run(
    eventId, r.match_id, r.delivery_id, r.season_id, r.bowling_team_id, fielderId,
    oppType, 1, null, null, sourceRef
  );

  if (fielderId) {
    insertPartStmt.run(eventId, fielderId, fielderName, r.kind === "stumped" ? "keeper" : "primary_fielder", 1);
  }
}
db.exec("COMMIT");
console.log(`Inserted ${p0Rows.length} P0 verified dismissal events.`);

// -----------------------------------------------------------------------------
// P1: Commentary-based fielding incident extraction across delivery_commentary
// -----------------------------------------------------------------------------
console.log("Scanning delivery_commentary for P1 fielding incidents...");

const candidateRows = db.prepare(`
  SELECT
    dc.delivery_id, dc.match_id, dc.zone, dc.commentary,
    d.innings_id, d.over_num, d.ball_num, d.batter_id, d.bowler_id,
    d.batter_runs, d.extra_runs, d.total_runs, d.is_bye, d.is_legbye,
    d.phase, d.pressure_state,
    i.batting_team_id, i.bowling_team_id,
    m.season_id
  FROM delivery_commentary dc
  JOIN deliveries d ON d.delivery_id = dc.delivery_id
  JOIN innings i ON i.innings_id = d.innings_id
  JOIN matches m ON m.match_id = d.match_id
  WHERE dc.commentary IS NOT NULL AND length(dc.commentary) > 10
`).all() as Array<{
  delivery_id: number;
  match_id: string;
  zone: string | null;
  commentary: string;
  innings_id: number;
  over_num: number;
  ball_num: number;
  batter_id: number | null;
  bowler_id: number | null;
  batter_runs: number;
  extra_runs: number;
  total_runs: number;
  is_bye: number;
  is_legbye: number;
  phase: string | null;
  pressure_state: string | null;
  batting_team_id: number | null;
  bowling_team_id: number | null;
  season_id: string;
}>;

interface ClassifiedIncident {
  primaryCategory: string;
  subClassification: string;
  tags: string[];
  outcome: "success" | "error" | "neutral";
  isError: boolean;
  isSave: boolean;
  directRunCost: number | null;
  directRunsSaved: number | null;
  oppType: string | null;
  oppConverted: boolean | null;
  confidence: number;
}

const FALSE_DROP_RE = /\b(dropped short|drop short|drops short|falls short|dropped into|dropped it short|run rate dropped|strike rate dropped|average dropped|pace dropped|dropped anchor|dropped down|dropped back|dropped out|dropped from|would have been a drop|could have been caught|earlier drop|that drop earlier)\b/i;
const DROP_CATCH_RE = /\b(dropped|put down|puts down|spilled|spills|shelled|grassed|chance goes begging|tough chance.*put down|sitter.*dropped|catches win matches)\b/i;
// Wider drop vocabulary ("palmed over the rope", "can't hold on", "gets a life"), used only for balls no other rule matched.
// Added 2026-12-10 after all six SRH drop-to-six balls in a published Cricbuzz register were missed; ~27/30 precision on a sample.
const DROP_CATCH_FALLBACK_RE = /\b(?:palm(?:s|ed)? (?:it |the ball )?over|parrie[sd] (?:it )?over|can'?t hold on|cannot hold on|couldn'?t hold on|could not hold on|fail(?:s|ed)? to hold|unable to hold|ma(?:de|kes) a (?:mess|hash) of it at|drops (?:the catch|a catch|a sitter|a dolly|a simple|an easy|a regulation)|drops it!|comes in and drops it|spilt|burst(?:s)? (?:out of|through) (?:his|the) (?:hands|fingers|palms)|(?:goes|went|slips?) through (?:his|the) (?:hands|fingers)|should(?: have|'ve) been (?:a )?(?:caught|taken|catch)|chance (?:missed|goes down|spurned)|(?:missed|spurned|fluffed) (?:a |the )?(?:chance|catch)|grass(?:es|ed)|(?:massive|big|easy|simple|costly|regulation|another) drop\b|gets a life|given a life|another life|puts it down)/i;
const KEEPER_RE = /\b(keeper|wicketkeeper|wicket-keeper|wk|behind the stumps|gloves|stumping)\b/i;
const MISSED_STUMPING_RE = /\b(missed stumping|stumping chance missed|misses a stumping|missed a stumping|stumping missed)\b/i;
const KEEPER_ERROR_RE = /\b(fumbles the collection|keeper fumbles|fails to collect|puts down.*keeper|keeper.*drops|spills.*keeper|through the keeper)\b/i;
const DIRECT_HIT_RE = /\b(direct hit|hits the stumps directly|shatters the stumps)\b/i;
const MISSED_RUNOUT_CLEAR_RE = /\b(run-out chance missed|run out chance missed|missed a run out|missed run out|run out missed|misses the stumps.*run|would have been out.*run|had he hit)\b/i;
const MISSED_RUNOUT_POSSIBLE_RE = /\b(shy at the stumps|misses the direct hit|close call.*run|half-chance.*run)\b/i;
const OVERTHROW_RE = /\b(overthrow|overthrows)\b/i;
const THROW_ERROR_RE = /\b(wayward throw|wild throw|errant throw|inaccurate throw|bad throw|poor throw|erratic throw)\b/i;
const RELAY_ERROR_RE = /\b(relay error|poor relay|fumbles the relay|failed relay|messes up the relay)\b/i;
const COLLISION_RE = /\b(collision|collide|collided|crash into each other)\b/i;
const COMM_ERROR_RE = /\b(both went for it|neither went for it|communication error|mix-up in the field)\b/i;
const MISFIELD_RE = /\b(misfield|misfields|misfielded|lets it through|through his legs|goes under|sloppy fielding)\b/i;
const FUMBLE_RE = /\b(fumble|fumbles|fumbled|bobble|bobbles)\b/i;
const BOUNDARY_SAVE_RE = /\b(saves a boundary|saves two|saves three|saves four|brilliant stop|diving stop|cuts it off|parries it back|pulls it back|prevented a boundary|saves runs)\b/i;
const CLEAN_STOP_RE = /\b(clean stop|sharp stop|good fielding|smart fielding|terrific stop|athletic stop)\b/i;

function classifyCommentary(row: typeof candidateRows[number]): ClassifiedIncident | null {
  const c = row.commentary;
  const phaseHigh = isHighPressure(row.pressure_state, row.over_num);
  const tags: string[] = [];

  // 1. Missed stumping
  if (MISSED_STUMPING_RE.test(c)) {
    tags.push("Wicketkeeping:missed_stumping");
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");
    return {
      primaryCategory: "Wicketkeeping",
      subClassification: "missed_stumping",
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: null,
      directRunsSaved: null,
      oppType: "stumping",
      oppConverted: false,
      confidence: 0.88,
    };
  }

  // 2. Dropped catch (guarding against "dropped short", etc.)
  if (DROP_CATCH_RE.test(c) && !FALSE_DROP_RE.test(c)) return droppedCatch();
  function droppedCatch(): ClassifiedIncident {
    const isSix = row.batter_runs === 6 || /\bover the ropes\b|\bfor six\b|\bparried over\b/i.test(c);
    const isKeeper = KEEPER_RE.test(c);
    tags.push("Catching:dropped_catch");
    if (isSix) tags.push("Boundary fielding:drop_resulting_in_six");
    if (isKeeper) tags.push("Wicketkeeping:handling_error");
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");

    const cost = isSix ? 6 : row.batter_runs >= 4 ? 4 : null;
    return {
      primaryCategory: "Catching",
      subClassification: isSix ? "drop_resulting_in_six" : "dropped_catch",
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: cost,
      directRunsSaved: null,
      oppType: "catch",
      oppConverted: false,
      confidence: 0.85,
    };
  }

  // 3. Clear missed run-out
  if (MISSED_RUNOUT_CLEAR_RE.test(c)) {
    tags.push("Run-outs:clear_missed_chance");
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");
    return {
      primaryCategory: "Run-outs",
      subClassification: "clear_missed_chance",
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: OVERTHROW_RE.test(c) && row.total_runs > 1 ? row.total_runs - 1 : null,
      directRunsSaved: null,
      oppType: "run_out",
      oppConverted: false,
      confidence: 0.82,
    };
  }

  // 4. Possible missed run-out
  if (MISSED_RUNOUT_POSSIBLE_RE.test(c)) {
    tags.push("Run-outs:possible_missed_chance");
    return {
      primaryCategory: "Run-outs",
      subClassification: "possible_missed_chance",
      tags,
      outcome: "neutral",
      isError: false,
      isSave: false,
      directRunCost: null,
      directRunsSaved: null,
      oppType: "run_out",
      oppConverted: false,
      confidence: 0.68,
    };
  }

  // 5. Keeper handling error
  if (KEEPER_ERROR_RE.test(c)) {
    tags.push("Wicketkeeping:handling_error");
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");
    const cost = row.is_bye && row.extra_runs > 0 ? row.extra_runs : null;
    return {
      primaryCategory: "Wicketkeeping",
      subClassification: "handling_error",
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: cost,
      directRunsSaved: null,
      oppType: null,
      oppConverted: null,
      confidence: 0.82,
    };
  }

  // 6. Overthrow / Throwing error / Relay error
  if (OVERTHROW_RE.test(c) || THROW_ERROR_RE.test(c) || RELAY_ERROR_RE.test(c)) {
    const sub = RELAY_ERROR_RE.test(c)
      ? "relay_error"
      : OVERTHROW_RE.test(c)
        ? "overthrow"
        : "inaccurate_throw";
    tags.push(`Throwing:${sub}`);
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");
    const cost = OVERTHROW_RE.test(c) && row.total_runs > 1 ? Math.min(4, row.total_runs - 1) : null;
    return {
      primaryCategory: "Throwing",
      subClassification: sub,
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: cost,
      directRunsSaved: null,
      oppType: null,
      oppConverted: null,
      confidence: 0.80,
    };
  }

  // 7. Fielding coordination errors
  if (COLLISION_RE.test(c) || COMM_ERROR_RE.test(c)) {
    const sub = COLLISION_RE.test(c) ? "collision" : "communication_error";
    tags.push(`Fielding coordination:${sub}`);
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");
    return {
      primaryCategory: "Fielding coordination",
      subClassification: sub,
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: row.batter_runs >= 4 ? 2 : null,
      directRunsSaved: null,
      oppType: null,
      oppConverted: null,
      confidence: 0.78,
    };
  }

  // 8. Ground misfield / fumble
  if (MISFIELD_RE.test(c) || (FUMBLE_RE.test(c) && !/collect/i.test(c))) {
    const sub = MISFIELD_RE.test(c) ? "misfield" : "fumble";
    tags.push(`Ground fielding:${sub}`);
    if (phaseHigh) tags.push("Pressure fielding:pressure_error");
    const cost = row.batter_runs >= 4 ? 2 : row.batter_runs === 2 || row.batter_runs === 3 ? 1 : null;
    return {
      primaryCategory: "Ground fielding",
      subClassification: sub,
      tags,
      outcome: "error",
      isError: true,
      isSave: false,
      directRunCost: cost,
      directRunsSaved: null,
      oppType: "ground_stop",
      oppConverted: false,
      confidence: 0.80,
    };
  }

  // 9. Boundary save
  if (BOUNDARY_SAVE_RE.test(c)) {
    tags.push("Boundary fielding:boundary_save");
    tags.push("Ground fielding:boundary_save");
    if (phaseHigh) tags.push("Pressure fielding:pressure_save");
    const saved = row.batter_runs < 4 ? 4 - row.batter_runs : 2;
    return {
      primaryCategory: "Boundary fielding",
      subClassification: "boundary_save",
      tags,
      outcome: "success",
      isError: false,
      isSave: true,
      directRunCost: null,
      directRunsSaved: saved,
      oppType: "boundary_save",
      oppConverted: true,
      confidence: 0.82,
    };
  }

  // 10. Direct hit (without run out, since run outs already in P0)
  if (DIRECT_HIT_RE.test(c)) {
    tags.push("Throwing:direct_hit");
    if (phaseHigh) tags.push("Pressure fielding:pressure_save");
    return {
      primaryCategory: "Throwing",
      subClassification: "direct_hit",
      tags,
      outcome: "success",
      isError: false,
      isSave: true,
      directRunCost: null,
      directRunsSaved: row.batter_runs === 0 ? 1 : null,
      oppType: null,
      oppConverted: null,
      confidence: 0.78,
    };
  }

  // 11. Clean stop
  if (CLEAN_STOP_RE.test(c)) {
    tags.push("Ground fielding:clean_stop");
    if (phaseHigh) tags.push("Pressure fielding:pressure_save");
    return {
      primaryCategory: "Ground fielding",
      subClassification: "clean_stop",
      tags,
      outcome: "success",
      isError: false,
      isSave: true,
      directRunCost: null,
      directRunsSaved: row.batter_runs === 0 ? 1 : null,
      oppType: "ground_stop",
      oppConverted: true,
      confidence: 0.75,
    };
  }

  // 12. Wider drop vocabulary, only when nothing above matched
  if (DROP_CATCH_FALLBACK_RE.test(c) && !FALSE_DROP_RE.test(c)) return droppedCatch();

  return null;
}

// Model labels (scripts/fielding-llm-classify.ts). A ball counts only when BOTH Groq models call it an error:
// on the hand-labelled gold set that found 82% of real errors with 72% precision, against 51% / 89% for the rules alone.
// Rule incidents are kept; model labels add the errors the rules missed.
const LLM_FILES = ["openai_gpt-oss-120b", "openai_gpt-oss-20b"].map((m) => path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), `data/fielding-llm-${m}.jsonl`));
const llmAgreed = new Map<number, string>();
if (LLM_FILES.every((f) => existsSync(f))) {
  const [big, small] = LLM_FILES.map((f) => new Map(readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => { const o = JSON.parse(l); return [o.id as number, o.c as string]; })));
  for (const [id, c] of big) if (c !== "N" && small.has(id) && small.get(id) !== "N") llmAgreed.set(id, c);
  console.log(`Model labels: ${llmAgreed.size} balls both models call errors`);
} else console.log("Model label files not found; rules only.");

export function llmIncident(code: string, row: { batter_runs: number; total_runs: number; extra_runs: number; is_bye: number }, phaseHigh: boolean): ClassifiedIncident | null {
  const isSix = row.batter_runs === 6;
  const spec: Record<string, [string, string, number | null, string | null]> = {
    D: ["Catching", isSix ? "drop_resulting_in_six" : "dropped_catch", isSix ? 6 : row.batter_runs >= 4 ? 4 : null, "catch"],
    R: ["Run-out", "clear_missed_run_out", null, "run_out"],
    S: ["Wicketkeeping", "missed_stumping", null, "stumping"],
    M: ["Ground fielding", "misfield", row.batter_runs >= 4 ? 2 : row.batter_runs === 2 || row.batter_runs === 3 ? 1 : null, null],
    O: ["Throwing", "overthrow", row.total_runs > 1 ? Math.min(4, row.total_runs - 1) : null, null],
    K: ["Wicketkeeping", "handling_error", row.is_bye && row.extra_runs > 0 ? row.extra_runs : null, null],
  };
  const hit = spec[code];
  if (!hit) return null;
  const [primaryCategory, subClassification, directRunCost, oppType] = hit;
  const tags = [`${primaryCategory}:${subClassification}`, ...(phaseHigh ? ["Pressure fielding:pressure_error"] : [])];
  return { primaryCategory, subClassification, tags, outcome: "error", isError: true, isSave: false, directRunCost, directRunsSaved: null, oppType, oppConverted: oppType ? false : null, confidence: 0.75 };
}

let p1Count = 0;
const droppedCatchEvents: Array<{
  eventId: number;
  matchId: string;
  inningsId: number;
  deliveryId: number;
  seasonId: string;
  overNum: number;
  ballNum: number;
  batterId: number | null;
  fielderId: number | null;
  fieldingTeamId: number | null;
}> = [];

db.exec("BEGIN");
for (const row of candidateRows) {
  if (dismissalDeliverySet.has(row.delivery_id)) continue;
  let cls = classifyCommentary(row);
  let source = "commentary_nlp";
  const agreed = llmAgreed.get(row.delivery_id);
  if (agreed && !cls?.isError) { cls = llmIncident(agreed, row, isHighPressure(row.pressure_state, row.over_num)); source = "commentary_llm"; }
  if (!cls || likelyFalseIncident(cls.subClassification, row.commentary)) continue;

  const phase = normalizePhase(row.over_num, row.phase);
  const pState = row.pressure_state ?? "Standard";
  const matched = matchFielderFromCommentary(row.commentary, row.match_id, row.bowling_team_id, row.batter_id);
  const pos = inferPositionFromZone(row.zone, row.commentary);

  const res = insertEventStmt.run(
    row.match_id, row.innings_id, row.delivery_id, row.season_id,
    row.bowling_team_id, row.batting_team_id,
    matched.playerId, matched.rawName, row.batter_id, row.bowler_id,
    row.over_num, row.ball_num, phase, pState,
    cls.primaryCategory, cls.subClassification, JSON.stringify(cls.tags),
    cls.outcome, cls.isError ? 1 : 0, cls.isSave ? 1 : 0,
    cls.directRunCost, cls.directRunsSaved, pos,
    source, row.commentary.slice(0, 260), "commentary_derived", cls.confidence
  );
  const eventId = Number(res.lastInsertRowid);
  p1Count++;

  if (cls.oppType) {
    insertOppStmt.run(
      eventId, row.match_id, row.delivery_id, row.season_id,
      row.bowling_team_id, matched.playerId, cls.oppType,
      cls.oppConverted ? 1 : 0, null, null, source
    );
  }
  if (matched.playerId) {
    insertPartStmt.run(eventId, matched.playerId, matched.rawName, "primary_fielder", 1);
  }

  if (cls.subClassification === "dropped_catch" || cls.subClassification === "drop_resulting_in_six") {
    droppedCatchEvents.push({
      eventId,
      matchId: row.match_id,
      inningsId: row.innings_id,
      deliveryId: row.delivery_id,
      seasonId: row.season_id,
      overNum: row.over_num,
      ballNum: row.ball_num,
      batterId: row.batter_id,
      fielderId: matched.playerId,
      fieldingTeamId: row.bowling_team_id,
    });
  }
}
db.exec("COMMIT");
console.log(`Inserted ${p1Count} P1 commentary-derived fielding events (${droppedCatchEvents.length} dropped catches).`);

// -----------------------------------------------------------------------------
// Build fielding_impact_models (Cost of Dropped Catches counterfactuals)
// -----------------------------------------------------------------------------
console.log("Computing Cost of Dropped Catches counterfactuals...");
const insertImpactStmt = db.prepare(`
  INSERT INTO fielding_impact_models (
    event_id, match_id, delivery_id, season_id, batter_id, fielder_id, fielding_team_id,
    batter_score_when_dropped, subsequent_runs, subsequent_boundaries, partnership_impact,
    expected_wicket_value, win_prob_after_drop, win_prob_if_caught,
    counterfactual_wp_diff, estimated_catch_prob, difficulty_adjusted_cost, fraa_direct, model_version
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const inningsDeliveriesStmt = db.prepare(`
  SELECT delivery_id, over_num, ball_num, batter_id, batter_runs, total_runs, is_boundary, is_wide, is_noball
  FROM deliveries
  WHERE innings_id = ?
  ORDER BY over_num ASC, ball_num ASC, delivery_id ASC
`);
const inningsInfoStmt = db.prepare(`SELECT innings_number, runs, wickets FROM innings WHERE innings_id = ?`);
const matchInnings1Stmt = db.prepare(`SELECT runs FROM innings WHERE match_id = ? AND innings_number = 1`);

// Observed catch conversion per season (completed catches / (catches + commentary drops)), replacing the old fixed 0.72.
const seasonCatches = new Map<string, number>();
for (const r of p0Rows) if (r.kind === "caught" || r.kind === "caught and bowled") seasonCatches.set(r.season_id, (seasonCatches.get(r.season_id) ?? 0) + 1);
const seasonDrops = new Map<string, number>();
for (const d of droppedCatchEvents) seasonDrops.set(d.seasonId, (seasonDrops.get(d.seasonId) ?? 0) + 1);
const catchConversion = (season: string) => {
  const c = seasonCatches.get(season) ?? 0, d = seasonDrops.get(season) ?? 0;
  return c + d > 0 ? Math.round((c / (c + d)) * 1000) / 1000 : 0;
};

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

db.exec("BEGIN");
for (const dc of droppedCatchEvents) {
  const dels = inningsDeliveriesStmt.all(dc.inningsId) as Array<{
    delivery_id: number; over_num: number; ball_num: number;
    batter_id: number | null; batter_runs: number; total_runs: number;
    is_boundary: number; is_wide: number; is_noball: number;
  }>;
  const inn = inningsInfoStmt.get(dc.inningsId) as { innings_number: number; runs: number; wickets: number } | undefined;
  const inn1 = inn?.innings_number === 2 ? (matchInnings1Stmt.get(dc.matchId) as { runs: number } | undefined) : undefined;

  let scoreAtDrop = 0;
  let subRuns = 0;
  let subBoundaries = 0;
  let teamRunsAtDrop = 0;
  let passed = false;

  for (const d of dels) {
    if (!passed) {
      teamRunsAtDrop += d.total_runs;
      if (d.batter_id === dc.batterId) scoreAtDrop += d.batter_runs;
      if (d.delivery_id === dc.deliveryId) passed = true;
    } else {
      if (d.batter_id === dc.batterId) {
        subRuns += d.batter_runs;
        if (d.is_boundary) subBoundaries++;
      }
    }
  }

  // Heuristic win probability: hand-set sigmoid coefficients, NOT fitted or calibrated on match outcomes.
  // Shown in the UI as approximate; Season Impact does not use it.
  const oversBowled = dc.overNum + dc.ballNum / 6;
  const oversRemaining = Math.max(0.1, 20 - oversBowled);
  let wpAfterDrop = 0.5;
  let wpIfCaught = 0.35;

  if (inn?.innings_number === 2 && inn1) {
    const target = inn1.runs + 1;
    const runsNeeded = Math.max(0, target - teamRunsAtDrop);
    const reqRR = runsNeeded / oversRemaining;
    wpAfterDrop = sigmoid((9.0 - reqRR) * 0.35);
    wpIfCaught = sigmoid((9.0 - reqRR) * 0.35 - 0.55);
  } else {
    const projectedScore = teamRunsAtDrop + oversRemaining * 8.8;
    wpAfterDrop = sigmoid((projectedScore - 170) * 0.035);
    wpIfCaught = sigmoid((projectedScore - 170) * 0.035 - 0.45);
  }

  const wpDiff = Math.round(Math.abs(wpAfterDrop - wpIfCaught) * 1000) / 10; // percentage points
  const estCatchProb = catchConversion(dc.seasonId); // league average for the season, not per-chance difficulty (no tracking data)
  const diffAdjCost = Math.round(wpDiff * estCatchProb * 10) / 10;
  const expectedWicketValue = Math.round((12 + oversRemaining * 1.1) * 10) / 10;

  insertImpactStmt.run(
    dc.eventId, dc.matchId, dc.deliveryId, dc.seasonId, dc.batterId, dc.fielderId, dc.fieldingTeamId,
    // partnership_impact holds the reprieved batter's own later runs (not the partner's), with no replacement baseline.
    scoreAtDrop, subRuns, subBoundaries, subRuns,
    expectedWicketValue,
    Math.round(wpAfterDrop * 1000) / 10,
    Math.round(wpIfCaught * 1000) / 10,
    wpDiff, estCatchProb, diffAdjCost,
    -Math.round(expectedWicketValue * estCatchProb * 10) / 10,
    "v1.1-heuristic-wp"
  );
}
db.exec("COMMIT");

// -----------------------------------------------------------------------------
// Populate fielding_coverage
// -----------------------------------------------------------------------------
console.log("Computing fielding_coverage...");
db.exec(`
INSERT INTO fielding_coverage (match_id, season_id, total_deliveries, commentary_deliveries, coverage_pct, has_cricsheet_dismissals, source_quality)
SELECT
  m.match_id,
  m.season_id,
  COUNT(d.delivery_id) AS total_deliveries,
  COUNT(dc.delivery_id) AS commentary_deliveries,
  CASE WHEN COUNT(d.delivery_id) > 0 THEN ROUND(COUNT(dc.delivery_id) * 100.0 / COUNT(d.delivery_id), 2) ELSE 0 END AS coverage_pct,
  1 AS has_cricsheet_dismissals,
  CASE
    WHEN COUNT(d.delivery_id) > 0 AND (COUNT(dc.delivery_id) * 1.0 / COUNT(d.delivery_id)) >= 0.85 THEN 'commentary_high'
    WHEN COUNT(dc.delivery_id) > 0 THEN 'commentary_partial'
    ELSE 'cricsheet_only'
  END AS source_quality
FROM matches m
LEFT JOIN deliveries d ON d.match_id = m.match_id
LEFT JOIN delivery_commentary dc ON dc.delivery_id = d.delivery_id AND dc.commentary IS NOT NULL AND length(dc.commentary) > 0
GROUP BY m.match_id, m.season_id
`);

// -----------------------------------------------------------------------------
// Populate fielding_team_season
// -----------------------------------------------------------------------------
console.log("Aggregating fielding_team_season...");
const teamSeasonRows = db.prepare(`
  SELECT
    i.bowling_team_id AS team_id,
    m.season_id,
    COUNT(DISTINCT m.match_id) AS matches,
    SUM(CASE WHEN d.is_wide = 0 AND d.is_noball = 0 THEN 1 ELSE 0 END) AS legal_balls,
    ROUND(AVG(fc.coverage_pct), 2) AS coverage_pct
  FROM innings i
  JOIN matches m ON m.match_id = i.match_id
  JOIN deliveries d ON d.innings_id = i.innings_id
  LEFT JOIN fielding_coverage fc ON fc.match_id = m.match_id
  WHERE i.bowling_team_id IS NOT NULL
  GROUP BY i.bowling_team_id, m.season_id
`).all() as Array<{
  team_id: number; season_id: string; matches: number; legal_balls: number; coverage_pct: number;
}>;

const teamEventsStmt = db.prepare(`
  SELECT
    primary_category, sub_classification, phase,
    is_error, is_save, direct_run_cost, direct_runs_saved
  FROM fielding_events
  WHERE fielding_team_id = ? AND season_id = ?
`);

const insertTeamSeasonStmt = db.prepare(`
  INSERT INTO fielding_team_season (
    team_id, season_id, matches, legal_balls, registered_errors, errors_per_100_balls,
    direct_extra_runs, direct_runs_saved, catches, dropped_catches, run_outs,
    clear_missed_run_outs, possible_missed_run_outs, stumpings, missed_stumpings,
    keeper_errors, ground_misfields, throw_relay_errors, boundary_saves,
    drops_resulting_in_six, pressure_saves, pressure_errors, phase_errors_json, coverage_pct
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

db.exec("BEGIN");
for (const ts of teamSeasonRows) {
  const events = teamEventsStmt.all(ts.team_id, ts.season_id) as Array<{
    primary_category: string; sub_classification: string; phase: string;
    is_error: number; is_save: number; direct_run_cost: number | null; direct_runs_saved: number | null;
  }>;

  let registeredErrors = 0;
  let directExtraRuns = 0;
  let directRunsSaved = 0;
  let catches = 0;
  let droppedCatches = 0;
  let runOuts = 0;
  let clearMissedRunOuts = 0;
  let possibleMissedRunOuts = 0;
  let stumpings = 0;
  let missedStumpings = 0;
  let keeperErrors = 0;
  let groundMisfields = 0;
  let throwRelayErrors = 0;
  let boundarySaves = 0;
  let dropsInSix = 0;
  let pressureSaves = 0;
  let pressureErrors = 0;
  const phaseErrors = { powerplay: 0, middle: 0, death: 0 };

  for (const ev of events) {
    if (ev.is_error) {
      registeredErrors++;
      if (ev.phase === "powerplay" || ev.phase === "middle" || ev.phase === "death") {
        phaseErrors[ev.phase]++;
      }
    }
    if (ev.direct_run_cost) directExtraRuns += ev.direct_run_cost;
    if (ev.direct_runs_saved) directRunsSaved += ev.direct_runs_saved;

    switch (ev.sub_classification) {
      case "successful_catch":
      case "relay_catch":
        catches++;
        break;
      case "dropped_catch":
        droppedCatches++;
        break;
      case "drop_resulting_in_six":
        droppedCatches++;
        dropsInSix++;
        break;
      case "successful_run_out":
        runOuts++;
        break;
      case "clear_missed_chance":
        clearMissedRunOuts++;
        break;
      case "possible_missed_chance":
        possibleMissedRunOuts++;
        break;
      case "stumping":
        stumpings++;
        break;
      case "missed_stumping":
        missedStumpings++;
        break;
      case "handling_error":
        keeperErrors++;
        break;
      case "misfield":
      case "fumble":
        groundMisfields++;
        break;
      case "overthrow":
      case "inaccurate_throw":
      case "relay_error":
        throwRelayErrors++;
        break;
      case "boundary_save":
        boundarySaves++;
        break;
    }
  }

  const errPer100 = ts.legal_balls > 0 ? Math.round((registeredErrors * 10000) / ts.legal_balls) / 100 : 0;

  insertTeamSeasonStmt.run(
    ts.team_id, ts.season_id, ts.matches, ts.legal_balls, registeredErrors, errPer100,
    directExtraRuns, directRunsSaved, catches, droppedCatches, runOuts,
    clearMissedRunOuts, possibleMissedRunOuts, stumpings, missedStumpings,
    keeperErrors, groundMisfields, throwRelayErrors, boundarySaves,
    dropsInSix, pressureSaves, pressureErrors, JSON.stringify(phaseErrors), ts.coverage_pct ?? 0
  );
}
db.exec("COMMIT");

// -----------------------------------------------------------------------------
// Populate fielding_player_season
// -----------------------------------------------------------------------------
console.log("Aggregating fielding_player_season...");
db.exec(`
INSERT INTO fielding_player_season (
  player_id, season_id, team_id, matches, catches, dropped_catches, run_outs, missed_run_outs,
  stumpings, missed_stumpings, keeper_errors, ground_saves, boundary_saves, misfields,
  throwing_errors, direct_hits, pressure_saves, pressure_errors,
  direct_runs_saved, direct_runs_conceded, fraa_direct, cae, primary_position
)
SELECT
  fe.fielder_id AS player_id,
  fe.season_id,
  COALESCE(fe.fielding_team_id, 1) AS team_id,
  COUNT(DISTINCT fe.match_id) AS matches,
  SUM(CASE WHEN fe.sub_classification IN ('successful_catch', 'relay_catch') THEN 1 ELSE 0 END) AS catches,
  SUM(CASE WHEN fe.sub_classification IN ('dropped_catch', 'drop_resulting_in_six') THEN 1 ELSE 0 END) AS dropped_catches,
  SUM(CASE WHEN fe.sub_classification = 'successful_run_out' THEN 1 ELSE 0 END) AS run_outs,
  SUM(CASE WHEN fe.sub_classification IN ('clear_missed_chance', 'possible_missed_chance') THEN 1 ELSE 0 END) AS missed_run_outs,
  SUM(CASE WHEN fe.sub_classification = 'stumping' THEN 1 ELSE 0 END) AS stumpings,
  SUM(CASE WHEN fe.sub_classification = 'missed_stumping' THEN 1 ELSE 0 END) AS missed_stumpings,
  SUM(CASE WHEN fe.sub_classification = 'handling_error' THEN 1 ELSE 0 END) AS keeper_errors,
  SUM(CASE WHEN fe.sub_classification = 'clean_stop' THEN 1 ELSE 0 END) AS ground_saves,
  SUM(CASE WHEN fe.sub_classification = 'boundary_save' THEN 1 ELSE 0 END) AS boundary_saves,
  SUM(CASE WHEN fe.sub_classification IN ('misfield', 'fumble') THEN 1 ELSE 0 END) AS misfields,
  SUM(CASE WHEN fe.sub_classification IN ('overthrow', 'inaccurate_throw', 'relay_error') THEN 1 ELSE 0 END) AS throwing_errors,
  SUM(CASE WHEN fe.sub_classification = 'direct_hit' THEN 1 ELSE 0 END) AS direct_hits,
  SUM(CASE WHEN fe.is_save = 1 AND (fe.pressure_state IN ('High', 'Clutch', 'Playoff') OR fe.over_num >= 16) THEN 1 ELSE 0 END) AS pressure_saves,
  SUM(CASE WHEN fe.is_error = 1 AND (fe.pressure_state IN ('High', 'Clutch', 'Playoff') OR fe.over_num >= 16) THEN 1 ELSE 0 END) AS pressure_errors,
  CASE WHEN SUM(COALESCE(fe.direct_runs_saved, 0)) > 0 THEN SUM(COALESCE(fe.direct_runs_saved, 0)) ELSE NULL END AS direct_runs_saved,
  CASE WHEN SUM(COALESCE(fe.direct_run_cost, 0)) > 0 THEN SUM(COALESCE(fe.direct_run_cost, 0)) ELSE NULL END AS direct_runs_conceded,
  ROUND(
    (SUM(COALESCE(fe.direct_runs_saved, 0)) - SUM(COALESCE(fe.direct_run_cost, 0)))
    + (SUM(CASE WHEN fe.sub_classification IN ('successful_catch', 'relay_catch') THEN 1 ELSE 0 END) * 1.5)
    - (SUM(CASE WHEN fe.sub_classification IN ('dropped_catch', 'drop_resulting_in_six') THEN 1 ELSE 0 END) * 6.5)
    + (SUM(CASE WHEN fe.sub_classification = 'successful_run_out' THEN 1 ELSE 0 END) * 4.0)
    + (SUM(CASE WHEN fe.sub_classification = 'stumping' THEN 1 ELSE 0 END) * 3.5),
    2
  ) AS fraa_direct,
  NULL AS cae,
  MAX(fe.fielding_position) AS primary_position
FROM fielding_events fe
WHERE fe.fielder_id IS NOT NULL
GROUP BY fe.fielder_id, fe.season_id, COALESCE(fe.fielding_team_id, 1)
`);

// fielding_benchmarks is left empty: the SRH 2026 infographic seed was unverified and is no longer published.

console.log("Fielding warehouse build complete!");
