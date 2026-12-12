import assert from "node:assert/strict";
import { test } from "node:test";
import officialList from "../data/auction-2027/official-list.json";
import { getRegistry } from "../src/services/auction-2027/registry";
import { historicalAuction, lotResearch } from "../src/services/auction-2027/research";
import { handoffForecast } from "../src/services/auction-nexus/handoff";
import { buildOfficialRoom, officialRelease } from "../src/services/retention/official";

test("every official lot joins the registry and only the first 87 join the handoff forecast", () => {
  const registry = getRegistry();
  assert.ok(registry);
  const canonicalFields = ({ listSrNo, setNo, setCode, displayName, country, cappedStatus, reservePriceLakh }: typeof officialList.players[number]) =>
    ({ listSrNo, setNo, setCode, displayName, country, cappedStatus, reservePriceLakh });
  assert.deepEqual(registry.players.map(canonicalFields), officialList.players.map(canonicalFields));
  assert.deepEqual(registry.players.map(player => player.listSrNo), Array.from({ length: 282 }, (_, index) => index + 1));
  for (const player of registry.players) {
    const forecast = handoffForecast(player);
    if (player.listSrNo <= 87) {
      assert.ok(forecast, player.displayName);
      assert.equal(forecast.srNo, player.listSrNo, player.displayName);
      assert.equal(forecast.classification, "subjective-forecast");
    } else {
      assert.equal(forecast, null, player.displayName);
    }
  }
});

test("the opening rooms reconcile all ten official purses and vacancy counts", () => {
  // IPL auction overview checked on 2026-12-12. Purse in lakh, total slots, overseas slots.
  const expected = {
    CSK: [2805, 6, 2], DC: [3950, 9, 4], GT: [875, 3, 2], KKR: [4165, 8, 3], LSG: [4745, 7, 3],
    MI: [3025, 9, 2], PBKS: [1860, 6, 2], RCB: [1415, 5, 1], RR: [2705, 6, 3], SRH: [4015, 7, 3],
  };
  const actual = Object.fromEntries(officialRelease.teams.map(({ team }) => {
    const room = buildOfficialRoom(team, officialRelease, [], null);
    assert.equal(room.purse.status, "verified", team);
    return [team, [room.purse.valueLakh, room.summary.slots, room.summary.overseasSlots]];
  }));
  assert.deepEqual(actual, expected);
  const totals = Object.values(expected).reduce(([purse, slots, overseas], [p, s, o]) =>
    [purse + p, slots + s, overseas + o], [0, 0, 0]);
  assert.deepEqual(totals, [29560, 66, 25]);
});

test("dossiers join every official lot and keep unresolved identities out of scoring", () => {
  const registry = getRegistry();
  assert.ok(registry);
  assert.equal(registry.players.length, 282);
  assert.equal(new Set(registry.players.map(player => player.setNo)).size, 39);
  const rows = registry.players.map(lotResearch);
  assert.equal(rows.filter(Boolean).length, 282);
  assert.deepEqual(registry.players.filter((_, index) => rows[index]?.identityReview).map(player => player.listSrNo), [241, 245, 247]);
  assert.ok(rows.every(row => row?.deliberations.every(entry => entry.classification === "provisional-discussion" && entry.document)));
  assert.equal(rows[0]?.regularForecast, 1);
  assert.equal(rows[0]?.deliberations.length, 0);
});

test("rejection evidence stays distinguishable from unobserved lots", () => {
  const raheja = historicalAuction("Tushar Raheja", "India");
  assert.equal(raheja?.outcome, "unsold");
  assert.equal(raheja?.baseLakh, 30);
  assert.equal(raheja?.presentationOrder, null);
  assert.equal(raheja?.recall, null);
  assert.equal(historicalAuction("Tushar Raheja", "Australia"), null);
  assert.equal(historicalAuction("No historical match", "India"), null);
});
