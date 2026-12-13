// Marquee fund spent once, one position per player, presentation outcomes, scenario demand price, Buy Now separate from rank.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, ctx, effectiveDemand, marketAt, marketOf, resolvedPlanA, teamPlan, TEAMS } from "../src/services/auction-plan/plan";
import { ledger } from "../src/services/auction-plan/target-ledger";
import { buildInputs } from "../src/services/auction-nexus/build";
import { DEFAULT_CONFIG, rng, runOnce } from "../src/services/auction-nexus/engine";

const by = (n: string) => ctx().players.find((p) => p.displayName === n)!;

test("marquee: one shared fund, reduced once by a marquee buy, never above the purse", () => {
  const base = buildState();
  for (const t of TEAMS) for (const s of ["aggressive", "hybrid"] as const) {
    const p = teamPlan(t, base, s);
    assert.ok(p.purse.allocatedLakh <= p.purse.spendableLakh + 1, `${t} ${s} allocates within spendable purse`);
  }
  const a0 = teamPlan("LSG", base, "aggressive")!.marquee!;
  const stokes = by("Ben Stokes"), st = buildState([{ type: "sold", srNo: stokes.listSrNo, team: "LSG", priceLakh: 1500 }]);
  const a1 = teamPlan("LSG", st, "aggressive")!.marquee!;
  assert.ok(a0.open.length >= 2 && a1.spentLakh > 0, "the buy is charged to the fund");
  assert.ok(a1.fundLakh <= Math.max(0, a0.fundLakh - a1.spentLakh), "fund shrinks by what was spent, not re-created");
  assert.ok(a1.open.length === a0.open.length - 1, "the bought department leaves the pot");
});

test("one player fills one of a team's positions", () => {
  const st = buildState(), a = resolvedPlanA(st);
  for (const t of TEAMS) {
    const ids = (ctx().reqs.get(t) ?? []).map((q) => a.get(q.mandateId)).filter((x) => x != null);
    assert.equal(new Set(ids).size, ids.length, `${t} has no player as first choice for two roles`);
  }
});

test("presentation mode: three outcomes per player, regular rounds stop at the cutoff", () => {
  const { lots, teams } = buildInputs();
  const res = runOnce(lots, teams, { ...DEFAULT_CONFIG, regularThrough: 87 }, rng(3));
  assert.deepEqual(res.violations, []);
  assert.equal(new Set(res.sales.map((s) => s.id)).size, lots.length, "every player has exactly one outcome");
  assert.ok(res.sales.every((s) => s.round !== "main" || s.id <= 87), "no player after 87 is called in the regular rounds");
  assert.ok(res.sales.some((s) => s.round === "unpresented"), "some later players are never presented");
});

test("scenario price follows effective demand; official state keeps the canonical price", () => {
  const base = buildState(), hope = by("Shai Hope");
  assert.deepEqual(marketAt(base, hope).p50, marketOf(hope).p50);
  const st = buildState([{ type: "sold", srNo: by("Pathum Nissanka").listSrNo, team: "SRH", priceLakh: 800 }, { type: "sold", srNo: by("Jake Fraser-McGurk").listSrNo, team: "DC", priceLakh: 600 }]);
  const d0 = effectiveDemand(base, hope.listSrNo), d1 = effectiveDemand(st, hope.listSrNo);
  if (d1 < d0) assert.ok(marketAt(st, hope).p50 < marketOf(hope).p50, "less demand, lower expected price");
  assert.ok(marketAt(st, hope).p50 >= hope.reservePriceLakh);
});

test("Buy Now is its own call: rank order is unchanged", () => {
  const L = ledger();
  for (const r of L.roles) {
    assert.deepEqual(r.list.map((e) => e.rank), r.list.map((_, i) => i + 1), `${r.roleId} keeps its preference order`);
    assert.ok(r.list.every((e) => e.buyNow), `${r.roleId} has a Buy Now call per player`);
  }
});
