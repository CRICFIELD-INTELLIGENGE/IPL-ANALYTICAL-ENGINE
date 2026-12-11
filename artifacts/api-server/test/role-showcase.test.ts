// Owner role showcase: orders and filters the official list, and fills role fits where our ball record is missing or thin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry, queryRegistry } from "../src/services/auction-2027/registry";
import { ownerEvidence, ownerRoleScore, showcaseRolesFor, showcaseRow } from "../src/services/auction-2027/showcase";
import { suitability, type Requirement } from "../src/services/auction-plan/requirement";

const all = (q: Parameters<typeof queryRegistry>[0]) => queryRegistry({ ...q, pageSize: 100, page: 1 })!;

test("balanced mode follows the file's rank, unassessed last in list order", () => {
  const rows = [1, 2, 3].flatMap((page) => queryRegistry({ sort: "showcase", pageSize: 100, page })!.rows);
  assert.equal(rows.length, 282);
  const ranked = rows.filter((r) => !r.showcase!.unassessed), tail = rows.filter((r) => r.showcase!.unassessed);
  assert.deepEqual(rows.slice(-tail.length).map((r) => r.listSrNo), tail.map((r) => r.listSrNo));
  for (let i = 1; i < tail.length; i++) assert.ok(tail[i - 1].listSrNo < tail[i].listSrNo);
  const withRank = ranked.filter((r) => r.showcase!.ranks.balanced != null);
  for (let i = 1; i < withRank.length; i++) assert.ok(withRank[i - 1].showcase!.ranks.balanced! < withRank[i].showcase!.ranks.balanced!);
});

test("role and category filters narrow; counts ignore their own filter", () => {
  const leg = all({ sort: "showcase", roles: "Leg-spin / wrist spin" });
  assert.ok(leg.rows.every((r) => r.showcase!.roles.some((x) => x.role === "Leg-spin / wrist spin")));
  const iu = all({ sort: "showcase", roles: "Leg-spin / wrist spin", cohort: "Indian Uncapped" });
  assert.ok(iu.total < leg.total && iu.rows.every((r) => r.showcase!.cohort === "Indian Uncapped"));
  assert.equal(iu.facets.showcase.cohorts.find((c) => c.value === "Overseas Capped")?.count, leg.rows.filter((r) => r.showcase!.cohort === "Overseas Capped").length);
  assert.equal(all({ cohort: "Overseas Capped" }).total, 64);
});

test("owner evidence fills a missing record; prices (owner: false) never see it; projected roles never count", () => {
  const reg = getRegistry()!;
  const q: Requirement = { mandateId: "T-1", team: "MI", priority: "P1", role: "test spinner", deployment: "", gapType: "", overseas: false, discipline: "bowl", bowl: "spin", spin: "leg", leftArm: false, phase: "mid", phaseFlexible: true, bat: null, wkCapable: false, young: false, startingXi: false };
  let filled = 0;
  for (const p of reg.players) {
    const own = ownerRoleScore(p.listSrNo, q), withOwner = suitability(p, q), without = suitability(p, q, { owner: false });
    if (!withOwner || !without) continue;
    if (without.evidence === "profile" && own) { assert.equal(withOwner.evidence, "owner"); assert.ok(Math.abs(withOwner.score - own.fit) < 1, "score is the calibrated owner fit"); filled++; }
    if (!own) assert.deepEqual(withOwner, without);
  }
  assert.ok(filled > 0, "some leg-spinners have only owner evidence");
  for (const e of ownerEvidence().values()) assert.ok(e.roles.every((r) => !/projection|projected/i.test(r.status)));
  assert.deepEqual(showcaseRolesFor({ discipline: "bowl", bowl: "pace", spin: null, leftArm: false, phase: "death", bat: null }), ["Pace · death"]);
  assert.ok(showcaseRow(1));
});
