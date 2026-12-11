import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_CONFIG, rng, runOnce, TEAMS, type Lot } from "../src/services/auction-nexus/engine";

const lot = (id: number, overseas = false): Lot => ({
  id, name: `Lot ${id}`, set: `S${id}`, setNo: id, reserve: 30,
  overseas, groups: ["pace"], fit: {}, prior: { median: 100, sigma: 0.7 },
});
const teams = TEAMS.map(team => ({ team, purse: 500, squad: 24, overseas: 8, need: { pace: 1 } }));
const config = {
  ...DEFAULT_CONFIG, regularThrough: 1,
  nominationRounds: [{pool: "fresh", maxRequestsPerTeam: 1}, {pool: "mixed", maxRequestsPerTeam: 1}, {pool: "mixed", maxRequestsPerTeam: 1}] as const,
};

test("fresh rounds exclude earlier unsold and saturated overseas teams cannot nominate overseas players", () => {
  const result = runOnce([lot(1),lot(2),lot(3,true)], teams, config, rng(4), [{id:1,team:null,price:null}]);
  const [fresh,mixed] = result.nominationRounds!;
  assert.deepEqual(fresh.eligibleLots,[2,3]);
  assert.ok(mixed.eligibleLots.includes(1));
  assert.ok(Object.values(fresh.requests).every(ids => ids.length === 1 && ids[0] === 2));
  assert.deepEqual(fresh.calls.map(s => s.id),[2]);
  assert.ok(!result.sales.some(s => s.id === 3 && s.team));
  assert.deepEqual(result.violations,[]);
});

test("an unsuccessful recall can be called again, and a completed sale can occur only once", () => {
  let repeated = false;
  for (let seed=1; seed<=150; seed++) {
    const active = teams.map(t => t.team === "CSK" ? {...t,purse:100} : {...t,squad:25});
    const result = runOnce([{...lot(1),prior:{median:125,sigma:0.5}}],active,{...config,teamSigma:1},rng(seed),[{id:1,team:null,price:null}]);
    const calls = result.nominationRounds!.flatMap(r => r.calls);
    if (calls.length > 1 && calls[0].team === null) repeated = true;
    assert.ok(calls.filter(s=>s.team).length <= 1);
    assert.deepEqual(result.violations,[]);
  }
  assert.ok(repeated,"seeded scenarios should include a second recall after an unsold call");
});
