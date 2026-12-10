import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry } from "../src/services/auction-2027/registry";
import { valuationFor } from "../src/services/auction-2027/valuation";
import { marketFor, canonicalPrice } from "../src/services/auction-nexus/market";

test("canonical price: model/editorial priors are published as priced, the simulation only for history priors", () => {
  assert.deepEqual(canonicalPrice({ source: "model", median: 496, low: 180, high: 2040 }, { p10: 220, p50: 900, p90: 2700 }, 30), { p10: 180, p50: 496, p90: 2040, basis: "model" });
  assert.equal(canonicalPrice({ source: "history", median: 60, low: 30, high: 150 }, { p10: 30, p50: 45, p90: 120 }, 30).basis, "simulation");
  assert.equal(canonicalPrice({ source: "history", median: 60, low: 30, high: 150 }, null, 30).basis, "reserve");
  assert.equal(canonicalPrice({ source: "model", median: 10, low: 5, high: 40 }, null, 30).p50, 30, "never below reserve");
});

test("every official-list player has a separated valuation with an explanation from model outputs", () => {
  const reg = getRegistry()!;
  for (const p of reg.players) {
    const v = valuationFor(p), m = marketFor(p);
    assert.equal(v.priceIfSold.p50, m.p50, `${p.displayName}: one price everywhere`);
    assert.ok(v.priceIfSold.p10 <= v.priceIfSold.p50 && v.priceIfSold.p50 <= v.priceIfSold.p90);
    assert.ok(v.priceIfSold.p50 >= p.reservePriceLakh);
    assert.ok(v.upsideLakh >= v.priceIfSold.p50 || v.priceIfSold.basis === "reserve");
    assert.ok(v.explanation.length >= 2);
    if (v.priceIfSold.basis === "reserve") assert.match(v.explanation[0], /not a prediction|No price forecast/, `${p.displayName}: reserve must not read as a forecast`);
    assert.equal(v.soldProbability.validated, false);
  }
});

test("audit cases: Shahrukh Khan is priced at his model value, Ben Stokes is bid on and his availability is shown apart", () => {
  const reg = getRegistry()!, by = (n: string) => reg.players.find((p) => p.displayName === n)!;
  const srk = valuationFor(by("Shahrukh Khan"));
  assert.equal(srk.priceIfSold.basis, "model");
  assert.ok(srk.priceIfSold.p50 < 900, `SRK ${srk.priceIfSold.p50} is no longer the simulated ₹9 Cr`);
  assert.ok(srk.explanation.some((e) => /previous price/.test(e)));
  const stokes = valuationFor(by("Ben Stokes"));
  assert.equal(stokes.availability.status, "inactive");
  assert.equal(stokes.profile, "comeback");
  assert.ok((stokes.soldProbability.value ?? 0) > 0.5, "a proven player is not dropped from demand for missing recent data");
  assert.ok(stokes.priceIfSold.p50 > by("Ben Stokes").reservePriceLakh);
});
