import { test } from "node:test";
import assert from "node:assert/strict";
import { navigatorSnapshot, POSITIONS, CREDIBLE } from "../src/services/auction-2027/navigator";
import { BENCH_BONUS } from "../src/services/auction-2027/benchmark";

const snap = navigatorSnapshot();

test("navigator covers every position with ranked, credible-counted candidates", () => {
  assert.ok(snap, "snapshot builds");
  assert.equal(snap!.positions.length, POSITIONS.length);
  for (const p of snap!.positions) {
    assert.equal(p.credible, p.candidates.filter((c) => c.fit >= CREDIBLE).length, p.id);
    assert.equal(p.byTier.capped + p.byTier.uncapped + p.byTier.emerging, p.credible, p.id);
    // Order is fit plus the owner benchmark bonus: a row can precede a higher fit by at most the largest bonus.
    for (let i = 1; i < p.candidates.length; i++) assert.ok(p.candidates[i - 1].fit + BENCH_BONUS[0] >= p.candidates[i].fit, `${p.id} sorted`);
    for (const c of p.candidates) assert.ok(snap!.players[c.listSrNo], `${p.id} player ${c.listSrNo} present`);
  }
});

test("advice follows its stated rules", () => {
  for (const p of snap!.positions) for (const c of p.candidates) {
    const me = snap!.players[c.listSrNo];
    if (c.fit < CREDIBLE) assert.equal(c.advice, "Selective", `${me.name} below credible line`);
    if (c.advice === "Uncapped alternative") assert.ok(me.capped === "Capped" && me.price.p50 >= 200, `${me.name} capped and ₹2 Cr+`);
    if (c.advice === "Buy early") assert.ok(c.rank <= 3, `${me.name} top-3`);
  }
});
