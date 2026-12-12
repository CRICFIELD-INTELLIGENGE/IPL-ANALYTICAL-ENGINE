import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { classificationSnapshot, classificationState, DEFINITIONS } from "../src/services/auction-2027/classification";
import { getRegistry, registryPath } from "../src/services/auction-2027/registry";
import { targetsBySr } from "../src/services/auction-plan/plan";

const s = classificationState();
const reg = getRegistry()!;
const byName = (n: string) => [...s!.byId.values()].find((c) => c.name.includes(n))!;

test("every official candidate is classified, with a recruitment category and an evidence level", () => {
  assert.ok(s, "registry and player-evidence.json must be built");
  assert.equal(s!.byId.size, reg.players.length);
  for (const c of s!.byId.values()) {
    assert.ok(["Indian capped", "Indian uncapped", "Overseas capped", "Overseas uncapped", "Associate"].includes(c.recruitment), c.name);
    assert.ok(["record", "profile"].includes(c.evidence), c.name);
  }
});

test("one primary slot at most; adaptations are never primary, regular or counted as record", () => {
  for (const c of s!.byId.values()) {
    assert.ok(c.batting.slots.filter((x) => x.level === "primary").length <= 1, c.name);
    for (const x of c.batting.slots) assert.equal(x.basis === "adaptation", x.level === "adaptation", `${c.name} ${x.slot}`);
    assert.equal(new Set(c.batting.slots.map((x) => x.slot)).size, c.batting.slots.length, `${c.name}: a slot listed twice`);
  }
});

test("no profile-only player carries a record-based tag", () => {
  for (const c of s!.byId.values()) if (c.evidence === "profile" && c.batting.period === "window")
    for (const t of [...c.batting.tactical, ...c.bowling.jobs]) assert.notEqual(t.basis, "record", `${c.name}: ${t.tag}`);
});

test("matrix: at most one deployment per team, alternatives exclude it, ceilings inside the purse", () => {
  for (const [id, cells] of s!.matrix) {
    assert.equal(new Set(cells.map((m) => m.team)).size, cells.length, `player ${id}: a team counted twice`);
    for (const m of cells) {
      assert.ok(m.score >= 50 && m.score <= 100, `${id} ${m.team}`);
      assert.ok(!m.alternatives.some((a) => a.role === m.role && a.priority === m.priority), `${id} ${m.team}: deployment repeated as alternative`);
      if (m.ceilingLakh != null) assert.ok(m.ceilingLakh > 0 && m.ceilingLakh < 20000, `${id} ${m.team} ceiling ${m.ceilingLakh}`);
    }
  }
});

test("matrix Plan A/B/C agrees with Auction Strategy (same targets as Player Pool)", () => {
  const targets = targetsBySr();
  for (const [id, cells] of s!.matrix) for (const m of cells) if (m.plan) {
    assert.ok((targets.get(id) ?? []).some((t) => t.team === m.team && t.plan === m.plan && t.role === m.role), `${id} ${m.team} Plan ${m.plan} ${m.role}`);
  }
});

test("known cases: Hetmyer is a No. 4 who also bats at 3, Stokes is a comeback with career slots, Wadhera plays as a batter", () => {
  const h = byName("Hetmyer");
  assert.equal(h.batting.slots.find((x) => x.level === "primary")?.slot, "No. 4");
  // Since the Dec 2026 scout-table refresh his CPL/ILT20/T20I innings count: 19 at No. 3, so it is record, not adaptation.
  assert.equal(h.batting.slots.find((x) => x.slot === "No. 3")?.basis, "record");
  const st = byName("Stokes");
  assert.equal(st.batting.period, "career");
  assert.ok(st.experience.some((t) => t.tag === "Comeback") && !st.experience.some((t) => t.tag === "Cross-format prospect"));
  assert.match(byName("Wadhera").allRounder?.tag ?? "", /plays as: batter/);
  assert.ok(DEFINITIONS.bowling.includes("not classified"));
});

test("the existing classification snapshot preserves reviewed style and unknown phase coverage", () => {
  const snapshot = classificationSnapshot();
  assert.ok(snapshot);
  assert.deepEqual(snapshot.players.map(player => player.listSrNo), reg.players.map(player => player.listSrNo));
  const mandal = snapshot.players.find(player => player.listSrNo === 142);
  assert.deepEqual(mandal?.bowling.style, [{
    tag: "Left-arm orthodox", basis: "list", source: "owner", note: "Reviewed tactical style; auction register: LEFT ARM Unorthodox",
  }]);
  const mavi = snapshot.players.find(player => player.listSrNo === 84);
  assert.ok(mavi && mavi.bowling.balls < 60);
  assert.deepEqual(mavi.bowling.jobs, []);
});

test("the classification snapshot declines stale batting evidence after a registry refresh", (t) => {
  const evidencePath = path.join(path.dirname(registryPath()), "player-evidence.json");
  const originalRead = fs.readFileSync;
  const evidence = JSON.parse(originalRead(evidencePath, "utf8"));
  const read = t.mock.method(fs, "readFileSync", (file: Parameters<typeof originalRead>[0], options?: Parameters<typeof originalRead>[1]) =>
    file === evidencePath ? JSON.stringify(evidence) : originalRead(file, options));

  evidence.registryVersion = "previous-registry";
  assert.equal(classificationSnapshot(), null);
  evidence.registryVersion = reg.version;
  evidence.window.to = "2026-12-01";
  assert.equal(classificationSnapshot(), null);
  read.mock.restore();
  assert.ok(classificationSnapshot());
});
