import { isRegularWindowLot } from "../src/services/auction-plan/auction-procedure";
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
      for (const c of n.candidates) {
        // Before the auction, only never-presented lots after the regular-window cutoff are nominable.
        assert.equal(c.poolStatus, "fresh_accelerated", `${team} ${c.name}`);
        assert.ok(!isRegularWindowLot(c.srNo, cutoff), `${team} nominated regular-window lot ${c.srNo} ${c.name}`);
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
    ({ srNo, name: `P${srNo}`, set: "X", reserveLakh: 30, expectedLakh: 50, fit, poolStatus: "fresh_accelerated", baseFeasible: true, rivalDemand: 0, note: "", tier: "exact", availableRank: 1, ...extra });
  const dept = (id: string, priority: string, extra: Partial<NominationDepartmentInput> = {}): NominationDepartmentInput =>
    ({ id, label: id, priority, filled: false, openSlots: 1, regularSupplyLeft: 0, maxBidLakh: 100, match: () => ({ eligible: true, fitScore: 0 }), ...extra });
  const out = allocateNominations([
    { input: dept("big_budget_p2", "P2", { maxBidLakh: 5000 }), pool: [cand(1, 90)] },
    { input: dept("p0", "P0"), pool: [cand(2, 70), cand(3, 65, { availableRank: 2 })] },
    { input: dept("filled", "P0", { filled: true }), pool: [cand(4, 99)] },
    { input: dept("unaffordable", "P0"), pool: [cand(5, 95, { baseFeasible: false })] },
  ], 2);
  assert.equal(out.get("p0")?.[0].srNo, 2, "P0 gets the first request");
  assert.equal(out.has("filled"), false);
  assert.equal(out.has("unaffordable"), false);
  assert.equal([...out.values()].flat().length, 2);
});

test("a nationality-flexible role closes on either route (DC opener: Indian DC-01 or overseas DC-02)", async () => {
  const { alternativeRoutesOf } = await import("../src/services/auction-plan/requirement");
  const c = ctx();
  const q1 = c.reqs.get("DC")!.find((q) => q.mandateId === "DC-01")!;
  const opener = [...c.suit.get("DC-01")!.entries()].sort((a, b) => b[1].score - a[1].score)[0][0];
  const p = c.bySr.get(opener)!;
  const st = buildState([{ type: "sold", srNo: opener, team: "DC", priceLakh: Math.max(p.reservePriceLakh, 100) }]);
  const closed = Object.entries(st.teams.DC.filled).filter(([, sr]) => sr === opener).map(([id]) => id).sort();
  assert.ok(q1 && alternativeRoutesOf("DC-01").includes("DC-02"));
  assert.deepEqual(closed, ["DC-01", "DC-02"], `${p.displayName} closed ${closed}`);
  assert.equal(st.teams.DC.bought.length, 1, "one purchase, one spend");
});

test("Price Lab clears like an English auction among genuine bidders (no fixed bidder multipliers)", async () => {
  const { priceLabCollectiveProfile } = await import("../src/services/auction-plan/collective-intel");
  const { nextBid } = await import("../src/services/auction-nexus/engine");
  const st = buildState([]);
  let multi = 0;
  for (const p of ctx().players.slice(0, 120)) {
    const r = priceLabCollectiveProfile(st, p.listSrNo);
    if (!r) continue;
    const active = r.bidders.filter((b) => b.demandLevel === "active_bidding" || b.demandLevel === "feasible_bidding");
    assert.ok(r.conservativeValuationLakh <= r.centralEstimateLakh && r.centralEstimateLakh <= r.competitiveUpsideLakh, p.displayName);
    assert.ok(r.centralEstimateLakh >= p.reservePriceLakh, p.displayName);
    const ceil = active.map((b) => b.strategicCeilingLakh).sort((a, b) => b - a);
    if (ceil.length < 2) assert.equal(r.centralEstimateLakh, p.reservePriceLakh, `${p.displayName} alone clears at reserve`);
    else { multi++; assert.equal(r.centralEstimateLakh, Math.max(p.reservePriceLakh, Math.min(ceil[0], nextBid(ceil[1]))), p.displayName); }
    assert.equal(r.probabilityBasis, "scenario_based_estimate");
  }
  assert.ok(multi > 0, "some contested players");
});
