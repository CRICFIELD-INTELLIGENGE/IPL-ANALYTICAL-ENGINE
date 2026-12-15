// Exhaustive audit: every registry player × every franchise mandate. A hard tactical mismatch is a player the shared
// suitability table (ctx().suit, consumed by Strategy, Playbook, Competition, Navigator and Price Lab) lists for a
// mandate he cannot fill. The rules below are written independently of requirement.ts eligible() on purpose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ctx } from "../src/services/auction-plan/plan";
import { playingSpecialism, type Requirement } from "../src/services/auction-plan/requirement";
import type { RegistryPlayer } from "../src/services/auction-2027/registry";
import { boardKeysForRequirement, getAllV10Boards, isV10Added, isV10Removed } from "../src/services/auction-2027/v10-rankings";
import v10Json from "../data/auction-2027/vacancy-preferences-v10.json";

function hardMismatches(p: RegistryPlayer, q: Requirement): string[] {
  const out: string[] = [];
  const st = (p.bowlingStyle ?? "").toLowerCase();
  const pace = /fast|medium/.test(st), spin = /spin|orthodox|unorthodox/.test(st);
  const s = playingSpecialism(p);
  if (p.overseas !== q.overseas) out.push("nationality");
  if (p.retentionConflict) out.push("retention conflict");
  const keys = boardKeysForRequirement(q);
  if (keys.length && keys.every((k) => isV10Removed(p.listSrNo, k))) out.push("removed from approved board");
  // The owner's own addition to the approved board is the approved specialism; every other attribute stays mandatory.
  const approvedReclass = keys.some((k) => isV10Added(p.listSrNo, k));
  const battingPath = q.discipline === "ar" && q.either && (s === "BATTER" || s === "WICKETKEEPER");
  if ((q.discipline === "bowl" || q.discipline === "ar") && !battingPath) {
    if (p.tactical?.excludeFromBowlingPools) out.push("excluded from bowling pools");
    if (!pace && !spin) out.push("does not bowl");
    if (q.bowl === "pace" && !pace) out.push("bowling type: needs pace");
    if (q.bowl === "spin" && !spin) out.push("bowling type: needs spin");
    if (q.leftArm && !/^left arm/.test(st)) out.push("bowling arm: needs left-arm");
    if (q.spin === "leg" && !/leg spin/.test(st)) out.push("spin type: needs leg-spin");
    if (q.spin === "wrist" && !/leg spin|unorthodox/.test(st)) out.push("spin type: needs wrist-spin");
    if (q.spin === "off" && !/off spin/.test(st)) out.push("spin type: needs off-spin");
    if (q.specialist && s !== "BOWLER") out.push(`specialist: plays as ${s}`);
    if (q.discipline === "bowl" && !approvedReclass && (s === "BATTER" || s === "WICKETKEEPER")) out.push(`bowler role: plays as ${s}`);
  }
  if ((q.discipline === "wk" || q.wkCapable) && s !== "WICKETKEEPER") out.push("wicketkeeping");
  if (q.young && (p.age ?? 99) > 24) out.push("age: needs young (≤24)");
  if (q.discipline === "bat" && !approvedReclass && s === "BOWLER") out.push("batting role: plays as BOWLER");
  return out;
}

test("Audit: zero hard tactical mismatches across every player × mandate", () => {
  const c = ctx();
  const rows: string[] = [];
  let pairs = 0, listed = 0;
  for (const qs of c.reqs.values()) for (const q of qs) {
    const m = c.suit.get(q.mandateId)!;
    for (const p of c.players) {
      pairs++;
      if (!m.has(p.listSrNo)) continue;
      listed++;
      const bad = hardMismatches(p, q);
      if (bad.length) rows.push(`${q.mandateId} ${q.role} ← #${p.listSrNo} ${p.displayName} [${p.overseas ? "OS" : "IND"} ${playingSpecialism(p)} ${p.bowlingStyle ?? "-"}]: ${bad.join(", ")}`);
    }
  }
  console.log(`audited ${pairs} player×mandate pairs, ${listed} listed, ${rows.length} hard mismatches`);
  if (rows.length) console.log(rows.join("\n"));
  assert.equal(rows.length, 0);
});

test("Audit: all 24 V10 boards match the submitted JSON order exactly", () => {
  const raw = v10Json as unknown as { orders: Record<string, number[]>; boards: Record<string, { removed?: number[] }> };
  const boards = getAllV10Boards();
  assert.equal(boards.length, 24);
  for (const b of boards) {
    const removed = new Set(raw.boards[b.key].removed ?? []);
    const expected = (raw.orders[b.key] ?? []).filter((lot) => !removed.has(lot));
    assert.deepEqual(b.entries.map((e) => e.lot), expected, `${b.key} order`);
    // Ranks are 1..n with no gaps, so a removed lot never leaves a hole in the approved order.
    assert.deepEqual(b.entries.map((e) => e.rank), expected.map((_, i) => i + 1), `${b.key} ranks contiguous`);
  }
});

test("Tactical Rank is the approved board rank; contextual ranks are separate and nomination covers only accelerated/recall", async () => {
  const { buildState, TEAMS } = await import("../src/services/auction-plan/plan");
  const { rankFranchiseCandidates, classifyTenTeamCompetition } = await import("../src/services/auction-plan/collective-intel");
  const { getV10Rank } = await import("../src/services/auction-2027/v10-rankings");
  const st = buildState();
  const c = ctx();
  for (const t of TEAMS) {
    const rows = rankFranchiseCandidates(t, st);
    const q = c.reqs.get(t)!.find((r) => st.teams[t].filled[r.mandateId] == null)!;
    const keys = boardKeysForRequirement(q);
    for (const r of rows) {
      const expected = keys.map((k) => getV10Rank(r.srNo, k)).find((x) => x != null) ?? null;
      assert.equal(r.tacticalRank, expected, `${t} #${r.srNo} tactical rank must be the approved board rank`);
      if (r.nominationPriority != null) assert.ok(r.decision === "Nominate later" || r.decision === "Recall");
    }
    assert.deepEqual(rows.map((r) => r.acquisitionPriority), rows.map((_, i) => i + 1));
  }
  // Competition: no franchise shows active demand from a below-credible (<50) or structural match.
  for (const p of c.players.slice(0, 120)) for (const e of classifyTenTeamCompetition(st, p.listSrNo)) {
    if (e.demandLevel === "active_bidding" || e.demandLevel === "feasible_bidding") assert.ok(e.suitabilityScore >= 50, `${e.team} active on #${p.listSrNo} at fit ${e.suitabilityScore}`);
  }
});
