import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_CONFIG, TEAMS, nextBid, rng, runOnce, settle, type Lot, type TeamStart } from "../src/services/auction-nexus/engine";
import { simulate } from "../src/services/auction-nexus/build";

const lot = (id: number, setNo: number, reserve: number, median: number, groups: string[], overseas = false): Lot =>
  ({ id, name: `P${id}`, set: `S${setNo}`, setNo, overseas, reserve, groups, prior: { median, sigma: 0.4 }, fit: {} });
const market: Lot[] = Array.from({ length: 60 }, (_, i) => lot(i + 1, 1 + Math.floor(i / 6), [30, 75, 200][i % 3], [60, 200, 600][i % 3], [["batter"], ["pace", "bowler"], ["spin", "bowler"]][i % 3], i % 4 === 0));
const teams: TeamStart[] = TEAMS.map((t, i) => ({ team: t, purse: 500 + 400 * i, squad: 18 + (i % 5), overseas: 4 + (i % 4), need: { batter: 2, pace: 1, spin: i % 2 } }));
const cfg = { ...DEFAULT_CONFIG, runs: 300 };

test("settle: runner-up sets the price on the official ladder", () => {
  assert.equal(settle(30, [10, 20]), null);
  assert.deepEqual(settle(30, [100]), { winner: 0, price: 30, bidders: 1 });
  const s = settle(30, [250, 120, 40])!;
  assert.equal(s.winner, 0);
  assert.equal(s.price, nextBid(120)); // ladder from 30 lands on 120 exactly; the winner tops it at 130
});

test("every simulated auction respects purse, squad, overseas and one-sale rules", () => {
  const r = rng(7);
  for (let i = 0; i < cfg.runs; i++) {
    const res = runOnce(market, teams, cfg, r);
    assert.deepEqual(res.violations, []);
    for (const t of TEAMS) {
      assert.ok(res.teams[t].squad <= cfg.maxSquad && res.teams[t].overseas <= cfg.maxOverseas && res.teams[t].purse >= 0);
      assert.ok(res.teams[t].squad >= Math.min(cfg.minSquad, teams.find((x) => x.team === t)!.squad));
    }
    const sold = res.sales.filter((s) => s.team);
    assert.equal(new Set(res.sales.map((s) => s.id)).size, res.sales.length);
    for (const s of sold) assert.ok(s.price! >= market.find((l) => l.id === s.id)!.reserve);
  }
});

test("same seed, same auction; different seed, different auction", () => {
  const a = simulate(market, teams, cfg), b = simulate(market, teams, cfg), c = simulate(market, teams, { ...cfg, seed: 99 });
  assert.deepEqual(a.players, b.players);
  assert.notDeepEqual(a.players, c.players);
});

test("verified results are fixed: an observed sale is never re-auctioned and its price is charged", () => {
  const res = runOnce(market, teams, cfg, rng(1), [{ id: 3, team: "CSK", price: 450 }, { id: 6, team: null, price: null }]);
  assert.equal(res.sales.filter((s) => s.id === 3).length, 1);
  assert.equal(res.sales.find((s) => s.id === 3)!.team, "CSK");
  assert.equal(res.sales.find((s) => s.id === 6)!.team, null);
  assert.ok(res.teams.CSK.bought.includes(3));
  assert.deepEqual(res.violations, []);
});

test("a team with no overseas slots never buys an overseas player", () => {
  const full = teams.map((t) => (t.team === "MI" ? { ...t, overseas: 8 } : t));
  const r = rng(3);
  for (let i = 0; i < 100; i++) {
    const res = runOnce(market, full, cfg, r);
    assert.ok(res.teams.MI.bought.every((id) => !market.find((l) => l.id === id)!.overseas));
  }
});

test("removing rivals for a scarce role raises nobody's price above the winner's value", () => {
  // Counterfactual: a lone buyer pays the reserve; with competition the price rises.
  const one = settle(200, [900, 0, 0])!, two = settle(200, [900, 700, 0])!;
  assert.equal(one.price, 200);
  assert.ok(two.price > one.price && two.price <= 900);
});

test("order scenario: chosen sets go first, pinned players open or close their set", () => {
  const res = runOnce(market, teams, { ...cfg, accelerated: false, setOrder: [5, 2], early: [9], late: [7] }, rng(3));
  const main = res.sales.filter((s) => s.round === "main").sort((a, b) => a.position - b.position);
  const setOf = (id: number) => market.find((l) => l.id === id)!.setNo;
  assert.equal(setOf(main[0].id), 5);
  assert.equal(setOf(main[6].id), 2);
  const set2 = main.filter((s) => setOf(s.id) === 2);
  assert.equal(set2[0].id, 9); assert.equal(set2[set2.length - 1].id, 7);
  assert.deepEqual(res.violations, []);
});

test("a team holds its last slot for an open mandate and spends it on the mandate fit called later", () => {
  // CSK has one slot (squad 24 of 25) and a mandate only lot 2 fits; lot 1 (earlier set) is cheaper and in a needed role.
  const lots: Lot[] = [lot(1, 1, 30, 300, ["batter"]), { ...lot(2, 2, 30, 300, ["spin", "bowler"]), mandate: { CSK: [{ id: "CSK-1", w: 1 }] } }];
  const start: TeamStart[] = TEAMS.map((t) => ({ team: t, purse: 5000, squad: t === "CSK" ? 24 : 25, overseas: 0, need: { batter: 1 }, mandates: t === "CSK" ? ["CSK-1"] : [] }));
  const r = rng(3);
  for (let i = 0; i < 50; i++) {
    const res = runOnce(lots, start, { ...cfg, accelerated: false }, r);
    assert.equal(res.sales.find((s) => s.id === 1)!.team, null);
    assert.equal(res.sales.find((s) => s.id === 2)!.team, "CSK");
  }
});

test("held slots stay with Squad HQ priorities: a role-gap player outside them gets no bid", () => {
  // CSK has two slots and two open mandates; lot 1 fits neither but fills CSK's batter gap.
  const lots: Lot[] = [lot(1, 1, 30, 300, ["batter"]), { ...lot(2, 2, 30, 300, ["spin", "bowler"]), mandate: { CSK: [{ id: "CSK-1", w: 1 }, { id: "CSK-2", w: 1 }] } }];
  const start: TeamStart[] = TEAMS.map((t) => ({ team: t, purse: 5000, squad: t === "CSK" ? 23 : 25, overseas: 0, need: { batter: 1 }, mandates: t === "CSK" ? ["CSK-1", "CSK-2"] : [] }));
  const res = runOnce(lots, start, { ...cfg, accelerated: false }, rng(3));
  assert.equal(res.sales.find((s) => s.id === 1)!.team, null);
  assert.equal(res.sales.find((s) => s.id === 2)!.team, "CSK");
});
