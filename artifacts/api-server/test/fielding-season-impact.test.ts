import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { computeSeasonImpact, likelyFalseIncident, loadSeasonInputs, type OfficialRow, type SeasonInputs } from "../src/lib/fielding-season-impact";
import { analystMethod } from "../src/lib/analytics-routes";

const row = (position: number, team: string, points: number, nrr: number, wins = points / 2): OfficialRow =>
  ({ position, team, teamCode: team, played: 2, wins, losses: 2 - wins, noResult: 0, points, nrr });
const inn = (matchId: string, n: number, bat: string, bowl: string, runs: number, legalBalls = 120, wickets = 5) =>
  ({ matchId, inningsNumber: n, battingTeam: bat, bowlingTeam: bowl, runs, legalBalls, wickets });

// A beat B 160-150, then B beat A 170-140 in a second match. Official NRRs equal the recomputed ones.
function base(): SeasonInputs {
  return {
    season: "test",
    official: [row(1, "A", 2, -0.5, 1), row(2, "B", 2, 0.5, 1)],
    matches: [{ matchId: "m1", winner: "A" }, { matchId: "m2", winner: "B" }, { matchId: "nr", winner: null }],
    innings: [inn("m1", 1, "A", "B", 160), inn("m1", 2, "B", "A", 150), inn("m2", 1, "B", "A", 170), inn("m2", 2, "A", "B", 140),
      inn("m1", 3, "B", "A", 15, 6), inn("nr", 1, "A", "B", 90, 50)],
    errorBalls: [], drops: [], catchesTaken: 0, runsPerBall: 1.3,
  };
}

test("no errors: adjusted equals actual, recomputed NRR matches, super over and no-result ignored", () => {
  const r = computeSeasonImpact(base());
  for (const t of r.teams) assert.equal(t.adjustedNrr, t.actualNrr);
  assert.equal(r.checks.maxComputedNrrGap, 0);
  assert.equal(r.checks.noResults, 1);
});

test("one misfield by A changes both teams' NRR by the same amount in opposite directions and keeps points", () => {
  const input = base();
  input.errorBalls = [{ deliveryId: 1, matchId: "m1", fieldingTeam: "A", isDrop: false, leakageRuns: 4, ballRuns: 4, batterRuns: 4 }];
  const r = computeSeasonImpact(input);
  const a = r.teams.find((t) => t.team === "A")!, b = r.teams.find((t) => t.team === "B")!;
  assert.equal(a.nrrChange, 0.1);  // 4 runs over 40 overs bowled by A
  assert.equal(b.nrrChange, -0.1); // the same 4 runs off B's 40 overs batted
  assert.deepEqual(r.teams.map((t) => t.points), input.official.map((o) => o.points));
  assert.equal(a.removedAgainst, 4); assert.equal(b.removedFor, 4); assert.equal(a.leakageRuns, 4);
});

test("league totals: runs removed from scoring equal runs removed from conceding; points never change", () => {
  const input = base();
  input.errorBalls = [
    { deliveryId: 1, matchId: "m1", fieldingTeam: "A", isDrop: false, leakageRuns: 2, ballRuns: 2, batterRuns: 2 },
    { deliveryId: 2, matchId: "m2", fieldingTeam: "B", isDrop: true, leakageRuns: 6, ballRuns: 6, batterRuns: 6 },
    { deliveryId: 3, matchId: "m2", fieldingTeam: "A", isDrop: false, leakageRuns: 1, ballRuns: 1, batterRuns: 1 },
  ];
  const r = computeSeasonImpact(input);
  const sum = (k: "removedFor" | "removedAgainst") => r.teams.reduce((s, t) => s + t[k], 0);
  assert.equal(sum("removedFor"), 9);
  assert.equal(sum("removedAgainst"), 9);
  assert.deepEqual(r.teams.map((t) => [t.team, t.points, t.wins]), input.official.map((o) => [o.team, o.points, o.wins]));
});

test("no double counting: a delivery is removed once and never for more runs than were recorded on it", () => {
  const input = base();
  const ball = { deliveryId: 7, matchId: "m1", fieldingTeam: "A", isDrop: true, leakageRuns: 6, ballRuns: 1, batterRuns: 1 };
  input.errorBalls = [ball, { ...ball, isDrop: false, leakageRuns: 4 }];
  const r = computeSeasonImpact(input);
  assert.equal(r.checks.errorBalls, 1);
  assert.equal(r.teams.find((t) => t.team === "A")!.removedAgainst, 1);
});

test("counterfactual wicket impact is reported apart and never moves NRR", () => {
  const input = base();
  input.catchesTaken = 9;
  input.drops = [{ matchId: "m1", fieldingTeam: "A", runsAfter: 40, ballsAfter: 20 }];
  const r = computeSeasonImpact(input);
  const a = r.teams.find((t) => t.team === "A")!;
  assert.equal(a.nrrChange, 0);
  assert.equal(r.model.observedCatchConversion, 0.9);
  assert.equal(a.wicketImpactRuns, 12.6); // 0.9 × (40 − 20 × 1.3)
});

