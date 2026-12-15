// Plan A-D as jointly chosen, financially coherent target sets.
import { floorToLadder } from "../src/services/auction-plan/plan";
import { test } from "node:test";
import assert from "node:assert/strict";
import { optimiseCombo } from "../src/services/auction-plan/combo";
import { buildState, originalPlanA, PLAN_KEYS, PLAN_POLICY, TEAMS, teamPlan, type AuctionEvent, type PlanKey } from "../src/services/auction-plan/plan";

const c = (srNo: number, score: number, p50: number, extra: Partial<{ overseas: boolean; reach: number }> = {}) => ({ srNo, score, p50, overseas: false, reach: 1, ...extra });

test("optimiser: one player per role, budget and overseas slots respected, better cricketer wins when affordable", () => {
  // Player 1 fits both roles; he can fill only one.
  const r = optimiseCombo({ budgetLakh: 1000, overseasSlots: 1, roles: [
    { id: "R1", priority: "P0", cands: [c(1, 80, 400), c(2, 60, 100)] },
    { id: "R2", priority: "P0", cands: [c(1, 78, 400), c(3, 65, 150)] },
  ] });
  assert.notEqual(r.picks.get("R1"), r.picks.get("R2"));
  assert.ok(r.spendLakh <= 1000);
  // Budget forces a choice: the better combined squad, not the cheapest.
  const tight = optimiseCombo({ budgetLakh: 600, overseasSlots: 2, roles: [
    { id: "A", priority: "P0", cands: [c(10, 75, 500), c(11, 60, 50)] },
    { id: "B", priority: "P1", cands: [c(12, 70, 450), c(13, 55, 40)] },
  ] });
  assert.equal(tight.picks.get("A"), 10, "the P0 star is bought, the P1 role takes its value option");
  assert.equal(tight.picks.get("B"), 13);
  // Overseas cap.
  const os = optimiseCombo({ budgetLakh: 5000, overseasSlots: 1, roles: [
    { id: "X", priority: "P0", cands: [c(20, 80, 100, { overseas: true }), c(21, 60, 100)] },
    { id: "Y", priority: "P0", cands: [c(22, 80, 100, { overseas: true }), c(23, 60, 100)] },
  ] });
  assert.equal([os.picks.get("X"), os.picks.get("Y")].filter((x) => x === 20 || x === 22).length, 1);
  // A player who is never called is not planned ahead of one who is.
  const called = optimiseCombo({ budgetLakh: 1000, overseasSlots: 1, roles: [{ id: "Z", priority: "P1", cands: [c(30, 70, 50, { reach: 0.05 }), c(31, 60, 60)] }] });
  assert.equal(called.picks.get("Z"), 31);
});

test("every plan of every team: planned targets affordable, purse reconciles, uncommitted money explained", () => {
  const st = buildState();
  for (const t of TEAMS) for (const k of PLAN_KEYS) {
    const p = teamPlan(t, st, "balanced", null, k);
    assert.equal(p.budgetPolicy.selected.key, PLAN_POLICY[k].key, `${t} ${k} budget split`);
    const planned = p.mandates.filter((m) => m.status === "open" && m.planned !== false && m.plans[0]);
    const spend = planned.reduce((a, m) => a + m.plans[0].market.p50, 0);
    assert.ok(spend <= p.selection.budgetLakh, `${t} ${k}: expected spend ${spend} above plan budget ${p.selection.budgetLakh}`);
    for (const m of planned) {
      const x = m.plans[0];
      assert.ok(x.maxBidLakh != null && x.maxBidLakh >= floorToLadder(x.market.p50), `${t} ${k} ${m.req.mandateId}: ${x.name} expected ₹${x.market.p50} L above his ceiling ₹${x.maxBidLakh} L`);
      assert.ok(m.budget!.recommended >= x.market.p50, `${t} ${k} ${m.req.mandateId}: department below his expected price`);
    }
    const r = p.reconcile;
    assert.equal(r.squadFillLakh + r.departmentsLakh + r.marqueeLakh + r.flexibilityLakh, r.purseLakh, `${t} ${k}: purse does not reconcile`);
    assert.ok(r.flexibilityLakh >= 0, `${t} ${k}: allocations exceed purse`);
    if (r.flexibilityLakh > r.purseLakh * 0.2) assert.ok(r.notes.some((n) => n.includes("kept uncommitted")), `${t} ${k}: large uncommitted purse not explained`);
    assert.equal(new Set(planned.map((m) => m.plans[0].srNo)).size, planned.length, `${t} ${k}: a player planned for two roles`);
  }
});

