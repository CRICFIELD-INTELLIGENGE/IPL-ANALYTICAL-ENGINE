// Recruitment candidates come from the approved board that matches the department, in the founder's order, for all ten franchises.
// The MI overseas pace all-rounder case is the worked example; every other assertion is a general rule over all departments.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildState, ctx, setView, TEAMS, type Team } from "../src/services/auction-plan/plan";
import { departmentPool, departmentRequirements } from "../src/services/auction-plan/mandate-pool";
import { buildWarRoomState } from "../src/services/auction-plan/war-room-engine";
import { getV10Rank } from "../src/services/auction-2027/v10-rankings";
import { getFranchiseStrategy } from "../src/services/auction-plan/franchise-strategy";
import { AUCTION_PROCEDURE } from "../src/services/auction-plan/auction-procedure";

const REGULAR_THROUGH = AUCTION_PROCEDURE.regularThroughLot;
const lot = (name: string) => [...ctx().bySr.values()].find((p) => p.displayName === name)!.listSrNo;
const nameOf = (sr: number) => ctx().bySr.get(sr)!.displayName;
const MI01 = "Primary overseas AR / Hardik replacement";
const poolOf = (team: Team, id: string, label: string, scenario: Parameters<typeof buildState>[0] = []) => departmentPool(team, buildState(scenario), id, label, "P0");

// ---- A–E: the MI overseas pace all-rounder example ------------------------------------------------------
test("A. MI overseas pace all-rounder draws only from the approved overseas pace all-rounder boards", () => {
  const { pool } = poolOf("MI", "MI-01", MI01);
  assert.ok(pool.length >= 10);
  for (const e of pool.filter((x) => x.tier === "exact")) {
    assert.match(e.board!, /^p(bat|bowl)-OS$/, nameOf(e.srNo));
    assert.equal(e.approvedRank, getV10Rank(e.srNo, e.board as never), `${nameOf(e.srNo)} keeps his approved rank`);
  }
  assert.ok(pool.every((e) => ctx().bySr.get(e.srNo)!.overseas));
});

test("B. Chameera is not presented as an overseas all-rounder match (he is on no all-rounder board)", () => {
  const { pool } = poolOf("MI", "MI-01", MI01);
  const hit = pool.find((e) => e.srNo === lot("Dushmantha Chameera"));
  assert.ok(!hit || hit.tier === "alternative", "at most an off-board alternative");
  for (const k of ["pbat-OS", "pbowl-OS"] as const) assert.equal(getV10Rank(lot("Dushmantha Chameera"), k), null);
});

test("C. Stokes is preferred over Jacobs, whatever the set order", () => {
  const { pool } = poolOf("MI", "MI-01", MI01);
  const stokes = pool.findIndex((e) => e.srNo === lot("Ben Stokes")), jacobs = pool.findIndex((e) => e.srNo === lot("Bevon Jacobs"));
  assert.ok(stokes >= 0 && stokes === 0, "Stokes leads the regular-window pool");
  assert.ok(jacobs === -1 || jacobs > stokes);
  assert.ok(lot("Bevon Jacobs") < lot("Ben Stokes"), "Jacobs is presented first (Set 1), which does not promote him");
});

test("D. Forde is the preferred accelerated pace all-rounder while the requirement is unresolved", () => {
  const { pool } = poolOf("MI", "MI-01", MI01);
  const accelerated = pool.filter((e) => e.srNo > REGULAR_THROUGH && e.tier === "exact");
  assert.equal(nameOf(accelerated[0]!.srNo), "Matthew Forde");
  assert.equal(accelerated[0]!.board, "pbowl-OS");
  assert.equal(accelerated[0]!.approvedRank, 1);
});

test("E. If Forde is sold, the next exact accelerated candidate is promoted and Forde leaves the pool", () => {
  const before = poolOf("MI", "MI-01", MI01).pool.filter((e) => e.srNo > REGULAR_THROUGH && e.tier === "exact");
  const after = poolOf("MI", "MI-01", MI01, [{ type: "sold", srNo: lot("Matthew Forde"), team: "CSK", priceLakh: 400 }]).pool.filter((e) => e.srNo > REGULAR_THROUGH && e.tier === "exact");
  assert.ok(!after.some((e) => e.srNo === lot("Matthew Forde")));
  assert.equal(after[0]!.srNo, before[1]!.srNo);
  assert.equal(after[0]!.approvedRank, before[1]!.approvedRank, "his approved rank is unchanged; only his available rank moves up");
  assert.equal(after[0]!.availableRank, before[1]!.availableRank - 1);
});

// ---- F–I: general eligibility rules -------------------------------------------------------------------------
test("F. A set view lists only that set's players", () => {
  const st = buildState([]);
  for (const { code } of ctx().sets) {
    const v = setView(code, st)!;
    const expected = ctx().players.filter((p) => p.setCode === code).map((p) => p.listSrNo).sort((a, b) => a - b);
    assert.deepEqual(v.players.map((r) => r.srNo).sort((a, b) => a - b), expected, code);
  }
});

test("G. A left-handed middle-order requirement returns only left-handed batters from the middle-order board", () => {
  const { requirements, pool } = poolOf("MI", "X-01", "Indian left-handed middle-order batter");
  assert.equal(requirements[0]!.leftHand, true);
  const exact = pool.filter((e) => e.tier === "exact");
  assert.ok(exact.length >= 3);
  for (const e of exact) {
    assert.match(ctx().bySr.get(e.srNo)!.battingHand ?? "", /^L/i, nameOf(e.srNo));
    assert.match(e.board!, /^middle-IND$/);
  }
});

