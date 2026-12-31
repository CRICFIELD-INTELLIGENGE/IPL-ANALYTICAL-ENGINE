import test from "node:test";
import assert from "node:assert/strict";
import { checkSql, runSql } from "../src/services/sql-query";

test("checkSql blocks writes, comments, other tables and non-IPL queries", () => {
  assert.equal(checkSql("SELECT 1 FROM matches WHERE competition_id = 1"), null);
  assert.match(checkSql("DELETE FROM matches WHERE competition_id = 1")!, /SELECT/);
  assert.match(checkSql("SELECT 1; SELECT 2")!, /one statement/i);
  assert.match(checkSql("SELECT * FROM sqlite_master WHERE competition_id = 1")!, /not available/);
  assert.match(checkSql("SELECT * FROM matches")!, /competition_id = 1/);
  assert.match(checkSql("SELECT * FROM matches WHERE competition_id = 1 -- x")!, /Comments/);
  assert.equal(checkSql("WITH t AS (SELECT * FROM v_batting WHERE competition_id = 1) SELECT * FROM t"), null);
});

test("runSql returns capped rows and the sql", async () => {
  const r = await runSql("SELECT unique_name, runs FROM v_batting WHERE competition_id = 1 AND phase = 'all' AND season_label = '2024' ORDER BY runs DESC");
  if ("error" in r) { assert.match(r.error, /global\.db|no such|not found/i); return; } // warehouse file may be absent in CI
  assert.ok(r.rows.length > 0 && r.rows.length <= 50);
  assert.equal(r.columns[0], "unique_name");
});