test("single-team scenario removes only that team's errors", () => {
  const input = base();
  input.errorBalls = [
    { deliveryId: 1, matchId: "m1", fieldingTeam: "A", isDrop: false, leakageRuns: 4, ballRuns: 4, batterRuns: 4 },
    { deliveryId: 2, matchId: "m2", fieldingTeam: "B", isDrop: false, leakageRuns: 4, ballRuns: 4, batterRuns: 4 },
  ];
  const r = computeSeasonImpact({ ...input, onlyTeam: "B" });
  assert.equal(r.teams.find((t) => t.team === "A")!.removedAgainst, 0);
  assert.equal(r.teams.find((t) => t.team === "B")!.removedAgainst, 4);
});

test("tie-break is points, then wins, then NRR", () => {
  const input = base();
  input.official = [row(1, "A", 2, -1, 1), row(2, "B", 2, 1, 0)];
  assert.equal(computeSeasonImpact(input).checks.positionsReproduced, true);
});

test("keyword false positives are filtered", () => {
  assert.equal(likelyFalseIncident("dropped_catch", "Dropped a bit short and Kishan greets the RR captain with a pull"), true);
  assert.equal(likelyFalseIncident("dropped_catch", "Shelled at long-on! The ball dropped short of him, chance goes down"), false);
  assert.equal(likelyFalseIncident("misfield", "Slower one goes under the bat."), true);
  assert.equal(likelyFalseIncident("overthrow", "Overthrows? No, bowler backs up the throw"), true);
  assert.equal(likelyFalseIncident("misfield", "a misfield in the deep lets it through"), false);
});

test("route is on the production allowlist", () => {
  assert.equal(analystMethod("/api/fielding/season-impact"), "GET");
});

// Real warehouse checks, when the local sqlite.db is present.
// fileURLToPath decodes %20: URL.pathname kept it, so the check failed (and skipped) on any path with a space.
const dbPath = process.env.CRICFIELD_DB_PATH ?? fileURLToPath(new URL("../../../sqlite.db", import.meta.url));
test("IPL 2022-2026: official points and positions kept, league totals balance", { skip: !existsSync(dbPath) && "no local sqlite.db" }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const pts = JSON.parse(readFileSync(new URL("../data/points-tables.json", import.meta.url), "utf8")) as Record<string, OfficialRow[]>;
  const playoffs = new Set(Object.keys(JSON.parse(readFileSync(new URL("../../ipl-analytics/src/data/ipl-match-stages.json", import.meta.url), "utf8"))));
  for (const y of ["2022", "2023", "2024", "2025", "2026"]) {
    const r = computeSeasonImpact(loadSeasonInputs(db, y, pts[y], playoffs));
    assert.equal(r.checks.leagueMatches + (y === "2024" ? 3 : 0), 70, y); // 2024 had three washouts with no ball bowled
    assert.equal(r.checks.positionsReproduced, true, y);
    assert.ok(r.checks.maxComputedNrrGap < 0.03, `${y} NRR gap ${r.checks.maxComputedNrrGap}`);
    assert.deepEqual(r.teams.map((t) => t.points), pts[y].map((o) => o.points), y);
    assert.equal(r.teams.reduce((s, t) => s + t.removedFor, 0), r.teams.reduce((s, t) => s + t.removedAgainst, 0), y);
  }
});

test("single-team games add up to the team's debit and NRR change", () => {
  const input = base();
  input.matches = input.matches.map((m, i) => ({ ...m, date: `2026-04-0${i + 1}` }));
  input.errorBalls = [
    { deliveryId: 1, matchId: "m1", fieldingTeam: "A", isDrop: false, leakageRuns: 4, ballRuns: 4, batterRuns: 4 },
    { deliveryId: 2, matchId: "m2", fieldingTeam: "A", isDrop: true, leakageRuns: 0, ballRuns: 6, batterRuns: 6 },
    { deliveryId: 3, matchId: "m2", fieldingTeam: "B", isDrop: true, leakageRuns: 0, ballRuns: 6, batterRuns: 6 },
  ];
  const r = computeSeasonImpact({ ...input, onlyTeam: "A" });
  const a = r.teams.find((t) => t.team === "A")!;
  assert.deepEqual(r.matches!.map((m) => [m.opponent, m.runs]), [["B", 4], ["B", 6]]);
  assert.equal(r.matches!.reduce((s, m) => s + m.runs, 0), a.removedAgainst);
  assert.equal(Math.round(r.matches!.reduce((s, m) => s + m.nrrGain, 0) * 1000) / 1000, a.nrrChange);
});

test("season impact reports commentary coverage, the only source of error records", { skip: !existsSync(dbPath) && "no local sqlite.db" }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const tables = JSON.parse(readFileSync(new URL("../data/points-tables.json", import.meta.url), "utf8")) as Record<string, OfficialRow[]>;
  const r = computeSeasonImpact(loadSeasonInputs(db as never, "2024", tables["2024"], new Set()));
  assert.ok(r.checks.commentary && r.checks.commentary.avgCoveragePct > 0 && r.checks.commentary.avgCoveragePct <= 100);
  assert.ok(r.checks.commentary.matchesBelow90 >= 0 && r.checks.commentary.matchesBelow90 <= r.checks.leagueMatches);
});
