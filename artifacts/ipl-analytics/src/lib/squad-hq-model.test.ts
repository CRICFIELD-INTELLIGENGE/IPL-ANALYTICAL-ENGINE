import { test } from "node:test";
import assert from "node:assert/strict";
import type { OfficialPlayer } from "./retention-official-api";
import {
  budgetPlans, checks, groupOfRegistry, handOf, loadScenarios, migrateV1, needClass, newScenario, projectedXi, purchaseError, scenariosKey, styleOf, tacticalCoverage,
  type DnaFile, type ScenarioV2,
} from "./squad-hq-model";

const P = (id: string, group: string, overseas = false): OfficialPlayer => ({
  id, canonicalId: id, name: id.toUpperCase(), identityStatus: "matched", team: "DC", decision: "retained", verification: "verified", announcedOn: "", sources: [],
  role: group, group, country: overseas ? "Australia" : "India", overseas, contractLakh: 100, contractStatus: "verified", historicalContractLakh: null, trade: null,
  availability: { status: "available", note: "", verification: "", sources: [] }, performance: null, scoutUrl: "", auctionEligibility: "",
});
const lot = { listSrNo: 7, name: "New Guy", reserveLakh: 75, overseas: true, group: "pace", setCode: "FA1" };

test("hand and bowling style normalise the published spellings", () => {
  assert.equal(handOf("Left hand Bat"), "Left");
  assert.equal(handOf("RHB"), "Right");
  assert.deepEqual(styleOf("Legbreak Googly"), { pace: false, spin: true, leftArm: false, wrist: true });
  assert.deepEqual(styleOf("Left-arm fast-medium"), { pace: true, spin: false, leftArm: true, wrist: false });
  assert.equal(styleOf("Slow Left arm Orthodox")?.spin, true);
  assert.equal(groupOfRegistry({ role: "BOWL", bowlingStyle: "RIGHT ARM Medium Fast" }), "pace");
});

test("departure needs classify without guessing", () => {
  assert.equal(needClass({ role: "pace", remaining: 0, departures: 2 }), "Critical");
  assert.equal(needClass({ role: "batter", remaining: 4, departures: 4 }), "High");
  assert.equal(needClass({ role: "spin", remaining: 2, departures: 1 }), "Upgrade");
  assert.equal(needClass({ role: "bowler", remaining: 2, departures: 2 }), "Insufficient evidence");
});

test("tactical coverage is not assessable when most players lack role evidence", () => {
  const players = [P("a", "batter"), P("b", "batter"), P("c", "pace")];
  const dna: DnaFile = { version: "t", window: { from: "", to: "" }, method: "", matched: 1, total: 3, players: { a: { team: "DC", name: "A", matched: true, jobs: { main: ["Opener"], also: [] } } } };
  assert.ok(tacticalCoverage(players, dna).every((c) => c.cls === "Insufficient evidence"));
  dna.players.b = { team: "DC", name: "B", matched: true, jobs: { main: [], also: ["Opener"] } };
  dna.players.c = { team: "DC", name: "C", matched: true, jobs: { main: ["New ball"], also: [] } };
  const cov = new Map(tacticalCoverage(players, dna).map((c) => [c.role.key, c]));
  assert.equal(cov.get("opener")!.cls, "Upgrade"); // 1 main of 3 target, 1 secondary
  assert.equal(cov.get("death")!.cls, "Critical");
  const xi = projectedXi(players, dna);
  assert.equal(xi.length, 11);
  assert.equal(xi.filter((s) => s.player).length, 2); // A opens, C takes the new ball; B (secondary only) is not placed
});

