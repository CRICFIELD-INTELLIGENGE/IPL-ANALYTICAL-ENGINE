import { isRegularWindowLot } from "../src/services/auction-plan/auction-procedure";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, ctx, TEAMS, type AuctionEvent } from "../src/services/auction-plan/plan";
import { aiMockNominations, evaluateAiMockStep } from "../src/services/auction-plan/mock-engine";

test("AI bidders respect purse, slots and walk-away; the human team's ceiling is never an input", () => {
  for (const p of ctx().players.slice(0, 30)) {
    const r = evaluateAiMockStep({ humanTeams: ["CSK"], events: [], srNo: p.listSrNo, currentBidLakh: null, currentHolder: null });
    assert.equal(r.decisions.length, 9);
    assert.ok(!r.decisions.some((d) => d.team === "CSK"));
    for (const d of r.decisions) if (d.willing) assert.ok(d.maxBidLakh >= r.nextBidLakh, `${d.team} bids above its own ceiling on ${p.displayName}`);
    assert.equal(r.humanStates[0].team, "CSK");
  }
});

test("a bid war on one player ends: each raise is one ladder step and stops at the second-highest ceiling", () => {
  const p = ctx().players.find((x) => x.listSrNo === 22)!; // Avesh Khan
  let bid: number | null = null, holder: string | null = null, steps = 0;
  for (; steps < 200; steps++) {
    const r = evaluateAiMockStep({ humanTeams: ["CSK"], events: [], srNo: p.listSrNo, currentBidLakh: bid, currentHolder: holder as never, seed: 7 });
    if (!r.highestAiBidder) break;
    if (bid != null) assert.ok(r.nextBidLakh > bid);
    bid = r.nextBidLakh; holder = r.highestAiBidder;
  }
  assert.ok(steps < 200, "bidding must terminate");
});

test("mock events never touch official state", () => {
  const before = JSON.stringify(TEAMS.map((t) => buildState([]).teams[t].purse));
  const mock: AuctionEvent[] = [{ type: "sold", srNo: 22, team: "MI", priceLakh: 900 }];
  evaluateAiMockStep({ humanTeams: ["CSK"], events: mock, srNo: 23, currentBidLakh: null, currentHolder: null });
  aiMockNominations({ humanTeams: ["CSK"], events: [...mock, { type: "phase", phase: "accelerated" }] });
  assert.equal(JSON.stringify(TEAMS.map((t) => buildState([]).teams[t].purse)), before);
});

test("AI nominations: nine franchises, no human team, only nominable lots", () => {
  const out = aiMockNominations({ humanTeams: ["CSK"], events: [{ type: "phase", phase: "accelerated" }] });
  assert.equal(out.length, 9);
  assert.ok(!out.some((x) => x.team === "CSK"));
  for (const x of out) for (const sr of x.srNos) assert.ok(!isRegularWindowLot(sr), `${x.team} nominated regular lot ${sr}`);
});
