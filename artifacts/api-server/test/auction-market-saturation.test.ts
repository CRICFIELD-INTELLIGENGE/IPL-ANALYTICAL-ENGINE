import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_CONFIG, HANDOFF_RECRUITMENT, TEAMS, presentationOdds, rng, runOnce, type Lot, type TeamStart } from "../src/services/auction-nexus/engine";

const prospect = (id: number, role: string, overseas = false): Lot => ({
  id, name: `Player ${id}`, set: id <= 2 ? "FA1" : "FA2", setNo: id <= 2 ? 4 : 19,
  overseas, reserve: 75, groups: ["pace"], prior: {median: 180, sigma: 0},
  fit: { CSK: {rpm: 10, enters: true} }, mandate: { CSK: [{id: role, w: 1}] },
});
const club = (changes: Partial<TeamStart> = {}): TeamStart[] => TEAMS.map(team =>
  team === "CSK"
    ? {team, purse: 600, squad: 22, overseas: 6, need: {pace: 3}, mandates: ["death", "powerplay"], ...changes}
    : {team, purse: 600, squad: 25, overseas: 8, need: {}});
const cfg = {
  ...DEFAULT_CONFIG, ...HANDOFF_RECRUITMENT, regularThrough: 2,
  shuffleWithinSet: false, teamSigma: 0,
};

test("an earlier purchase saturates its mandate even when the next prospect had a strong opening XII fit", () => {
  const result = runOnce([prospect(1,"death",true),prospect(2,"death",true),prospect(3,"powerplay")], club(), cfg, rng(4), [
    {id: 1, team: "CSK", price: 100},
  ]);
  assert.equal(result.sales.find(sale => sale.id === 2)?.team, null);
  assert.ok(result.nominationRounds?.some(round => round.requests.CSK?.includes(3)));
  assert.deepEqual(result.violations, []);
  assert.equal(result.teams.CSK.purse, 425);
});

test("a missed target leaves that role open and can reactivate a later prospect", () => {
  const result = runOnce([prospect(1,"death",true),prospect(2,"death",true)], club(), cfg, rng(4), [
    {id: 1, team: null, price: null},
  ]);
  assert.equal(result.sales.find(sale => sale.id === 2)?.team, "CSK");
  assert.equal(result.sales.find(sale => sale.id === 2)?.price, 75);
});

test("requests protect overseas capacity, even when multiple overseas prospects look individually feasible", () => {
  const lots = [prospect(3,"death",true),prospect(4,"powerplay",true),prospect(5,"death",true)];
  const result = runOnce(lots, club({overseas: 7}), cfg, rng(9));
  const firstRound = result.nominationRounds?.[0];
  assert.ok(firstRound);
  assert.deepEqual(firstRound.requests.CSK, [3, 5]);
  assert.equal(result.teams.CSK.overseas, 8);
  assert.deepEqual(result.violations, []);
});

test("a fresh call does not count as a recall and round sale rates have distinct denominators", () => {
  const result = presentationOdds([prospect(3, "death")], club(), { ...cfg, runs: 10 });
  const odds = result.players[0];
  assert.equal(result.valid, 10);
  assert.equal(odds.recalled, 0);
  assert.equal(odds.sold, 1);
  assert.deepEqual(odds.nominationRoundOdds?.[0], {
    round: 1, freshCalled: 1, recallCalled: 0, soldInRound: 1, soldIfCalled: 1,
  });
  assert.equal(odds.nominationRoundOdds?.[1].soldIfCalled, null);
});
