import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import { getFranchiseStrategy } from "../src/services/auction-plan/franchise-strategy";
import { buildWarRoomState } from "../src/services/auction-plan/war-room-engine";
import { allocateNominations, type NominationCandidate, type NominationDepartmentInput } from "../src/services/auction-plan/nominations";

test("nominations follow auction procedure and the allowance for every franchise", () => {
  const st = buildState([]);
  for (const team of TEAMS) {
    const cutoff = getFranchiseStrategy(team).regularWindowMaxLot;
    const wr = buildWarRoomState(team, st);
    const requested = wr.nominations.flatMap((n) => n.candidates.filter((c) => c.requested));
    assert.ok(requested.length <= wr.nominationRequestsRemaining, `${team} over allowance`);
    assert.equal(new Set(requested.map((c) => c.srNo)).size, requested.length, `${team} duplicate request`);
    for (const n of wr.nominations) {
      assert.equal(n.assignedRequests, n.candidates.filter((c) => c.requested).length, `${team}/${n.id}`);
      assert.ok(n.candidates.length <= 4);
      for (const c of n.candidates) {
        // Before the auction, only never-presented lots after the regular-window cutoff are nominable.
        assert.equal(c.poolStatus, "fresh_accelerated", `${team} ${c.name}`);
        assert.ok(c.srNo > cutoff, `${team} nominated regular-window lot ${c.srNo} ${c.name}`);
        if (c.requested) assert.ok(c.baseFeasible, `${team} requested unaffordable ${c.name}`);
      }
      if (n.priority === "Fulfilled") assert.equal(n.assignedRequests, 0);
    }
  }
});

test("an earlier unsold player becomes a recall candidate, never a fresh one", () => {
  const p = ctx().players.find((x) => x.listSrNo === 26)!; // Trent Boult, regular window
  const st = buildState([{ type: "unsold", srNo: p.listSrNo }]);
  const all = TEAMS.flatMap((t) => buildWarRoomState(t, st).nominations.flatMap((n) => n.candidates)).filter((c) => c.srNo === p.listSrNo);
  assert.ok(all.length > 0, "Boult should appear for at least one pace mandate");
  for (const c of all) assert.equal(c.poolStatus, "unsold_recall");
});

test("joint allocation favours unresolved priority over department size and respects the allowance", () => {
  const cand = (srNo: number, fit: number, extra: Partial<NominationCandidate> = {}): NominationCandidate =>
    ({ srNo, name: `P${srNo}`, set: "X", reserveLakh: 30, expectedLakh: 50, fit, poolStatus: "fresh_accelerated", baseFeasible: true, rivalDemand: 0, note: "", ...extra });
  const dept = (id: string, priority: string, extra: Partial<NominationDepartmentInput> = {}): NominationDepartmentInput =>
    ({ id, label: id, priority, filled: false, openSlots: 1, regularSupplyLeft: 0, maxBidLakh: 100, match: () => ({ eligible: true, fitScore: 0 }), ...extra });
  const out = allocateNominations([
    { input: dept("big_budget_p2", "P2", { maxBidLakh: 5000 }), pool: [cand(1, 90)] },
    { input: dept("p0", "P0"), pool: [cand(2, 70), cand(3, 65)] },
    { input: dept("filled", "P0", { filled: true }), pool: [cand(4, 99)] },
    { input: dept("unaffordable", "P0"), pool: [cand(5, 95, { baseFeasible: false })] },
  ], 2);
  assert.equal(out.get("p0")?.[0].srNo, 2, "P0 gets the first request");
  assert.equal(out.has("filled"), false);
  assert.equal(out.has("unaffordable"), false);
  assert.equal([...out.values()].flat().length, 2);
});
