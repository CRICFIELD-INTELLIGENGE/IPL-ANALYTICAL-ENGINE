// The 12 acceptance checks for scenario intelligence: whole-side pathways, scenario-aware presentation odds,
// scenario prices in Competition Index affordability, one versioned result, reset, official data untouched.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { affordClass, bidderAt, buildState, ctx, effectiveDemand, marketAt, marketOf, presentedChance, scenarioIntel, TEAMS, type AuctionEvent } from "../src/services/auction-plan/plan";
import { evaluatePathways, type RoleIn } from "../src/services/auction-plan/pathways";
import { competitionAt, competitionSnapshot } from "../src/services/auction-2027/competition-index";
import { ledger } from "../src/services/auction-plan/target-ledger";
import { registryPath } from "../src/services/auction-2027/registry";
import type { SquadCandidate } from "../src/services/intelligence/squad-optimizer";

// ---- constructed squads: the optimiser on known players, no warehouse needed
const P = (id: string, o: Partial<SquadCandidate>): SquadCandidate => ({ id, name: id, rar: 0, rarBat: 0, overseas: false, keeper: false, oversCapacity: 0, bowlingType: "none",
  battingOption: true, battingSlot: "middle", phaseValue: { powerplay: null, middle: null, death: null }, ballsFacedPerMatch: 15, evidence: true, ...o });
const bowler = (id: string, v: number, ph: Partial<Record<"powerplay" | "middle" | "death", number>> = { powerplay: v, middle: v, death: v }) =>
  P(id, { rar: v * 4, oversCapacity: 4, bowlingType: "pace", battingOption: false, battingSlot: "finish", phaseValue: { powerplay: ph.powerplay ?? null, middle: ph.middle ?? null, death: ph.death ?? null }, ballsFacedPerMatch: 2 });
const squad: SquadCandidate[] = [
  P("k", { keeper: true, rar: 3, rarBat: 3, battingSlot: "top" }), P("o1", { rar: 4, rarBat: 4, battingSlot: "top" }), P("o2", { rar: 3, rarBat: 3, battingSlot: "top" }),
  P("m1", { rar: 2, rarBat: 2 }), P("f1", { rar: 2, rarBat: 2, battingSlot: "finish" }),
  P("s1", { rar: 2, oversCapacity: 4, bowlingType: "spin", battingSlot: "finish", phaseValue: { powerplay: null, middle: 0.3, death: null } }),
  bowler("b1", 0.3), bowler("b2", 0.2), bowler("b3", 0.2), P("s2", { rar: 1, oversCapacity: 4, bowlingType: "spin", battingOption: false, battingSlot: "finish", phaseValue: { powerplay: null, middle: 0.2, death: null } }),
];
const pool: Record<string, SquadCandidate> = {
  "1": P("rana", { rar: 6, rarBat: 6, battingSlot: "middle" }),
  "2": P("top-a", { rar: 5, rarBat: 5, battingSlot: "top" }), "3": P("top-b", { rar: 1, rarBat: 1, battingSlot: "top" }),
  "4": P("mid-a", { rar: 5, rarBat: 5, battingSlot: "middle" }), "5": P("mid-b", { rar: 1, rarBat: 1, battingSlot: "middle" }),
  "6": bowler("death-a", 1.2, { death: 1.2 }), "7": bowler("death-b", 0.1, { death: 0.1 }),
};
const cand = (sr: number) => pool[String(sr)] ?? null;
const rung = (sr: number, score: number, chance = 0.8, price = 200) => ({ srNo: sr, name: pool[String(sr)].name, score, priceLakh: price, chance });

test("1. same option counts, different XI strength: different evaluations", () => {
  // Two roles, each with the same number of options; what differs is who they are.
  const strong: RoleIn[] = [{ mandateId: "T-1", role: "No. 3", ladder: [rung(1, 70), rung(2, 60), rung(3, 55)] }, { mandateId: "T-2", role: "No. 4", ladder: [rung(1, 68), rung(4, 60), rung(5, 55)] }];
  const weak: RoleIn[] = [{ mandateId: "T-1", role: "No. 3", ladder: [rung(1, 70), rung(3, 60), rung(2, 55)] }, { mandateId: "T-2", role: "No. 4", ladder: [rung(1, 68), rung(5, 60), rung(4, 55)] }];
  const a = evaluatePathways({ srNo: 1, name: "rana" }, strong, squad, cand), b = evaluatePathways({ srNo: 1, name: "rana" }, weak, squad, cand);
  assert.equal(a.method, "xi");
  assert.deepEqual(a.pathways.map((p) => p.flexibility).sort(), b.pathways.map((p) => p.flexibility).sort(), "same flexibility counts");
  assert.ok(Math.abs(a.best.expected - b.best.expected) > 0.05, `XI strength differs (${a.best.expected} vs ${b.best.expected})`);
});

