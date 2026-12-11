import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffBid, handoffForecast, handoffRoute } from "../src/services/auction-nexus/handoff";

test("the latest checkpoint price is joined to the canonical lot", () => {
  const lot = {listSrNo: 23, setNo: 4, displayName: "Deepak Chahar", reservePriceLakh: 200};
  const entry = handoffForecast(lot);
  assert.equal(entry?.centralIfSoldLakh, 550);
  assert.equal(entry?.salePct, 80);
  assert.equal(handoffForecast({...lot, reservePriceLakh: 75}), null);
  assert.equal(handoffForecast({...lot, listSrNo: 88}), null);
});

test("purchases activate only the documented franchise route", () => {
  assert.equal(handoffRoute("MI", [{srNo: 28, mandateId: null}])?.priorityMandate, "MI-05");
  assert.equal(handoffRoute("MI", [{srNo: 8, mandateId: "MI-02"}])?.priorityMandate, "MI-01");
  assert.equal(handoffRoute("MI", [{srNo: 8, mandateId: null}])?.active, null);
  assert.equal(handoffRoute("CSK", [{srNo: 26, mandateId: null}])?.active, null);
  assert.equal(handoffRoute("CSK", [{srNo: 26, mandateId: null}, {srNo: 22, mandateId: null}])?.active, "B");
  assert.equal(handoffRoute("DC", [{srNo: 48, mandateId: "DC-01"}])?.retiredMandates.includes("DC-02"), true);
});

test("conditional forecasts preserve the published baseline and distinguish recalls and unknowns", () => {
  const bought = [{srNo: 65, mandateId: "DC-06"}];
  assert.equal(handoffBid("DC", 67, bought, true, "not_presented").baseline, 32);
  assert.equal(handoffBid("DC", 67, bought, true, "not_presented").bidPct, 5);
  assert.equal(handoffBid("DC", 67, bought, true, "unsold").bidPct, null);
  assert.equal(handoffBid("DC", 67, bought, true, "unsold").recallInterestPct, 5);
  assert.equal(handoffBid("DC", 67, bought, true, "sold").scenarioPct, null);
  assert.equal(handoffBid("RCB", 75, [], false, "not_presented").bidPct, 0);
  assert.equal(handoffBid("DC", 1, [], true, "not_presented").bidPct, null);
});

test("missed-target forecasts follow rival purchases and leave unresolved possibilities open", () => {
  assert.equal(handoffBid("MI", 77, [], true, "not_presented", new Set([8])).scenarioPct, null);
  assert.equal(handoffBid("MI", 77, [], true, "not_presented", new Set([8, 14])).bidPct, 50);
  assert.equal(handoffBid("DC", 86, [], true, "not_presented", new Set([26])).bidPct, 55);
  assert.equal(handoffBid("CSK", 84, [{srNo:25, mandateId:"CSK-03"}], true, "not_presented", new Set([23])).bidPct, 35);
});
