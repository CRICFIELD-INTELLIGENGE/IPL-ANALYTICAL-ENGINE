// Filtered player statistics reconcile with an independent count over the raw delivery table: the narrower filter is
// really applied, and the totals are neither broader (career) nor narrower than the deliveries it names.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getSqliteClient } from "@workspace/db";
import { aggregateQueryStats } from "../src/services/stats-aggregator";

type R = Awaited<ReturnType<typeof aggregateQueryStats>>;
const sum = (r: R, k: "runs" | "balls") => r.batters.reduce((s: number, b: Record<string, number>) => s + (b[k] ?? 0), 0);

function raw(where: string, ...args: (string | number)[]) {
  const db: any = getSqliteClient();
  return db.prepare(`
    SELECT COALESCE(SUM(d.batter_runs), 0) AS runs, SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END) AS balls
    FROM deliveries d JOIN innings i ON d.innings_id = i.innings_id JOIN matches m ON d.match_id = m.match_id
    JOIN teams bt ON i.batting_team_id = bt.team_id JOIN teams bl ON i.bowling_team_id = bl.team_id
    WHERE ${where}`).get(...args) as { runs: number; balls: number };
}

const cases: { name: string; filters: Parameters<typeof aggregateQueryStats>[0]; where: string; args: (string | number)[] }[] = [
  { name: "CSK batting, 2024, death overs (16-20)", filters: { season: "2024", team: "CSK", phase: "Death" },
    where: "m.season_id = ? AND bt.short_name = ? AND d.over_num BETWEEN 15 AND 19", args: ["2024", "CSK"] },
  { name: "RCB batting v MI, 2023", filters: { season: "2023", team: "RCB", opponent: "MI" },
    where: "m.season_id = ? AND bt.short_name = ? AND bl.short_name = ?", args: ["2023", "RCB", "MI"] },
  { name: "KKR batting, 2022, powerplay (1-6)", filters: { season: "2022", team: "KKR", phase: "Powerplay" },
    where: "m.season_id = ? AND bt.short_name = ? AND d.over_num BETWEEN 0 AND 5", args: ["2022", "KKR"] },
];

for (const c of cases) {
  test(`filtered totals match raw deliveries: ${c.name}`, async () => {
    const expect = raw(c.where, ...c.args);
    assert.ok(expect.balls > 0, "the slice has deliveries");
    const got = await aggregateQueryStats(c.filters);
    assert.equal(sum(got, "runs"), expect.runs, "runs");
    assert.equal(sum(got, "balls"), expect.balls, "legal balls faced (wides excluded)");
  });
}
