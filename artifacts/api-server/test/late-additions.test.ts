import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry, registryBySrNo } from "../src/services/auction-2027/registry";
import { LATE_ADDITIONS, REVISION, provisionalFor } from "../src/services/auction-2027/late-additions";
import { getAllV10Boards } from "../src/services/auction-2027/v10-rankings";
import { isRegularWindowLot } from "../src/services/auction-plan/auction-procedure";
import { ctx } from "../src/services/auction-plan/plan";

const by = (n: string) => getRegistry()!.players.find((p) => p.displayName === n)!;

test("the revised list adds serials 283-300 without fabricating approved ranks", () => {
  const ps = getRegistry()!.players;
  assert.equal(LATE_ADDITIONS.length, 18);
  assert.deepEqual(ps.map((p) => p.listSrNo), Array.from({ length: 300 }, (_, i) => i + 1));
  assert.equal(ctx().players.length, ps.length);
  assert.ok(getAllV10Boards().every((b) => b.entries.every((e) => e.lot <= 282)));
  assert.deepEqual(provisionalFor("sbowl-OS"), [by("George Linde").listSrNo]);
  assert.equal(REVISION.withdrawnSrNos.length, 4);
});

test("set number, not serial, decides the window", () => {
  for (const p of getRegistry()!.players) assert.equal(isRegularWindowLot(p.listSrNo), p.setNo <= 12, p.displayName);
  for (const n of ["Devon Conway", "Mayank Agarwal", "Rahmanullah Gurbaz", "Sam Harper"]) assert.ok(isRegularWindowLot(by(n).listSrNo), n);
  for (const sr of [1, 2, 5]) assert.equal(registryBySrNo(sr)!.setCode, "BA2");
  assert.equal(registryBySrNo(15)!.setNo, 25);
});

test("official fields are kept", () => {
  assert.equal(by("Nahid Rana").reservePriceLakh, 200);
  assert.equal(by("Tim Robinson").listSrNo, 296);
  assert.match(by("Navdeep Saini").bowlingStyle!, /^RIGHT ARM Fast/);
  assert.match(by("Ajay Kookana").bowlingStyle!, /^LEFT ARM Slow Orthodox/);
});

test("provisionally placed additions fill at least one franchise mandate", () => {
  const suit = [...ctx().suit.values()];
  const missing = LATE_ADDITIONS.filter((a) => (REVISION.provisionalBoards as Record<string, string[]>)[a.listSrNo] && !suit.some((m) => m.has(a.listSrNo))).map((a) => a.firstName + " " + a.surname);
  assert.deepEqual(missing, []);
});