test("2. a pathway with fewer alternatives can rank higher", () => {
  // Placing him at No. 3 leaves No. 4 one strong option; at No. 4 leaves No. 3 two weak ones.
  const roles: RoleIn[] = [{ mandateId: "T-1", role: "No. 3", ladder: [rung(1, 70), rung(3, 55), rung(2, 52, 0.05)] }, { mandateId: "T-2", role: "No. 4", ladder: [rung(1, 68), rung(4, 66)] }];
  const r = evaluatePathways({ srNo: 1, name: "rana" }, roles, squad, cand);
  const at3 = r.pathways.find((p) => p.placedAt === "T-1")!, at4 = r.pathways.find((p) => p.placedAt === "T-2")!;
  assert.ok(at3.flexibility < at4.flexibility, "No. 3 placement keeps fewer options");
  assert.ok(r.pathways.indexOf(at3) < r.pathways.indexOf(at4), `but ranks higher on side strength (${at3.expected} vs ${at4.expected})`);
});

test("3. Rana moves between positions without filling two vacancies", () => {
  const roles: RoleIn[] = [{ mandateId: "T-1", role: "No. 3", ladder: [rung(1, 70, 1), rung(2, 60, 1)] }, { mandateId: "T-2", role: "No. 4", ladder: [rung(1, 68, 1), rung(4, 60, 1)] }];
  const r = evaluatePathways({ srNo: 1, name: "rana" }, roles, squad, cand);
  assert.equal(r.pathways.length, 3, "him at No. 3, him at No. 4, without him");
  for (const p of r.pathways) {
    const ids = p.likely.map((l) => l.srNo).filter((x) => x != null);
    assert.equal(new Set(ids).size, ids.length, `${p.label}: nobody fills two roles`);
    assert.equal(ids.filter((x) => x === 1).length, p.placedAt ? 1 : 0, `${p.label}: Rana appears once only where placed`);
  }
});

// ---- real data
const c = ctx();
const sr = (n: string) => c.players.find((p) => p.displayName.includes(n))!.listSrNo;
const taide = sr("Taide");
const wanters = [...new Set([...c.reqs].flatMap(([t, qs]) => qs.filter((q) => (c.suit.get(q.mandateId)?.get(taide)?.score ?? 0) >= 50).map(() => t)))];
const comparable = (t: string) => { const out = new Set<number>(); for (const q of c.reqs.get(t as never) ?? []) if ((c.suit.get(q.mandateId)?.get(taide)?.score ?? 0) >= 50) for (const [x, s] of c.suit.get(q.mandateId)!) if (s.score >= 50 && x < 88 && x !== taide) out.add(x); return [...out]; };
const others = TEAMS.filter((t) => !wanters.includes(t));
const used = new Set<number>(), hit: AuctionEvent[] = [], miss: AuctionEvent[] = [];
wanters.forEach((t, i) => { const x = comparable(t).find((y) => !used.has(y)); if (x == null) return; used.add(x); hit.push({ type: "sold", srNo: x, team: t as never, priceLakh: 100 }); miss.push({ type: "sold", srNo: x, team: others[i % others.length] as never, priceLakh: 100 }); });

test("4-5. early openers bought by the teams that wanted Taide lower his odds; bought elsewhere raise them", () => {
  assert.ok(wanters.length >= 3 && hit.length >= 3, "enough teams want an Indian opener");
  const base = presentedChance(buildState(), taide), a = presentedChance(buildState(hit), taide), b = presentedChance(buildState(miss), taide);
  assert.ok(effectiveDemand(buildState(hit), taide) < effectiveDemand(buildState(miss), taide), "credible demand follows who still needs one");
  assert.ok(a < base && base < b, `called odds: success ${a} < baseline ${base} < missed ${b}`);
});

test("6. no slot, no overseas slot or no purse: no credible demand", () => {
  const st0 = buildState(), mi = st0.teams.MI;
  const os = c.players.find((p) => p.overseas && p.listSrNo > 100 && bidderAt(st0, "MI", p.listSrNo).afford !== "blocked" && bidderAt(st0, "MI", p.listSrNo).afford != null);
  assert.ok(os, "MI has an open overseas target");
  // Spend MI's purse on one player: every remaining target becomes blocked or unaffordable.
  const big = c.players.find((p) => !p.overseas && p.listSrNo < 30)!;
  const broke = buildState([{ type: "sold", srNo: big.listSrNo, team: "MI", priceLakh: mi.purse - 10 }]);
  for (const p of c.players) { const b = bidderAt(broke, "MI", p.listSrNo); assert.ok(b.afford == null || b.afford === "blocked" || b.afford === "inaccessible", `${p.displayName}: ${b.afford}`); }
  // Fill MI's overseas slots: overseas players become blocked for MI.
  const fos = c.players.filter((p) => p.overseas && p.listSrNo !== os!.listSrNo).slice(0, mi.overseasSlots);
  const full = buildState(fos.map((p) => ({ type: "sold" as const, srNo: p.listSrNo, team: "MI" as const, priceLakh: p.reservePriceLakh })));
  assert.equal(bidderAt(full, "MI", os!.listSrNo).afford, "blocked");
});