test("plan intents: default = Plan A; B differs; C and D drop contested or lost targets when alternatives exist", () => {
  const st = buildState();
  const picks = (t: (typeof TEAMS)[number], k: PlanKey | null) => new Map(teamPlan(t, st, "balanced", null, k).mandates.filter((m) => m.status === "open" && m.planned !== false && m.plans[0]).map((m) => [m.req.mandateId, m.plans[0].srNo]));
  const mine = (t: string) => (id: string) => id.startsWith(t + "-");
  let bDiffers = 0;
  for (const t of TEAMS) {
    assert.deepEqual([...picks(t, null)], [...picks(t, "A")], `${t}: default plan is not Plan A`);
    const a = picks(t, "A"), b = picks(t, "B"), d = picks(t, "D");
    if ([...b].some(([id, sr]) => a.get(id) !== sr)) bDiffers++;
    const rivalFirst = new Set([...originalPlanA(st)].filter(([id]) => !mine(t)(id)).map(([, sr]) => sr));
    const aSet = new Set(a.values()), bSet = new Set(b.values());
    for (const m of teamPlan(t, st, "balanced", null, "D").mandates) {
      if (m.status !== "open" || m.planned === false || !m.plans[0]) continue;
      const lost = (sr: number) => aSet.has(sr) || bSet.has(sr) || rivalFirst.has(sr);
      if (m.plans.some((x) => x.score >= 50 && !lost(x.srNo))) assert.ok(!lost(d.get(m.req.mandateId)!), `${t} D ${m.req.mandateId}: uses an assumed-lost target while alternatives exist`);
    }
  }
  assert.ok(bDiffers >= 8, `Plan B should differ from Plan A for most teams (got ${bDiffers}/10)`);
});

test("re-plans after outcomes: a missed target is replaced, a premium buy reduces what the rest can spend", () => {
  const base = buildState(), a = teamPlan("CSK", base, "balanced", null, "A");
  const role = a.mandates.find((m) => m.status === "open" && m.planned !== false && m.req.priority === "P0")!;
  const target = role.plans[0];
  // Missed: a rival buys him.
  const miss: AuctionEvent[] = [{ type: "sold", srNo: target.srNo, team: "MI", priceLakh: target.market.p50, source: "scenario" }];
  const after = teamPlan("CSK", buildState(miss), "balanced", null, "A");
  const same = after.mandates.find((m) => m.req.mandateId === role.req.mandateId)!;
  assert.notEqual(same.plans[0]?.srNo, target.srNo, "the lost target is no longer planned");
  // Bought at a premium: the purse left shrinks and the other roles still fit inside it.
  const buy: AuctionEvent[] = [{ type: "sold", srNo: target.srNo, team: "CSK", priceLakh: Math.round(target.market.p90 * 1.2), source: "scenario" }];
  const bought = teamPlan("CSK", buildState(buy), "balanced", null, "A");
  assert.equal(bought.mandates.find((m) => m.req.mandateId === role.req.mandateId)!.status, "filled");
  assert.ok(bought.reconcile.purseLakh < a.reconcile.purseLakh);
  assert.ok(bought.reconcile.flexibilityLakh >= 0);
});
