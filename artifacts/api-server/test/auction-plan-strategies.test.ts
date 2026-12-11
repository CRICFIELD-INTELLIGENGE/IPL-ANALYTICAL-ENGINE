import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, teamPlan, resolvedPlanA, TEAMS, PLAN_POLICY } from "../src/services/auction-plan/plan";

test("Plan A–D are distinct strategies built from the auction state", () => {
  const st = buildState();
  const leagueA = new Set(resolvedPlanA(st).values());
  const leagueB = new Set<number>();
  const targets = (t: (typeof TEAMS)[number], p: "A" | "B" | "C" | "D") => teamPlan(t, st, "balanced", null, p).mandates.filter((m) => m.status === "open" && m.plans[0]);
  for (const t of TEAMS) for (const m of targets(t, "A")) if (m.plans[1]) leagueB.add(m.plans[1].srNo);
  let differ = 0;
  for (const t of TEAMS) {
    const a = targets(t, "A"), teamA = new Set(a.map((m) => m.plans[0].srNo));
    // Default (no plan) is unchanged: Plan A ladder, recommended policy.
    assert.deepEqual(teamPlan(t, st).mandates.map((m) => m.plans[0]?.srNo), teamPlan(t, st, "balanced", null, "A").mandates.map((m) => m.plans[0]?.srNo));
    for (const p of ["A", "B", "C", "D"] as const) assert.equal(teamPlan(t, st, "balanced", null, p).budgetPolicy.selected.key, PLAN_POLICY[p].key, `${t} plan ${p} budget split`);
    for (const m of targets(t, "B")) {
      const alt = m.plans.some((x) => !teamA.has(x.srNo));
      if (alt) assert.ok(!teamA.has(m.plans[0].srNo), `${t} ${m.req.role}: Plan B repeats a Plan A target`);
    }
    for (const m of targets(t, "C")) if (m.plans.some((x) => !leagueA.has(x.srNo))) assert.ok(!leagueA.has(m.plans[0].srNo), `${t} ${m.req.role}: Plan C uses a league Plan A target`);
    for (const m of targets(t, "D")) if (m.plans.some((x) => !leagueA.has(x.srNo) && !leagueB.has(x.srNo))) assert.ok(!leagueA.has(m.plans[0].srNo) && !leagueB.has(m.plans[0].srNo), `${t} ${m.req.role}: Plan D uses a league Plan A/B target`);
    const sig = (p: "A" | "B" | "C" | "D") => targets(t, p).map((m) => m.plans[0].srNo).join(",");
    if (new Set([sig("A"), sig("B"), sig("C"), sig("D")]).size > 1) differ++;
  }
  assert.ok(differ >= 8, `plans should differ for most teams (got ${differ}/10)`);
});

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
