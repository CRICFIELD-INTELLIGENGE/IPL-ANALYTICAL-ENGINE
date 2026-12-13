import { test } from "node:test";
import assert from "node:assert/strict";
import { ledger } from "../src/services/auction-plan/target-ledger";
import { buildState, resolvedPlanA } from "../src/services/auction-plan/plan";

test("ledger: Plan A matches the shared clash-resolved Plan A and sits first; ranks are 1..n", () => {
  const L = ledger(), a = resolvedPlanA(buildState());
  for (const r of L.roles) {
    r.list.forEach((x, i) => assert.equal(x.rank, i + 1));
    const pa = a.get(r.roleId);
    if (pa != null && r.list.some((x) => x.srNo === pa)) assert.equal(r.list[0].srNo, pa, r.roleId);
  }
});

test("ledger: each player's team entries mirror the role lists, one per team", () => {
  const L = ledger();
  for (const p of L.players) {
    assert.equal(new Set(p.teams.map((e) => e.team)).size, p.teams.length, p.name);
    for (const e of p.teams) assert.ok(L.roles.find((r) => r.roleId === e.roleId)?.list.some((x) => x.srNo === p.srNo && x.rank === e.rank));
  }
});
