import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, TEAMS } from "../src/services/auction-plan/plan";
import { buildWarRoomState } from "../src/services/auction-plan/war-room-engine";
import { NOT_RECOMMENDED } from "../src/services/auction-plan/not-recommended";
test("no unavailable player is recommended to any team", () => {
  for (const t of TEAMS) {
    const w: any = buildWarRoomState(t, buildState([]));
    const srs = [...w.rankings, ...w.nominations.flatMap((n: any) => n.candidates), ...w.assuranceReport.departments.flatMap((d: any) => d.pool)].map((x: any) => x.srNo);
    assert.deepEqual(srs.filter((s) => NOT_RECOMMENDED.has(s)), [], t);
  }
});