test("7-8. scenario prices move bidder affordability both ways", () => {
  const off = buildState(), up = buildState(miss), down = buildState([{ type: "sold", srNo: sr("Nissanka"), team: "SRH", priceLakh: 400 }, { type: "sold", srNo: sr("Fraser-McGurk"), team: "DC", priceLakh: 300 }]);
  const order = ["inaccessible", "stretch", "feasible", "comfortable"];
  let worse = 0, better = 0;
  for (const [st, sign] of [[up, -1], [down, 1]] as const) for (const p of c.players) {
    const m1 = marketAt(st, p); if (!m1.scenario) continue;
    for (const t of TEAMS) {
      const b0 = bidderAt(off, t, p.listSrNo), b1 = bidderAt(st, t, p.listSrNo);
      if (!b0.ceilingLakh || !b1.ceilingLakh || b0.ceilingLakh !== b1.ceilingLakh) continue; // same ceiling: only price moved
      const d = order.indexOf(String(b1.afford)) - order.indexOf(String(b0.afford));
      if (d < 0) worse++; if (d > 0) better++;
      assert.equal(b1.afford, affordClass(b1.ceilingLakh, m1), "class read from the scenario price");
    }
  }
  // Real data: a scenario price drop makes some bidder better placed with an unchanged ceiling.
  assert.ok(better > 0, `price-only class moves: ${worse} worse, ${better} better`);
  // Buys rarely raise demand in this model (they use up purse, slots and roles), so the rise is checked on a constructed range:
  // the same ceiling against a higher range falls from feasible to stretch to inaccessible.
  assert.equal(affordClass(250, { p10: 200, p50: 240, p90: 300 }), "feasible");
  assert.equal(affordClass(250, { p10: 240, p50: 280, p90: 400 }), "stretch");
  assert.equal(affordClass(250, { p10: 300, p50: 400, p90: 600 }), "inaccessible");
});

test("9. Price Lab and Competition Index read identical scenario prices", () => {
  const ev = hit, st = buildState(ev), comp = competitionAt(ev)!;
  for (const row of comp.players) { const m = marketAt(st, c.bySr.get(row.listSrNo)!); assert.deepEqual([row.price.p10, row.price.p50, row.price.p90], [m.p10, m.p50, m.p90], `#${row.listSrNo}`); }
  assert.equal(comp.meta.intel.version, scenarioIntel(st).version, "one versioned result");
  assert.ok(comp.meta.intel.converged && comp.meta.intel.iterations <= 6, "reconciliation converged within the limit");
});

test("10. Buy Now responds to the scenario", () => {
  const a = ledger(), b = ledger(miss);
  const key = (p: { srNo: number; teams: { team: string; roleId: string; buyNow?: string }[] }) => p.teams.map((t) => `${p.srNo}|${t.team}|${t.roleId}|${t.buyNow}`);
  const before = new Set(a.players.flatMap(key)), after = b.players.flatMap(key);
  assert.ok(after.some((k) => !before.has(k)), "some team's Buy Now call changes");
});

test("11-12. reset restores the baseline; official data is never written", () => {
  const files = ["registry.json", "presentation.json", "nexus.json"].map((f) => path.join(path.dirname(registryPath()), f)).filter((f) => fs.existsSync(f));
  const hash = () => files.map((f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"));
  const h0 = hash(), off0 = competitionSnapshot()!;
  competitionAt(miss); ledger(hit); scenarioIntel(buildState(miss));
  const reset = buildState([]);
  assert.equal(scenarioIntel(reset).version, scenarioIntel(buildState()).version, "empty scenario = official");
  for (const p of c.players.slice(0, 60)) { assert.deepEqual(marketAt(reset, p), marketOf(p)); assert.equal(presentedChance(reset, p.listSrNo), presentedChance(buildState(), p.listSrNo)); }
  assert.deepEqual(hash(), h0, "registry, presentation and Nexus files unchanged");
  assert.equal(competitionSnapshot(), off0, "official index untouched");
  assert.equal(buildState().events.filter((e) => e.source === "scenario").length, 0, "official state has no scenario events");
});
