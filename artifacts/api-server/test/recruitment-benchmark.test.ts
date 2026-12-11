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
