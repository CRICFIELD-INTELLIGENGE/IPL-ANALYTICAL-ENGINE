import test from "node:test";
import assert from "node:assert/strict";
import { canonicalForIntel, canonicalForPool, canonicalMandates, franchiseSlots } from "../src/services/auction-plan/mandate-ids";
import { getFranchiseStrategy } from "../src/services/auction-plan/franchise-strategy";
import { departmentPool } from "../src/services/auction-plan/mandate-pool";
import { buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import intel from "../data/retention/franchise-intelligence-2027.json";

// Default, then the what-if contingency toggles.
const ROUTES = [{}, { millerAvailable: false, cumminsAvailable: false, marshSlotReleased: false }];

test("every mandate of all ten teams has a pool, unique id, role and a sensible candidate list", () => {
  const st = buildState(), ids = new Set<string>();
  for (const c of ROUTES) for (const t of TEAMS) {
    const s = getFranchiseStrategy(t, c);
    const list = canonicalMandates(t, c);
    assert.equal(list.length, franchiseSlots(t, c).length);
    assert.equal(new Set(list.map((m) => m.id)).size, list.length, `${t} duplicate id`);
    for (const p of s.budgetPools) assert.ok(canonicalForPool(t, p.id, c).length, `${t} ${p.id} has no mandate`);
    for (const m of list) {
      ids.add(m.id);
      assert.ok(s.budgetPools.some((p) => p.id === m.poolId) || m.poolId === "os_middle_power", `${m.id} pool ${m.poolId}`);
      if (m.id === "KKR.OS_DEPTH") continue; // no role to match on
      const { pool } = departmentPool(t, st, m.poolId, m.role, m.priority);
      assert.ok(pool.length >= 3, `${m.id} pool ${pool.length}`);
      if (m.nationality !== "ANY") for (const e of pool.slice(0, 10)) assert.equal(ctx().bySr.get(e.srNo)!.overseas, m.nationality === "OS", `${m.id} nationality`);
    }
  }
  for (const id of ["MI.OS_PACE_AR_PRIMARY", "MI.IND_WRIST_SPIN", "CSK.IND_FRONTLINE_PACE", "CSK.IND_SPIN_AR_NO7", "SRH.OS_OPENER", "KKR.IND_MIDDLE_ORDER_STARTER"]) assert.ok(ids.has(id), id);
});

test("available players create no replacement mandate by default", () => {
  assert.ok(!canonicalMandates("DC").some((m) => /FINISHER/.test(m.id)));
  assert.equal(canonicalMandates("SRH").length, 7);
  assert.ok(!canonicalMandates("CSK").some((m) => m.id === "CSK.OS_MIDDLE_ORDER_POWER"), "Livingstone stays in the squad");
  assert.ok(canonicalMandates("CSK", { livingstoneAvailable: false }).some((m) => m.id === "CSK.OS_MIDDLE_ORDER_POWER" && m.normalBudgetLakh === 600));
});

test("budgets reconcile with each purse on every route", () => {
  for (const c of ROUTES) for (const t of TEAMS) {
    const s = getFranchiseStrategy(t, c);
    const spend = s.budgetPools.reduce((a, p) => a + p.initialLakh, 0);
    if (t !== "LSG" && t !== "CSK") assert.equal(spend + s.unallocatedReserveLakh, s.startingPurseLakh, `${t} pools`);
    assert.equal(s.regularEnvelopeLakh + s.acceleratedReserveLakh, s.startingPurseLakh, `${t} envelopes`);
  }
});

test("intelligence-file ids map by meaning, not by the pool id they resemble", () => {
  assert.equal(canonicalForIntel("MI", "MI-01"), "MI.IND_WRIST_SPIN");
  assert.deepEqual(canonicalForPool("MI", "MI-01"), ["MI.OS_PACE_AR_PRIMARY"]);
  for (const t of (intel as unknown as { teams: { team: (typeof TEAMS)[number]; mandates: { id: string }[] }[] }).teams)
    for (const m of t.mandates) assert.ok(canonicalForIntel(t.team, m.id), m.id);
});
