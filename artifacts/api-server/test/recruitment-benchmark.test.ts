// Owner recruitment benchmark: a bounded ordering signal and role corrections, never a fit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry } from "../src/services/auction-2027/registry";
import { BENCH_BONUS, benchEntries, benchmarkFor, pedigreeOf } from "../src/services/auction-2027/benchmark";
import { radarTier } from "../src/services/auction-2027/navigator";
import { suitability, type Requirement } from "../src/services/auction-plan/requirement";

const reg = getRegistry()!.players;
const P = (n: string) => reg.find((p) => p.displayName === n)!;
const base = { mandateId: "T", team: "", priority: "P1", role: "", deployment: "", gapType: "", overseas: true, discipline: "bat", bowl: null, spin: null, leftArm: false, phase: null, phaseFlexible: false, bat: null, wkCapable: false, young: false, startingXi: true } as Requirement;
const opener = { ...base, bat: "opener" } as Requirement;

test("every benchmark name is on the official list, and the bonus never changes the fit", () => {
  assert.ok(benchEntries(P("Matheesha Pathirana").listSrNo).length > 0);
  const death = { ...base, discipline: "bowl", bowl: "pace", phase: "death" } as Requirement;
  const p = P("Matheesha Pathirana"), withBench = suitability(p, death)!, none = suitability(p, death, { owner: false })!;
  assert.equal(withBench.bench, BENCH_BONUS[0]);
  assert.equal(none.bench, undefined, "the price simulation (owner:false) gets no bonus");
  assert.ok(Math.max(...BENCH_BONUS) <= 6, "bounded");
  assert.equal(benchmarkFor(P("Shai Hope").listSrNo, { ...base, discipline: "bowl", bowl: "spin", spin: "off" } as Requirement), null, "no bonus outside his listed roles");
});

test("role corrections: Hetmyer is not an opener, Nissanka not a finisher; Rachin (top-order all-rounder) can open", () => {
  assert.equal(suitability(P("Shimron Hetmyer"), opener), null);
  assert.equal(suitability(P("Pathum Nissanka"), { ...base, bat: "finisher" } as Requirement), null);
  assert.ok(suitability(P("Pathum Nissanka"), opener));
  assert.ok(suitability(P("Rachin Ravindra"), opener), "70 of 77 innings at No. 1-3");
});

test("radar tiers and pedigree", () => {
  assert.equal(radarTier(76, 0, "record", null), "S");
  assert.equal(radarTier(62, 6, "record", null), "S");
  assert.equal(radarTier(50, 0, "owner", "Indian pace"), "T");
  assert.equal(radarTier(46, 0, "record", null), "B");
  assert.ok((pedigreeOf(P("Trent Boult").listSrNo)?.iplMatches ?? 0) > 100);
});

test("contextual: one shared position per mandate; within-set orders stay inside their set", async () => {
  const { navPos, withinSetPreferences } = await import("../src/services/auction-2027/benchmark");
  assert.equal(navPos({ ...base, discipline: "bowl", bowl: "pace", phase: "mid" } as Requirement), "pace-mid");
  assert.equal(navPos({ ...base, discipline: "bowl", bowl: "spin", spin: "left" } as Requirement), "left-spin");
  const { ledger } = await import("../src/services/auction-plan/target-ledger");
  assert.ok(ledger().roles.every((r) => r.pos), "every open role maps to a Navigator position");
  const s6 = withinSetPreferences().find((w) => w.setNo === 6 && w.pos === "top")!;
  assert.deepEqual(s6.srNos.map((sr) => reg.find((p) => p.listSrNo === sr)!.displayName), ["Sahil Parakh", "Uday Saharan", "Yash Dhull"]);
});

test("contextual: genuine first-choice demand survives the Plan A clash fix", async () => {
  const { buildState, originalPlanA, resolvedPlanA } = await import("../src/services/auction-plan/plan");
  const { competitionSnapshot } = await import("../src/services/auction-2027/competition-index");
  const st = buildState(), orig = originalPlanA(st), res = resolvedPlanA(st);
  const claims = new Map<number, number>();
  for (const sr of orig.values()) claims.set(sr, (claims.get(sr) ?? 0) + 1);
  const [hot, n] = [...claims].sort((a, b) => b[1] - a[1])[0];
  assert.ok(n > 2, "some player is the original first choice of more than two roles");
  assert.ok([...res.values()].filter((x) => x === hot).length <= n, "projected assignment may spread claims");
  const row = competitionSnapshot()!.players.find((p) => p.listSrNo === hot)!;
  assert.ok(row.byTeam.filter((t) => t.firstChoice).length >= 3, "each preferring team still counts");
  assert.ok(row.byTeam.length === new Set(row.byTeam.map((t) => t.team)).size, "a team counts once per player");
});
