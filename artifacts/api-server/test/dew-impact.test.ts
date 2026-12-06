import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDewImpact, MIN_GRIP_BALLS, wilson } from "../src/services/decision/dew-impact";
import { isWarehouseReady } from "../src/services/decision/player-profiles";

test("wilson interval matches the textbook value and handles edges", () => {
  assert.deepEqual(wilson(28, 48), [44.3, 71.2]);
  assert.equal(wilson(0, 0), null);
  const [lo, hi] = wilson(5, 5)!;
  assert.ok(lo > 50 && hi === 100);
});

test("dew report is internally consistent at a real ground", { skip: !isWarehouseReady() && "warehouse not available" }, () => {
  const r = buildDewImpact("wankhede-stadium", 5);
  assert.equal(r.venue, "Wankhede Stadium");
  assert.equal(r.seasons[1] - r.seasons[0], 4);
  assert.ok(r.chaseWins <= r.decided && r.decided <= r.matches);
  assert.equal(r.phases.length, 3);
  for (const g of [r.grip.spin, r.grip.pace]) if (g.beyondNoise) assert.ok(g.balls >= MIN_GRIP_BALLS);
  assert.throws(() => buildDewImpact("no-such-ground"), /unknown_venue/);
});
