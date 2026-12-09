import { test } from "node:test";
import assert from "node:assert/strict";
import { sumSeasons } from "./season-dna";
import type { SeasonDnaRow } from "./franchise-intelligence-api";

const ov = (o: number) => Array.from({ length: 20 }, (_, i) => (i === o ? 6 : 0));
const rows: SeasonDnaRow[] = [
  [2016, "RCB", [16, 973, 640, 121, 180, 32, 300, 220, 500, 300, 173, 120, 12], null],
  [2017, "RCB", [10, 308, 252, 30, 90, 20, 100, 90, 150, 120, 58, 42, 10], [2, 12, 18, 1, 4, 1, 30, 0, 12, 0, ov(14)]],
  [2018, "MI", [5, 100, 80, 10, 30, 30, 0, 0, 60, 50, 40, 30, 5], null],
];

test("one season, a range and every season add up the right rows", () => {
  const one = sumSeasons(rows, 2016, 2016);
  assert.equal(one.length, 1);
  assert.equal(one[0].batting!.runs, 973);
  assert.equal(one[0].batting!.sr, 152);
  const range = sumSeasons(rows, 2016, 2017);
  assert.equal(range[0].batting!.runs, 1281);
  assert.equal(range[0].batting!.innings, 26);
  assert.equal(range[0].bowling!.overs, 2);
  assert.equal(range[0].bowling!.econ, 9);
  assert.equal(range[0].bowling!.overHeatmap[14], 1);
  const all = sumSeasons(rows, 2008, 2026);
  assert.deepEqual(all.map((e) => e.team), ["RCB", "MI"]);
  assert.equal(all[1].batting!.ppSR, null); // no powerplay balls
});