test("H. A wicketkeeper requirement returns only players who keep wicket", () => {
  const { pool } = poolOf("MI", "X-02", "Indian wicketkeeper-batter, middle order");
  const exact = pool.filter((e) => e.tier === "exact");
  assert.ok(exact.length >= 3);
  for (const e of exact) assert.equal(ctx().bySr.get(e.srNo)!.specialism, "WICKETKEEPER", nameOf(e.srNo));
});

test("I. A death-pace requirement uses the Indian death-pace board and bowlers only", () => {
  const { pool } = poolOf("MI", "X-03", "Indian death pacer");
  const exact = pool.filter((e) => e.tier === "exact");
  assert.ok(exact.length >= 3);
  for (const e of exact) { assert.equal(e.board, "death-IND"); assert.ok(!/BATTER|WICKETKEEPER/.test(ctx().bySr.get(e.srNo)!.specialism), nameOf(e.srNo)); }
});

// ---- J: one set of candidates across Strategy, Playbook nominations and the ranking ---------------------------
test("J. Strategy departments and accelerated nominations carry the same board, tier and approved rank for the same player", () => {
  const st = buildState([]);
  for (const team of TEAMS) {
    const wr = buildWarRoomState(team, st, {});
    for (const n of wr.nominations) {
      const dept = wr.assuranceReport.departments.find((d) => `card_${d.departmentId}` === n.id);
      if (!dept) continue;
      const bySr = new Map(dept.pool.map((c) => [c.srNo, c]));
      for (const c of n.candidates) {
        const d = bySr.get(c.srNo);
        if (!d || d.tier == null) continue;
        assert.equal(c.board, d.board, `${team} ${n.department}: ${c.name}`);
        assert.equal(c.approvedRank, d.approvedRank, `${team} ${n.department}: ${c.name}`);
        assert.equal(c.tier, d.tier, `${team} ${n.department}: ${c.name}`);
      }
    }
  }
});

// ---- K, L: capacity and fulfilment -------------------------------------------------------------------------
test("K. A franchise with no overseas slot left gets no overseas nomination candidate", () => {
  const st = buildState([]);
  st.teams.MI.overseasSlots = 0;
  const wr = buildWarRoomState("MI", st, {});
  for (const n of wr.nominations) for (const c of n.candidates) assert.ok(!ctx().bySr.get(c.srNo)!.overseas, `${n.department}: ${c.name}`);
});

test("L. A fulfilled department no longer takes nomination requests", () => {
  const stokes = lot("Ben Stokes");
  const st = buildState([{ type: "sold", srNo: stokes, team: "MI", priceLakh: 1000 }]);
  const wr = buildWarRoomState("MI", st, {});
  const card = wr.nominations.find((n) => n.id === "card_MI-01")!;
  assert.equal(card.priority, "Fulfilled");
  assert.equal(card.assignedRequests, 0);
  assert.ok(card.candidates.every((c) => !c.requested));
});

// ---- all ten franchises, every department -------------------------------------------------------------------
test("every department of every franchise: the pool is the approved order, hard filters hold, nothing is dropped by a cap", () => {
  const st = buildState([]);
  let checked = 0, mapped = 0;
  for (const team of TEAMS) {
    const strategy = getFranchiseStrategy(team);
    for (const pool of strategy.budgetPools) {
      checked++;
      const qs = departmentRequirements(team, pool.id, pool.label, "P1");
      if (!qs.length) { assert.ok(["flex_os", "KKR-05"].includes(pool.id), `${team} ${pool.id} (${pool.label}) must map to approved boards`); continue; } // only genuinely role-less "flexible acquisition" lines keep their own rules
      mapped++;
      const { pool: entries } = departmentPool(team, st, pool.id, pool.label, "P1");
      // approved boards keep their order inside each tier; nothing shows a rank that is not the board's own
      const lastRank = new Map<string, number>();
      for (const e of entries) {
        if (e.board && e.approvedRank != null) {
          assert.equal(e.approvedRank, getV10Rank(e.srNo, e.board as never), `${team} ${pool.id} ${nameOf(e.srNo)}`);
          if (e.tier === "exact" && qs.length === 1) {
            const k = e.board; const prev = lastRank.get(k) ?? 0;
            assert.ok(e.approvedRank >= prev, `${team} ${pool.id}: ${k} order`);
            lastRank.set(k, e.approvedRank);
          }
        }
        const p = ctx().bySr.get(e.srNo)!;
        assert.ok(qs.some((q) => q.overseas === p.overseas), `${team} ${pool.id}: nationality of ${p.displayName}`);
        assert.ok(!p.retentionConflict, `${team} ${pool.id}: ${p.displayName} is not retained`);
      }
      assert.equal(new Set(entries.map((e) => e.srNo)).size, entries.length, `${team} ${pool.id}: no player listed twice`);
      assert.ok(entries.length > 0, `${team} ${pool.id} (${pool.label}) has candidates`);
    }
  }
  assert.ok(mapped >= checked - 2, `most departments map to approved boards (${mapped}/${checked})`);
});
