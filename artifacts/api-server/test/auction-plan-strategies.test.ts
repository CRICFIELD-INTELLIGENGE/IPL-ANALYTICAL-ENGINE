import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, teamPlan, TEAMS } from "../src/services/auction-plan/plan";

// Plan A–D rules now live in plan-optimiser.test.ts (jointly chosen, budget-coherent plans).
test("all-rounder roles with a batting job never rate below-league batting as a credible fit", async () => {
  const { arBattingWeight } = await import("../src/services/auction-plan/requirement");
  const st = buildState();
  let checked = 0;
  for (const t of TEAMS) for (const m of teamPlan(t, st).mandates) {
    if (m.status !== "open" || arBattingWeight(m.req as never) == null) continue;
    for (const c of m.plans) {
      const bat = c.reasons.map((r) => /: SR ([\d.]+) vs league ([\d.]+)/.exec(r)).find(Boolean);
      if (!bat || c.score < 50) continue;
      checked++;
      assert.ok(+bat[1] >= +bat[2], `${t} ${m.req.role}: ${c.name} fit ${c.score} with batting ${bat[1]} below league ${bat[2]}`);
    }
  }
  assert.ok(checked > 0);
});
