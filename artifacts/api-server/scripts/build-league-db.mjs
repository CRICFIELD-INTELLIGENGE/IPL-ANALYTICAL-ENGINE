// Builds data/ipl-league.sqlite3: the IPL slice of the warehouse (ball by ball included) that the
// /api/league routes and the analyst's sql_query tool read. Re-run after the warehouse is refreshed:
//   node scripts/build-league-db.mjs [path/to/global.db]
import { DatabaseSync } from "node:sqlite";
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "data", "ipl-league.sqlite3");
const src = resolve(process.argv[2] ?? join(here, "..", "..", "..", "lib", "cricket-data", "global", "warehouse", "global.db"));
if (!existsSync(src)) throw new Error(`warehouse not found: ${src}`);
rmSync(out, { force: true });

const db = new DatabaseSync(out);
db.exec(`ATTACH DATABASE '${src.replace(/'/g, "''")}' AS g`);
const IPL = "(SELECT match_id FROM g.matches WHERE competition_id = 1)";
const copy = (name, where = "") => db.exec(`CREATE TABLE ${name} AS SELECT * FROM g.${name} ${where}`);
copy("competitions", "WHERE competition_id = 1");
copy("seasons", "WHERE competition_id = 1");
copy("teams", "WHERE competition_id = 1");
copy("matches", "WHERE competition_id = 1");
copy("innings", `WHERE match_id IN ${IPL}`);
copy("deliveries", `WHERE match_id IN ${IPL}`);
copy("wickets", `WHERE match_id IN ${IPL}`);
copy("agg_batting", "WHERE competition_id = 1");
copy("agg_bowling", "WHERE competition_id = 1");
copy("agg_fielding", "WHERE competition_id = 1");
db.exec("CREATE TABLE players AS SELECT * FROM g.players");
db.exec("CREATE TABLE venues AS SELECT * FROM g.venues WHERE venue_id IN (SELECT venue_id FROM matches)");
for (const v of db.prepare("SELECT sql FROM g.sqlite_master WHERE type = 'view' AND name IN ('v_batting','v_bowling')").all()) db.exec(v.sql);
db.exec(`
  CREATE INDEX i_del_match ON deliveries(match_id, innings_no);
  CREATE INDEX i_del_batter ON deliveries(batter);
  CREATE INDEX i_del_bowler ON deliveries(bowler);
  CREATE INDEX i_inn_match ON innings(match_id);
  CREATE INDEX i_wk_match ON wickets(match_id, innings_no);
  CREATE INDEX i_mat_season ON matches(season_label);
  CREATE INDEX i_ab ON agg_batting(player_key, season_label);
  CREATE INDEX i_ag ON agg_bowling(player_key, season_label);
  CREATE UNIQUE INDEX i_pl ON players(player_key);
`);
db.exec("DETACH DATABASE g");
db.exec("VACUUM");
console.log("wrote", out, db.prepare("SELECT count(*) n FROM deliveries").get().n, "deliveries");
