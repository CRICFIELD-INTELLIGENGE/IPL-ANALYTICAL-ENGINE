import assert from "node:assert/strict";
import { test } from "node:test";
import { recallProximity, type RecallEvidence } from "../src/services/auction-plan/handbook";

const candidate: RecallEvidence = {
  originalFirstChoice: false, credibleExact: false, credibleAdjacent: false,
  viableReconstructedXi: false, emergencyCover: false, affordable: true, availableForSelection: true,
};

test("recall proximity depends on the remaining deployment, feasibility and evidence", () => {
  assert.equal(recallProximity({...candidate, originalFirstChoice: true, credibleExact: true}), "R1");
  assert.equal(recallProximity({...candidate, originalFirstChoice: true, credibleAdjacent: true}), "R3");
  assert.equal(recallProximity({...candidate, credibleExact: true}), "R2");
  assert.equal(recallProximity({...candidate, viableReconstructedXi: true}), "R4");
  assert.equal(recallProximity({...candidate, emergencyCover: true}), "R5");
  assert.equal(recallProximity({...candidate, credibleExact: true, affordable: false}), null);
  assert.equal(recallProximity({...candidate, credibleExact: true, availableForSelection: false}), null);
  assert.equal(recallProximity(candidate), null);
});
