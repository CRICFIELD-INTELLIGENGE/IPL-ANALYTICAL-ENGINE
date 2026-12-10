import { test } from "node:test";
import assert from "node:assert/strict";
import { replay2026 } from "../src/services/auction-nexus/replay-2026";
import { orderScenario } from "../src/services/auction-plan/order";
import { ScenarioError, buildState, ctx, teamPlan } from "../src/services/auction-plan/plan";

test("2026 replay scores every presented player and sets publish gates", () => {
  const r = replay2026(300, 1);
  assert.equal(r.sale.players, 156);
  assert.equal(r.methods.all.simMedian.n, 77, "every sold player is scored, sold-in-simulation or not");
  assert.ok(r.price.players <= 77);
  assert.equal(r.methods.all.revised.n, 77);
  assert.ok(r.range.widenLow >= 1 && r.range.widenHigh >= 1 && r.range.widenHighCheap >= 1 && r.range.coverageAfter >= r.range.coverageBefore);
  assert.ok(r.range.missBelow <= 0.1 && r.range.missAbove <= 0.1, "each tail misses at most 10% of 2026 prices");
  for (const g of Object.values(r.gates)) assert.equal(typeof g, "boolean");
  assert.equal(r.spend.teams.length, 10);
});

test("order scenario returns validated ranges only and rejects bad input", () => {
  const st = buildState();
  const hot = ctx().players.find((p) => p.setCode === "BA1")!;
  const r = orderScenario({ team: "CSK", late: [hot.listSrNo], runs: 250 });
  assert.equal(r.simulated, true);
  assert.ok(r.targets.length > 0);
  const json = JSON.stringify(r);
  assert.ok(!/chance|buyers/i.test(json), "unvalidated sale/buyer chances must not be returned");
  for (const t of r.targets) for (const v of [t.official, t.scenario]) if (v) assert.ok(v.low <= v.high);
  assert.throws(() => orderScenario({ team: "CSK", setOrder: ["NOPE"] }), ScenarioError);
  assert.throws(() => orderScenario({ team: "CSK" }), ScenarioError);
  assert.throws(() => orderScenario({ team: "CSK", early: [hot.listSrNo], late: [hot.listSrNo] }), ScenarioError);
  assert.ok(teamPlan("CSK", st).mandates.length > 0);
});
