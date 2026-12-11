import { test } from "node:test";
import assert from "node:assert/strict";
import { competitionSnapshot, roleKey } from "../src/services/auction-2027/competition-index";
import { classificationState } from "../src/services/auction-2027/classification";
import { getRegistry } from "../src/services/auction-2027/registry";
import { teamPlans } from "../src/services/auction-plan/plan";

const s = competitionSnapshot()!;
const cls = classificationState()!;

test("covers all 282 candidates, ten franchises and every official set", () => {
  assert.equal(s.players.length, getRegistry()!.players.length);
  for (const p of s.players) assert.equal(p.byTeam.length, 10);
  assert.equal(new Set(s.sets.map((x) => x.code)).size, new Set(getRegistry()!.players.map((p) => p.setCode)).size);
});

test("primary and secondary agree with the role matrix plans", () => {
  for (const p of s.players) for (const c of p.byTeam) {
    const cell = cls.matrix.get(p.listSrNo)!.find((m) => m.team === c.team);
    // Primary = projected Plan A for a P0/P1, or that team's original first choice before the league clash fix.
    if (c.level === "primary") assert.ok((cell?.plan === "A" && cell.priority !== "P2") || c.firstChoice, `${p.name} ${c.team}`);
    if (c.level === "secondary") assert.ok(cell?.plan, `${p.name} ${c.team}`);
    if (c.level === "backup") assert.ok(cell && !cell.plan, `${p.name} ${c.team}`);
    if (["covered", "none", "unknown", "opportunistic"].includes(c.level)) assert.ok(!cell, `${p.name} ${c.team} has a fit but is ${c.level}`);
  }
});

test("every open mandate appears in exactly one role row", () => {
  const plans = teamPlans().byTeam;
  for (const [team, plan] of Object.entries(plans)) for (const m of plan.mandates.filter((x) => x.status === "open")) {
    const rows = s.roles.filter((r) => r.byTeam.find((c) => c.team === team)!.mandates.some((x) => x.startsWith(m.req.mandateId + " ")));
    assert.equal(rows.length, 1, m.req.mandateId);
    assert.equal(rows[0].role, roleKey(m.req));
  }
});

test("set heat equals the weighted levels of its players", () => {
  const W: Record<string, number> = { primary: 3, secondary: 2, backup: 1, opportunistic: 0.5 };
  for (const set of s.sets) for (const c of set.byTeam) {
    const sum = s.players.filter((p) => p.setNo === set.setNo).reduce((n, p) => n + (W[p.byTeam.find((x) => x.team === c.team)!.level] ?? 0), 0);
    assert.equal(c.heat, sum, `${set.code} ${c.team}`);
  }
});

test("MI: leg-spin is a primary need and Deepak Chahar is a primary target", () => {
  assert.equal(s.roles.find((r) => r.role === "Leg-spin")!.byTeam.find((c) => c.team === "MI")!.level, "primary");
  assert.equal(s.players.find((p) => p.name === "Deepak Chahar")!.byTeam.find((c) => c.team === "MI")!.level, "primary");
});
