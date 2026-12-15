import test from "node:test";
import assert from "node:assert/strict";
import { decide, franchiseSetOpportunities, playerAssessments } from "../src/services/auction-plan/set-opportunities";
import { buildState, ctx, TEAMS, available } from "../src/services/auction-plan/plan";

test("buy-now versus wait follows price, board position and later supply", () => {
  const base = { tier: "exact" as const, priority: "P0", availableRank: 1, lowLakh: 100, midLakh: 200, capLakh: 500, stretchLakh: 600, laterBetter: 0 };
  assert.equal(decide(base).action, "Must pursue");
  assert.equal(decide({ ...base, availableRank: 4, laterBetter: 2 }).action, "Wait for preferred target");
  assert.equal(decide({ ...base, midLakh: 700 }).action, "Preserve purse");
  assert.equal(decide({ ...base, lowLakh: 700, midLakh: 900 }).action, "Pass");
  assert.equal(decide({ ...base, tier: "alternative" }).action, "Value-only bid");
});

test("every franchise gets set calls; candidates stay in the requested set and never rank above cap rules", () => {
  const st = buildState();
  const t0 = Date.now();
  for (const team of TEAMS) {
    const r = franchiseSetOpportunities(team, st);
    assert.ok(r.sets.length > 12);
    for (const c of r.candidates) {
      assert.equal(c.setNo, r.setNo);
      assert.ok(available(st, c.srNo));
      assert.ok(!c.rivals.includes(team));
      if (c.action === "Must pursue" || c.action === "Priority bid") assert.ok(c.expectedMidLakh <= c.bidCapLakh);
    }
  }
  const one = franchiseSetOpportunities("CSK", st);
  const all = playerAssessments(st, one.candidates[0]!.srNo);
  assert.equal(all.length, 10);
  assert.equal(all.find((a) => a.team === "CSK")!.action, one.candidates[0]!.action);
  console.log("ten franchises ms", Date.now() - t0, "CSK", one.sets.slice(0, 8).map((s) => `${s.code}:${s.call}(${s.count})`).join(" "), one.candidates.slice(0, 3).map((c) => `${c.name}|${c.department}|#${c.availableRank}|${c.action}`));
});

test("excluded players draw no bid from any franchise", () => {
  const st = buildState();
  const excluded = ctx().players.filter((p) => /Fraser-McGurk|Kusal Mendis|Bracewell|Wiese|Daryl Mitchell|Meredith/i.test(p.displayName));
  assert.ok(excluded.length >= 4);
  const t0 = Date.now();
  for (const p of excluded) for (const a of playerAssessments(st, p.listSrNo)) assert.equal(a.maxBidLakh, 0, p.displayName + " " + a.team);
  playerAssessments(st, franchiseSetOpportunities("CSK", st).candidates[0]!.srNo);
  console.log("assessment ms", Date.now() - t0);
});
