// Owner role showcase: orders and filters the official list, and fills role fits where our ball record is missing or thin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry, queryRegistry } from "../src/services/auction-2027/registry";
import { ownerEvidence, ownerRoleScore, scouting, showcaseRolesFor, showcaseRow } from "../src/services/auction-2027/showcase";
import { eligible, suitability, type Requirement } from "../src/services/auction-plan/requirement";

const all = (q: Parameters<typeof queryRegistry>[0]) => queryRegistry({ ...q, pageSize: 100, page: 1 })!;

test("balanced mode follows the file's rank; unassessed last, by scouting rating then list order", () => {
  const rows = [1, 2, 3].flatMap((page) => queryRegistry({ sort: "showcase", pageSize: 100, page })!.rows);
  assert.equal(rows.length, 296);
  const ranked = rows.filter((r) => r.showcase && !r.showcase.unassessed), tail = rows.filter((r) => !r.showcase || r.showcase.unassessed);
  assert.deepEqual(rows.slice(-tail.length).map((r) => r.listSrNo), tail.map((r) => r.listSrNo));
  const rated = (sr: number) => { const x = scouting().get(sr); return x && !x.hold ? x.best : null; };
  const k = tail.findIndex((r) => rated(r.listSrNo) == null);
  for (let i = 1; i < tail.length; i++) {
    if (k < 0 || i < k) assert.ok(rated(tail[i - 1].listSrNo)! >= rated(tail[i].listSrNo)!, "rated unassessed by rating");
    else if (i > k) assert.ok(tail[i - 1].listSrNo < tail[i].listSrNo, "the rest in list order");
  }
  if (k >= 0) assert.ok(tail.slice(k).every((r) => rated(r.listSrNo) == null));
  const withRank = ranked.filter((r) => r.showcase!.ranks.balanced != null);
  for (let i = 1; i < withRank.length; i++) assert.ok(withRank[i - 1].showcase!.ranks.balanced! < withRank[i].showcase!.ranks.balanced!);
});

test("role and category filters narrow; counts ignore their own filter", () => {
  const leg = all({ sort: "showcase", roles: "Leg-spin / wrist spin" });
  assert.ok(leg.rows.every((r) => r.showcase!.roles.some((x) => x.role === "Leg-spin / wrist spin")));
  const iu = all({ sort: "showcase", roles: "Leg-spin / wrist spin", cohort: "Indian Uncapped" });
  assert.ok(iu.total < leg.total && iu.rows.every((r) => r.showcase!.cohort === "Indian Uncapped"));
  assert.equal(iu.facets.showcase.cohorts.find((c) => c.value === "Overseas Capped")?.count, leg.rows.filter((r) => r.showcase!.cohort === "Overseas Capped").length);
  assert.equal(all({ cohort: "Overseas Capped" }).total, 60, "64 on the first register less four withdrawn");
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

const base: Requirement = { mandateId: "T-2", team: "MI", priority: "P1", role: "test", deployment: "", gapType: "", overseas: false, discipline: "bowl", bowl: "pace", spin: null, leftArm: false, phase: null, phaseFlexible: true, bat: null, wkCapable: false, young: false, startingXi: false };

test("manual scouting: usable ratings win over the showcase, watchlist and held ones never feed a fit", () => {
  const s = scouting();
  assert.equal(s.size, 172);
  let used = 0;
  for (const [sr, x] of s) {
    for (const q of [base, { ...base, phase: "death" as const }, { ...base, discipline: "bat" as const, bowl: null, bat: null }]) {
      const own = ownerRoleScore(sr, q);
      if (x.hold) assert.equal(own, null, "held: no owner evidence at all");
      else if (own?.status === "manual scouting") { assert.ok(x.usable); assert.equal(own.score, x.ratings[own.role]); used++; }
      // A rating for an unverified phase or slot never answers a role that names one.
      if (q.phase === "death") assert.notEqual(own?.role, "Pace · phase unverified");
    }
    if (!x.usable) assert.ok(![base].some((q) => ownerRoleScore(sr, q)?.status === "manual scouting"));
  }
  assert.ok(used > 0);
  // Rohit Kumar (#273): flagged for a namesake in the file, confirmed by the owner, ratings activated off the watchlist.
  const rk = s.get(273)!;
  assert.equal(rk.hold, false);
  assert.equal(rk.usable, true);
  assert.match(rk.resolved ?? "", /Identity confirmed/);
});

test("left-arm spin role takes only left-arm spinners (official right-arm leg-spinners excluded)", () => {
  const reg = getRegistry()!, q: Requirement = { ...base, discipline: "bowl", bowl: "spin", spin: "left", phase: "mid", specialist: true } as Requirement;
  for (const sr of [122, 125, 127, 179]) assert.equal(eligible(reg.players.find((p) => p.listSrNo === sr)!, q), false);
  assert.ok(reg.players.some((p) => /^left arm/i.test(p.bowlingStyle ?? "") && eligible(p, q)));
});

test("owner style resolution: Ajay Mandal bowls left-arm orthodox; the register value is kept; no wrist-spin eligibility", () => {
  const p = getRegistry()!.players.find((x) => x.listSrNo === 142)!;
  assert.equal(p.bowlingStyle, "LEFT ARM Orthodox");
  assert.equal(p.bowlingStyleRegister, "LEFT ARM Unorthodox");
  const spin = { ...base, discipline: "bowl", bowl: "spin", phase: "mid", specialist: false } as Requirement;
  assert.equal(eligible(p, { ...spin, spin: "wrist" }), false);
  assert.equal(eligible(p, { ...spin, discipline: "ar", spin: null, leftArm: true }), true);
});

test("role matrix: every player gets a place in his role type, in each team's own order", async () => {
  const { roleType, typeRanks } = await import("../../ipl-analytics/src/lib/showcase");
  const players = JSON.parse((await import("node:fs")).readFileSync(new URL("../../ipl-analytics/public/data/auction-showcase.json", import.meta.url), "utf8")).players;
  const a = typeRanks(players, (sr) => sr), b = typeRanks(players, (sr) => 1000 - sr);
  assert.equal(a.size, 282);
  const byType = new Map<string, number[]>();
  for (const [, x] of a) (byType.get(x.type) ?? byType.set(x.type, []).get(x.type)!).push(x.k);
  for (const ks of byType.values()) assert.deepEqual([...ks].sort((x, y) => x - y), ks.map((_, i) => i + 1), "places 1..n, each once");
  const sr = players[0].auction_serial;
  assert.equal(a.get(sr)!.k, 1);
  assert.equal(b.get(sr)!.k, a.get(sr)!.n, "a different team order gives a different place");
  assert.equal(roleType({ official_role: "All-rounder", bowling_style: "Left-arm orthodox" }), "Spin all-rounder");
});
