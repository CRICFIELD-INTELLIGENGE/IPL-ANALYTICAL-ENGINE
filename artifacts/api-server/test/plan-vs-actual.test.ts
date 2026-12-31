import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState } from "../src/services/auction-plan/plan";
import { planVsActual } from "../src/services/auction-plan/plan-vs-actual";

test("a purchase is ranked against our pre-auction list, and our pick shows who took it", () => {
  const before = planVsActual(buildState([])).teams.find((t) => t.team === "CSK")!.roles.find((r) => r.id === "ind_spin_ar")!;
  assert.equal(before.expected[0]!.rank, 1);
  const [first, second] = before.expected;
  const after = planVsActual(buildState([
    { type: "sold", srNo: second!.srNo, team: "CSK", priceLakh: 200 },
    { type: "sold", srNo: first!.srNo, team: "MI", priceLakh: 300 },
  ])).teams.find((t) => t.team === "CSK")!.roles.find((r) => r.id === "ind_spin_ar")!;
  assert.deepEqual(after.bought.map((b) => b.rank), [2]);
  assert.equal(after.expected[0]!.soldTo?.team, "MI");
});
