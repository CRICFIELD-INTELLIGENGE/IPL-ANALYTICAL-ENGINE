import { test } from "node:test";
import assert from "node:assert/strict";
import { combinedRunRate, oversToBalls, parseInningsScore } from "./run-rate";

test("overs use cricket notation", () => {
  assert.equal(oversToBalls("19.4"), 118);
  assert.equal(oversToBalls(20), 120);
  assert.equal(oversToBalls("19.7"), null);
});

test("combined run rate counts legal balls, not 20 overs per match", () => {
  const r = combinedRunRate(["180/6 (20)", "170/8 (20)"]);
  assert.equal(r.runRate, 8.75); // 350 × 6 / 240, never 17.50
  const chase = combinedRunRate(["150/7 (20)", "151/4 (19.4)"]);
  assert.equal(chase.balls, 238);
  assert.equal(combinedRunRate(["DNB", null]).runRate, null);
  assert.deepEqual(parseInningsScore("98 (15.2)"), { runs: 98, balls: 92 });
});
