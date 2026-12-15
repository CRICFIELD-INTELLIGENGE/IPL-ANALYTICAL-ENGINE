import { test } from "node:test";
import assert from "node:assert/strict";
import { getAllV10Boards, getPlayerV10Profile, getV10Board, getV10Meta, getV10Rank } from "../src/services/auction-2027/v10-rankings";
import { getRegistry, queryRegistry } from "../src/services/auction-2027/registry";
import { classificationSnapshot } from "../src/services/auction-2027/classification";
import { navigatorSnapshot } from "../src/services/auction-2027/navigator";
import { eligible, parseMandate } from "../src/services/auction-plan/requirement";
import { classifyTenTeamCompetition } from "../src/services/auction-plan/collective-intel";
import { buildState } from "../src/services/auction-plan/plan";

test("V10 Import: 24 boards, 558 entries, 266 unique players, 73 added, 73 removed, 150 overrides", () => {
  const meta = getV10Meta();
  assert.equal(meta.boardsCount, 24);
  assert.equal(meta.entriesCount, 558);
  assert.equal(meta.uniquePlayersCount, 266);
  assert.equal(meta.addedCount, 73);
  assert.equal(meta.removedCount, 73);
  assert.equal(meta.overridesCount, 150);

  // Naman Tiwari (#59): rank 6 in pp-IND (primary), rank 40 in midpace-IND (user-added)
  assert.equal(getV10Rank(59, "pp-IND"), 6);
  assert.equal(getV10Rank(59, "midpace-IND"), 40);
  const prof59 = getPlayerV10Profile(59);
  const midMem = prof59.memberships.find((m) => m.boardKey === "midpace-IND");
  assert.equal(midMem?.isUserAdded, true);
});

test("V10 Provenance, Unranked Players, Removals & Name Disambiguation", () => {
  const reg = getRegistry()!;
  // Unranked players get null bestRank (no fabricated ranks)
  const unranked = reg.players.filter((p) => getPlayerV10Profile(p.listSrNo).memberships.length === 0);
  assert.ok(unranked.length > 0);
  for (const p of unranked) {
    assert.equal(getPlayerV10Profile(p.listSrNo).bestRank, null);
  }

  // Indian & Overseas segregation on V10 boards
  for (const b of getAllV10Boards()) {
    for (const e of b.entries) {
      const p = reg.players.find((x) => x.listSrNo === e.lot)!;
      assert.equal(p.overseas, b.nationality === "OS", `${b.key} lot #${e.lot} nationality mismatch`);
    }
  }

  // Removed players are excluded from that category's eligibility
  const ppInd = getV10Board("pp-IND")!;
  if (ppInd.removedSet.size > 0) {
    const remLot = [...ppInd.removedSet][0];
    const remPlayer = reg.players.find((x) => x.listSrNo === remLot)!;
    const req = parseMandate({ id: "TEST-PP", role: "Indian powerplay pacer", nationality: "IND", priority: "P0", deployment: "Starting XI", gapType: "test" }, "CSK");
    assert.equal(eligible(remPlayer, req), false);
  }

  // Universal rank preserved when filtering left-arm pacers in pp-IND
  const leftArmPp = ppInd.entries.filter((e) => {
    const p = reg.players.find((x) => x.listSrNo === e.lot);
    return /left/i.test(p?.bowlingStyle ?? "");
  });
  for (let i = 1; i < leftArmPp.length; i++) {
    assert.ok(leftArmPp[i].rank > leftArmPp[i - 1].rank, "Universal rank order preserved under left-arm filter");
  }
});

test("V10 Cross-Module Integration: Registry, Role Matrix, Navigator & 10-Team Competition", () => {
  const rq = queryRegistry({ sort: "list", pageSize: 5 })!;
  assert.equal(rq.total, 296);

  const cl = classificationSnapshot()!;
  assert.equal(cl.v10Boards?.length, 24);
  assert.equal(cl.meta.v10?.entriesCount, 558);

  const nav = navigatorSnapshot()!;
  const pacePp = nav.positions.find((p) => p.id === "pace-pp")!;
  assert.ok(pacePp.candidates.length > 0 && pacePp.credible > 0);

  // Collective competition counts each franchise exactly once (10 entries total)
  const st = buildState();
  const comp = classifyTenTeamCompetition(st, 59);
  assert.equal(comp.length, 10);
  assert.equal(new Set(comp.map((c) => c.team)).size, 10);
});
