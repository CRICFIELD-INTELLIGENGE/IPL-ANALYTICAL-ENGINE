// Founder planning scenario: unavailable players leave the actionable pool, limited-availability players are downgraded
// (status, not rank), and every assumption is labelled as a founder assumption rather than an official announcement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { available, buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import { resolveBaseline, AUCTION_AVAILABILITY_OVERRIDES } from "../src/services/auction-plan/baseline";
import { getFranchiseStrategy } from "../src/services/auction-plan/franchise-strategy";
import { departmentPool } from "../src/services/auction-plan/mandate-pool";

const byName = (n: string) => ctx().players.find((p) => p.displayName === n);
const EXCLUDED = ["Jake Fraser-McGurk", "Kusal Mendis", "Daryl Mitchell", "Michael Bracewell", "David Wiese", "Riley Meredith"];

test("excluded auction players keep their identity but are not available or actionable", () => {
  const st = buildState();
  assert.equal(ctx().players.length, 300, "identities preserved");
  for (const n of EXCLUDED) {
    const p = byName(n);
    assert.ok(p, `${n} stays in the registry`);
    assert.equal(available(st, p!.listSrNo), false, `${n} must not be available`);
  }
  const ids = new Set(EXCLUDED.map((n) => byName(n)!.listSrNo));
  for (const t of TEAMS) for (const d of getFranchiseStrategy(t, st.baseline.contingencies).budgetPools) {
    const { pool } = departmentPool(t, st, d.id, d.label, d.essential ? "P0" : "P1");
    for (const e of pool) assert.ok(!ids.has(e.srNo), `${t} ${d.id} recommends an excluded player`);
  }
});

test("an exclusion can be switched back as an explicit scenario toggle", () => {
  const st = buildState([], { rileyMeredithAvailable: true, darylMitchellAvailable: true });
  assert.equal(available(st, byName("Riley Meredith")!.listSrNo), true);
  assert.equal(available(st, byName("Daryl Mitchell")!.listSrNo), true);
});

test("limited-availability players stay available but are downgraded as full-season options", () => {
  const st = buildState();
  for (const n of ["Bevon Jacobs", "Pathum Nissanka", "Wanindu Hasaranga"]) {
    const p = byName(n)!;
    assert.equal(available(st, p.listSrNo), true, `${n} is still biddable`);
    const ov = AUCTION_AVAILABILITY_OVERRIDES[p.listSrNo];
    assert.ok(ov && ov.status === "partial" && ov.factor < 1, `${n} must carry a limited-availability flag`);
  }
});

test("founder assumptions never change the administrative purses by themselves and are labelled as assumptions", () => {
  const base = resolveBaseline();
  assert.equal(base.totals.purseLakh, 30530);
  assert.equal(base.totals.slots, 68);
  assert.equal(base.totals.overseasSlots, 27);
  assert.equal(base.teams.CSK.purseLakh, 3405);
  const retained = base.founderAssumptions.filter((a) => a.kind === "retained_unavailable").map((a) => `${a.team}:${a.player}`).sort();
  assert.deepEqual(retained, ["LSG:Mitchell Marsh", "PBKS:Marco Jansen"]);
  assert.ok(base.founderAssumptions.every((a) => a.basis === "founder_assumption"));
  assert.ok(base.founderAssumptions.some((a) => a.player === "Brydon Carse" && a.kind === "conditional"));
  assert.equal(base.contingencies.cumminsAvailable, true, "Cummins is available");
  assert.equal(base.contingencies.millerAvailable, true, "Miller is available");
  assert.ok(!base.founderAssumptions.some((a) => /Cummins|Miller/.test(a.player)));
});

test("CSK Livingstone: conditional route on the baseline purse, funded slot only when refund and slot release are entered", () => {
  const baseline = getFranchiseStrategy("CSK", { livingstoneAvailable: false });
  const slot = baseline.budgetPools.find((p) => p.id === "os_middle_power");
  assert.ok(slot && slot.initialLakh === 0 && !slot.essential, "no money of its own on the 6-slot baseline");
  assert.equal(baseline.vacancies, 6);

  const c = { livingstoneAvailable: false, livingstoneRefundApproved: true, livingstoneSlotReleased: true };
  assert.ok(!getFranchiseStrategy("CSK", {}).budgetPools.some((p) => p.id === "os_middle_power"), "no replacement while he is in the squad");
  const expanded = getFranchiseStrategy("CSK", c);
  const funded = expanded.budgetPools.find((p) => p.id === "os_middle_power")!;
  assert.ok(funded.initialLakh === 600 && funded.essential);
  assert.equal(expanded.startingPurseLakh, 3405);
  assert.equal(expanded.vacancies, 7);
  assert.equal(expanded.overseasVacancies, 3);
  const b = resolveBaseline(c);
  assert.equal(b.teams.CSK.purseLakh, 3405, "not 13 Cr");
  assert.equal(b.teams.CSK.slots, 7);
  assert.equal(b.teams.CSK.overseasSlots, 3);

  assert.ok(!getFranchiseStrategy("CSK", { livingstoneAvailable: true }).budgetPools.some((p) => p.id === "os_middle_power"));
});

test("the new CSK replacement department resolves to a real overseas candidate pool", () => {
  const st = buildState([], { livingstoneAvailable: false, livingstoneRefundApproved: true, livingstoneSlotReleased: true });
  const d = getFranchiseStrategy("CSK", st.baseline.contingencies).budgetPools.find((p) => p.id === "os_middle_power")!;
  const { requirements, pool } = departmentPool("CSK", st, d.id, d.label, "P0");
  assert.ok(requirements.length > 0, "label must map to a tactical requirement");
  assert.ok(pool.length > 0);
  for (const e of pool) assert.equal(ctx().bySr.get(e.srNo)!.overseas, true);
});
