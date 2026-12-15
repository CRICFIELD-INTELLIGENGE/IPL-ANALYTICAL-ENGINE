import { test } from "node:test";
import assert from "node:assert/strict";
import { canPresent, mergeNominations, nextLot, raiseFrom, settle, type MockEv } from "./mock-auction";

const lots = [1, 2, 3, 90, 91];

test("regular window runs lots in order up to the cutoff, then hands over to the accelerated round", () => {
  assert.deepEqual(nextLot(lots, [], 3), { srNo: 1, recall: false });
  const ev: MockEv[] = [{ type: "sold", srNo: 1, team: "MI", priceLakh: 200 }, { type: "unsold", srNo: 2 }, { type: "unsold", srNo: 3 }];
  assert.deepEqual(nextLot(lots, ev, 3), { advanceTo: "accelerated" });
});

test("accelerated round: nominated fresh lots and one recall per unsold player, never a sold one", () => {
  const ev: MockEv[] = [
    { type: "sold", srNo: 1, team: "MI", priceLakh: 200 }, { type: "unsold", srNo: 2 },
    { type: "phase", phase: "accelerated" }, { type: "nominated", srNos: [1, 90, 2] },
  ];
  assert.deepEqual(nextLot(lots, ev, 3), { srNo: 90, recall: false });
  ev.push({ type: "unsold", srNo: 90 });
  assert.deepEqual(nextLot(lots, ev, 3), { srNo: 2, recall: true });
  ev.push({ type: "unsold", srNo: 2 });
  assert.equal(canPresent(ev, 2, "accelerated"), false, "a recall happens once");
  assert.deepEqual(nextLot(lots, ev, 3), { advanceTo: "complete" });
});

test("ladder, settlement and nomination merge", () => {
  assert.equal(raiseFrom(null, 75), 75);
  assert.equal(raiseFrom(95, 75), 100);
  assert.equal(raiseFrom(480, 75), 500);
  assert.deepEqual(settle(5, null, 120), { type: "unsold", srNo: 5 });
  assert.deepEqual(settle(5, "RR", 120), { type: "sold", srNo: 5, team: "RR", priceLakh: 120 });
  assert.deepEqual(mergeNominations([{ team: "A", srNos: [9, 8] }, { team: "B", srNos: [9, 7, 6] }]), [9, 8, 7, 6]);
});
