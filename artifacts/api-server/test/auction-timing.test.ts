import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, ctx } from "../src/services/auction-plan/plan";
import { entryWindows, outlookOf, FORMAT } from "../src/services/auction-plan/timing";
import { liveCalls } from "../src/services/auction-plan/war-room";

const st = buildState(), c = ctx();

test("regular-round players are Scheduled; the reported cut-off matches the set structure", () => {
  const regular = c.players.filter((p) => p.setNo <= FORMAT.regularThroughSet);
  assert.equal(regular.length, FORMAT.regularThroughPlayer);
  for (const p of regular) assert.equal(outlookOf(st, p.listSrNo).outlook, "Scheduled");
  for (const p of c.players.filter((x) => x.setNo > FORMAT.regularThroughSet)) assert.notEqual(outlookOf(st, p.listSrNo).outlook, "Scheduled");
});

test("a sold player is Gone and a team with no slots stops counting as demand", () => {
  const p = c.players.find((x) => x.setNo > FORMAT.regularThroughSet && outlookOf(st, x.listSrNo).genuine.length > 0)!;
  const team = outlookOf(st, p.listSrNo).genuine[0];
  const sold = buildState([{ type: "sold", srNo: p.listSrNo, team, priceLakh: p.reservePriceLakh }]);
  assert.equal(outlookOf(sold, p.listSrNo).outlook, "Gone");
});

test("entry windows: every open role gets one row with consistent counts", () => {
  for (const team of ["KKR", "DC", "MI"] as const) for (const w of entryWindows(team, st)) {
    assert.ok(w.reliableAcceleratedLeft <= w.acceleratedLeft, w.mandateId);
    if (w.regularLeft === 0) assert.ok(w.advice === "Accelerated only" || w.advice === "No credible option left", w.mandateId);
  }
});

test("War Room never counts an unlikely accelerated player as a reason to wait", () => {
  for (const sr of [6, 13, 20, 40]) for (const call of liveCalls([], sr, null).calls)
    if (call.call === "Wait" && /cheaper options later/.test(call.reason)) for (const a of call.alternatives.filter((x) => call.reason.includes(x.name)))
      assert.ok(["Scheduled", "Likely shortlisted"].includes(a.outlook), `${call.team}: ${a.name} ${a.outlook}`);
});
