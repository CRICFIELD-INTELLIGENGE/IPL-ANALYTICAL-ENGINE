import assert from "node:assert/strict";
import { test } from "node:test";
import { competitionAt } from "../src/services/auction-2027/competition-index";

test("Competition accounts for all ten franchises and uses the scenario's remaining overseas capacity", () => {
  const view = competitionAt([{type:"sold", srNo: 28, team:"RCB", priceLakh:150}]);
  assert.ok(view);
  assert.equal(view.players.length, 282);
  assert.equal(view.players.reduce((sum, player) => sum + player.byTeam.length, 0), 2820);
  assert.equal(view.sets.reduce((sum, set) => sum + set.byTeam.length, 0), 390);
  const forecast = view.players.find(player => player.listSrNo === 75)?.byTeam.find(team => team.team === "RCB");
  assert.equal(forecast?.recruitmentStatus, "ineligible");
  const historical = view.players.find(player => player.name === "Tushar Raheja");
  assert.equal(historical?.historicalAuction?.outcome, "unsold");
});
