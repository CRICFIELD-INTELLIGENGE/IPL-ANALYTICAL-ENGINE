// 282-player reconciliation: every official player reachable in every comprehensive view, joined on the list number.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry } from "../src/services/auction-2027/registry";
import { navigatorSnapshot } from "../src/services/auction-2027/navigator";
import { competitionSnapshot } from "../src/services/auction-2027/competition-index";
import { ledger } from "../src/services/auction-plan/target-ledger";
import { marketOf, ctx } from "../src/services/auction-plan/plan";
import { showcaseRow } from "../src/services/auction-2027/showcase";

const reg = getRegistry()!, ids = reg.players.map((p) => p.listSrNo);

test("300 official identities in 40 sets", () => {
  assert.equal(ids.length, 300);
  assert.equal(new Set(ids).size, 300);
  assert.equal(new Set(reg.players.map((p) => p.setNo)).size, 40);
  for (const p of reg.players.filter((x) => !x.late)) { const s = showcaseRow(p.listSrNo); assert.ok(s, `#${p.listSrNo} in the showcase`); }
});

test("Navigator: an identity record for all 300; unscored players carry a status, never an invented fit", () => {
  const nav = navigatorSnapshot()!;
  assert.equal(Object.keys(nav.players).length, 300);
  for (const sr of ids) assert.ok(nav.players[sr], `#${sr}`);
  for (const pos of nav.positions) {
    const seen = new Set<number>();
    for (const c of pos.candidates) {
      assert.ok(!seen.has(c.listSrNo), `${pos.id}: #${c.listSrNo} listed once`); seen.add(c.listSrNo);
      if (c.fit == null) assert.ok(["conditional", "developmental", "unassessed"].includes(c.status), `${pos.id} #${c.listSrNo} unscored status`);
      else assert.ok(c.status === (c.fit >= 50 ? "credible" : "depth"));
    }
    // Scored players first, then unscored: no fit gets pushed below an unscored entry.
    const firstUnscored = pos.candidates.findIndex((c) => c.fit == null);
    if (firstUnscored >= 0) assert.ok(pos.candidates.slice(firstUnscored).every((c) => c.fit == null), `${pos.id}: unscored listed after scored`);
  }
});

test("Competition Index: 3,000 player x team and 400 set x team assessments, no hidden candidates", () => {
  const comp = competitionSnapshot()!;
  assert.equal(comp.players.length, 300);
  const pairs = new Set(comp.players.flatMap((p) => p.byTeam.map((b) => `${p.listSrNo}|${b.team}`)));
  assert.equal(pairs.size, 3000);
  for (const p of comp.players) for (const b of p.byTeam) assert.ok(b.reason && b.reason.length > 10, `#${p.listSrNo} ${b.team} has a reason`);
  assert.equal(comp.sets.length, 40);
  assert.equal(comp.sets.reduce((a, s) => a + s.byTeam.length, 0), 400);
  const ORDER = ["primary", "secondary", "backup", "opportunistic"];
  for (const s of comp.sets) for (const b of s.byTeam) {
    // Derived from the player x team records: same counts, every active player named, levels in order.
    const active = comp.players.filter((p) => p.setNo === s.setNo).map((p) => p.byTeam.find((x) => x.team === b.team)!).filter((x) => ORDER.includes(x.level));
    assert.equal(b.targets.length, active.length, `set ${s.code} ${b.team}`);
    assert.equal(b.targets.length, b.primary + b.secondary + b.backup + b.opportunistic);
    const lv = b.targets.map((t) => ORDER.indexOf(t.level));
    assert.deepEqual(lv, [...lv].sort((x, y) => x - y), `set ${s.code} ${b.team}: P, S, B, O order`);
    assert.equal(new Set(b.targets.map((t) => t.srNo)).size, b.targets.length);
  }
});

test("Ledger: all ten franchise assessments for every player; one canonical price per player", () => {
  const l = ledger(), c = ctx();
  assert.equal(l.players.length, 300);
  for (const p of l.players) {
    assert.equal(p.assessments.length, 10, `#${p.srNo}`);
    const m = marketOf(c.bySr.get(p.srNo)!);
    assert.ok(m.p50 > 0, `#${p.srNo} has a price (reserve basis allowed)`);
    assert.equal(p.p50, m.p50, `#${p.srNo}: ledger and market agree`);
  }
  const comp = competitionSnapshot()!;
  for (const p of comp.players) assert.equal(p.p50, l.players.find((x) => x.srNo === p.listSrNo)!.p50, `#${p.listSrNo}: competition and ledger agree`);
});
