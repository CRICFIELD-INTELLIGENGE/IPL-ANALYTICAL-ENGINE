import { test } from "node:test";
import assert from "node:assert/strict";
import { activeFilterKeys } from "./stats-scope";
import { defaultAnalyticsFilters } from "./store";

test("defaults narrow nothing on either layout", () => {
  assert.deepEqual(activeFilterKeys(defaultAnalyticsFilters, true), []);
  assert.deepEqual(activeFilterKeys(defaultAnalyticsFilters, false), []);
});

test("filters the old mobile check missed now narrow the mobile view (no career totals under them)", () => {
  for (const [k, v] of [["nationality", "overseas"], ["home_away", "Home"], ["playoff", "Playoffs"], ["required_rr", "12+"], ["batterHandedness", "Left"]] as const) {
    assert.deepEqual(activeFilterKeys({ ...defaultAnalyticsFilters, [k]: v }, true), [k], k);
  }
});

test("mobile spellings of 'all' do not narrow; desktop-only filters do not narrow mobile", () => {
  assert.deepEqual(activeFilterKeys({ ...defaultAnalyticsFilters, innings: "Innings", fieldingPosition: "All Areas", pressure_state: "All" }, true), []);
  const f = { ...defaultAnalyticsFilters, seasonFrom: "2018", overRange: "16-20" };
  assert.deepEqual(activeFilterKeys(f, true), []);
  assert.deepEqual(activeFilterKeys(f, false), ["seasonFrom", "overRange"]);
});
