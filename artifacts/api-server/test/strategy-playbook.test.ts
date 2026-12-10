import { test } from "node:test";
import assert from "node:assert/strict";
import { playbook, tierOf } from "../src/services/auction-plan/playbook";

const pb = playbook();

test("every kept strategy is feasible: under the spend cap, within overseas slots, no player used twice", () => {
  for (const t of Object.values(pb.teams)) {
    assert.ok(t.feasible > 0, `${t.team} has strategies`);
    for (const s of t.leaderboard) {
      assert.ok(s.spendLakh <= t.spendCapLakh, `${t.team} ${s.archetype} spend`);
      const ids = s.picks.map((p) => p.srNo).filter((x) => x != null);
      assert.equal(new Set(ids).size, ids.length, `${t.team} duplicate player`);
      const os = s.picks.filter((p) => p.srNo != null && t.roles.find((r) => r.id === p.roleId)!.overseas).length;
      assert.ok(os <= t.overseasSlots, `${t.team} overseas`);
      for (const p of s.picks) if (p.srNo != null) assert.equal(p.tier, tierOf(p.p50));
    }
  }
});

test("archetypes hold their definition", () => {
  for (const t of Object.values(pb.teams)) for (const s of t.best) {
    if (s.archetype === "Value spread") assert.ok(s.picks.every((p) => p.p50 < 300), `${t.team} value`);
    if (s.archetype === "Double premium") assert.ok(s.picks.filter((p) => p.p50 >= 500).length >= 2, `${t.team} double`);
  }
});

test("a purchase removes the player from every strategy and lowers the buyer's purse", () => {
  const dc = pb.teams.DC, top = dc.best.flatMap((s) => s.picks).find((p) => p.srNo != null && p.p50 >= 300)!;
  const after = playbook([{ type: "sold", srNo: top.srNo!, team: "LSG", priceLakh: top.p50 }], ["DC", "LSG"]);
  for (const s of after.teams.DC.leaderboard) assert.ok(!s.picks.some((p) => p.srNo === top.srNo), "sold player gone");
  assert.equal(after.rivals.find((r) => r.team === "LSG")!.purseLakh, pb.rivals.find((r) => r.team === "LSG")!.purseLakh - top.p50);
});
