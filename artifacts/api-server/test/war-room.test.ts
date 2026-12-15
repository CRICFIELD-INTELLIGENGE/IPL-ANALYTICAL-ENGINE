import { test } from "node:test";
import assert from "node:assert/strict";
import { liveCalls } from "../src/services/auction-plan/war-room";
import { ctx, buildState } from "../src/services/auction-plan/plan";

const sr = (n: string) => [...ctx().bySr.values()].find((p) => p.displayName === n)!.listSrNo;

test("one call per franchise; max bids respect purse after the ₹30 L floor for other slots", () => {
  const r = liveCalls([], sr("Deepak Chahar"), null);
  assert.equal(r.calls.length, 10);
  for (const c of r.calls) if (c.maxBidLakh != null) assert.ok(c.maxBidLakh <= c.state.purse - 30 * Math.max(0, c.state.slots - 1), c.team);
});

test("a bid past a team's walk-away turns Attack into Pivot or Skip", () => {
  const low = liveCalls([], sr("Deepak Chahar"), null).calls.find((c) => c.team === "CSK")!;
  assert.equal(low.call, "Attack");
  const high = liveCalls([], sr("Deepak Chahar"), low.maxBidLakh! + 50).calls.find((c) => c.team === "CSK")!;
  assert.ok(high.call === "Pivot" || high.call === "Skip", high.call);
});

test("a recorded sale updates purse, slots and fills the role; the player can't be called again", () => {
  const ch = sr("Deepak Chahar");
  const before = liveCalls([], sr("Avesh Khan"), null).calls.find((c) => c.team === "CSK")!;
  const after = liveCalls([{ type: "sold", srNo: ch, team: "CSK", priceLakh: 600 }], sr("Avesh Khan"), null).calls.find((c) => c.team === "CSK")!;
  assert.equal(after.state.purse, before.state.purse - 600);
  assert.equal(after.state.slots, before.state.slots - 1);
  assert.equal(after.state.openMandates, before.state.openMandates - 1);
  assert.throws(() => liveCalls([{ type: "sold", srNo: ch, team: "CSK", priceLakh: 600 }], ch, null), /already sold/);
});

test("a team with no overseas slot left skips an overseas player", () => {
  const st = buildState();
  const os = [...ctx().bySr.values()].filter((p) => p.overseas && st.status.get(p.listSrNo) === "not_presented");
  const team = "GT";
  const before = liveCalls([], os[0].listSrNo, null).calls.find((c) => c.team === team)!;
  const fill = os.slice(1, 1 + before.state.overseasSlots).map((p) => ({ type: "sold" as const, srNo: p.listSrNo, team: team as "GT", priceLakh: p.reservePriceLakh }));
  const after = liveCalls(fill, os[0].listSrNo, null).calls.find((c) => c.team === team)!;
  assert.equal(after.call, "Skip");
  assert.match(after.reason, /slot/);
});