test("purchase validation enforces reserve, purse, duplicates and caps", () => {
  const ctx = { officialActive: [P("x", "batter", true)], purseLakh: 500 };
  const s = newScenario("DC", "v1");
  assert.match(purchaseError(s, ctx, lot, 50)!, /reserve/);
  assert.match(purchaseError(s, ctx, lot, 600)!, /purse/);
  assert.equal(purchaseError(s, ctx, lot, 100), null);
  s.purchases.push({ ...lot, priceLakh: 100 });
  assert.match(purchaseError(s, ctx, lot, 100)!, /Already/);
  assert.equal(purchaseError(s, ctx, lot, 400, true), null); // editing the price of the same lot
  const full = { officialActive: Array.from({ length: 7 }, (_, i) => P(`o${i}`, "pace", true)), purseLakh: null };
  assert.match(purchaseError(s, full, { ...lot, listSrNo: 8, name: "Another" }, 100)!, /Overseas/);
});

test("rule checks flag an incomplete XI and accept a valid one", () => {
  const squad = ["k", "b1", "b2", "b3", "b4", "a1", "a2", "p1", "p2", "s1", "s2", "p3"].map((id) => P(id, id[0] === "k" ? "wicketkeeper" : id[0] === "b" ? "batter" : id[0] === "a" ? "all-rounder" : id[0] === "p" ? "pace" : "spin"));
  const s: ScenarioV2 = newScenario("DC", "v1");
  const ctx = { officialActive: squad, purseLakh: 1000 };
  assert.equal(checks(s, ctx).find((c) => c.label === "Playing XI")?.status, "Not assessable");
  s.xi = squad.slice(0, 11).map((p) => p.id);
  s.captain = "b1"; s.wk = "k"; s.impact = ["p3"]; s.bowling = { pp: ["p1"], middle: ["s1"], death: ["p2"] };
  const bad = checks(s, ctx).filter((c) => c.status === "Invalid" || c.status === "Warning").map((c) => c.label);
  assert.deepEqual(bad, ["Squad size"]); // 12 players is below the 18-man minimum
  s.impact = ["b1"];
  assert.equal(checks(s, ctx).find((c) => c.label === "Impact substitutes")?.status, "Invalid");
});

test("a v1 scenario migrates once and keeps its additions as unpriced", () => {
  const mem = new Map<string, string>();
  const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  mem.set("cf:squad-hq-scenario:v1:DC", JSON.stringify({ team: "DC", name: "Old", additions: [{ id: "x", name: "Someone", role: "Batter", group: "batter", overseas: false, country: null, source: "custom", addedAt: "" }], removedOfficialIds: [], captain: null, savedAt: "2026-11-01T00:00:00Z" }));
  const [m] = loadScenarios("DC", "snap", st);
  assert.equal(m.name, "Old");
  assert.equal(m.unpriced.length, 1);
  assert.ok(mem.has(scenariosKey("DC")));
  assert.ok(mem.has("cf:squad-hq-scenario:v1:DC")); // v1 is left in place
  assert.equal(migrateV1("DC", { team: "DC", additions: [] }, null), null);
  mem.set(scenariosKey("DC"), "not json");
  assert.deepEqual(loadScenarios("DC", null, st), []);
});

test("budgetPlans follow the budget and never reuse a player", () => {
  const pool = [
    { listSrNo: 1, name: "Star", overseas: true, ffi: 90, priceLakh: 800 },
    { listSrNo: 2, name: "Good", overseas: false, ffi: 80, priceLakh: 300 },
    { listSrNo: 3, name: "Fair", overseas: true, ffi: 70, priceLakh: 150 },
    { listSrNo: 4, name: "Cheap", overseas: false, ffi: 60, priceLakh: 50 },
  ];
  const rich = budgetPlans(pool, 1, 1000, null);
  assert.deepEqual(rich.map((p) => p.map((x) => x.name)), [["Star"], ["Good"], ["Fair"]]);
  const poor = budgetPlans(pool, 1, 200, null);
  assert.deepEqual(poor.map((p) => p.map((x) => x.name)), [["Fair"], ["Cheap"], []]);
  const two = budgetPlans(pool, 2, 900, 1);
  assert.deepEqual(two[0].map((x) => x.name), ["Star", "Cheap"]); // keeps 50 for the second slot; one overseas max
  assert.deepEqual(two[1].map((x) => x.name), ["Good", "Fair"]);

  assert.ok(two.every((p) => p.reduce((t, x) => t + x.priceLakh, 0) <= 900));
});