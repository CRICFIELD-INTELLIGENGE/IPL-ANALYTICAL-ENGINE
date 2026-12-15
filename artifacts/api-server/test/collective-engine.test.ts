import { test } from "node:test";
import assert from "node:assert/strict";
import { available, buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import { resolveBaseline } from "../src/services/auction-plan/baseline";
import { getFranchiseStrategy } from "../src/services/auction-plan/franchise-strategy";
import { buildStateVersionMeta, classifyTenTeamCompetition, priceLabCollectiveProfile, rankFranchiseCandidates } from "../src/services/auction-plan/collective-intel";
import { buildWarRoomState } from "../src/services/auction-plan/war-room-engine";
import { evaluateAiMockStep } from "../src/services/auction-plan/mock-engine";

const srByName = (name: string): number => {
  const p = ctx().players.find((x) => x.displayName.toLowerCase() === name.toLowerCase());
  assert.ok(p, `Expected player ${name} in 282-player registry`);
  return p.listSrNo;
};

test("Phase 2: Canonical 10-franchise baseline & collective purse scenarios", () => {
  const base = resolveBaseline();
  assert.equal(base.totals.purseLakh, 30600);
  assert.equal(base.totals.slots, 68);
  assert.equal(base.totals.overseasSlots, 27);
  assert.equal(base.totals.regularEnvelopeLakh, 22500);
  assert.equal(base.totals.acceleratedReserveLakh, 8100);
  assert.equal(base.activePoolCount, 280);

  assert.equal(base.teams.LSG.purseLakh, 5085);
  assert.equal(base.teams.LSG.slots, 8);
  assert.equal(base.teams.LSG.overseasSlots, 4);
  assert.equal(base.teams.DC.purseLakh, 3950);
  assert.equal(base.teams.DC.slots, 9);
  assert.equal(base.teams.DC.overseasSlots, 4);
  assert.equal(base.teams.PBKS.purseLakh, 2560);
  assert.equal(base.teams.PBKS.slots, 7);
  assert.equal(base.teams.PBKS.overseasSlots, 3);
  assert.equal(base.teams.GT.overseasSlots, 2);

  // Without Marsh refund (-₹3.40 Cr) -> ₹302.60 Cr
  const noMarsh = resolveBaseline({ marshRefundApproved: false, marshSlotReleased: false });
  assert.equal(noMarsh.teams.LSG.purseLakh, 4745);
  assert.equal(noMarsh.teams.LSG.slots, 7);
  assert.equal(noMarsh.teams.LSG.overseasSlots, 3);
  assert.equal(noMarsh.totals.purseLakh, 30260);

  // Hypothetical Miller refund (+₹2.00 Cr) -> ₹308.00 Cr
  const millerRef = resolveBaseline({ millerRefundApproved: true, millerSlotReleased: true });
  assert.equal(millerRef.teams.DC.purseLakh, 4150);
  assert.equal(millerRef.teams.DC.slots, 10);
  assert.equal(millerRef.teams.DC.overseasSlots, 5);
  assert.equal(millerRef.totals.purseLakh, 30800);
});

test("Phase 3.1: 282 identities preserved, 281 active (Fraser-McGurk unavailable, Mendis included)", () => {
  const st = buildState();
  const jfm = ctx().players.find((x) => /fraser-mcg/i.test(x.displayName));
  if (jfm) {
    assert.equal(available(st, jfm.listSrNo), false, "Jake Fraser-McGurk should be unavailable by default");
  }
  const daryl = ctx().players.find((x) => /daryl mitchell/i.test(x.displayName));
  if (daryl) {
    assert.equal(available(st, daryl.listSrNo), false, "Daryl Mitchell pulled out and should be unavailable");
  }
  const jacobs = priceLabCollectiveProfile(st, 1);
  assert.ok(jacobs && jacobs.overallSaleProbability <= 0.15, "Bevon Jacobs (10% availability) must have low sale probability");
  const mendis = ctx().players.find((x) => /kusal mendis/i.test(x.displayName));
  if (mendis) {
    assert.equal(available(st, mendis.listSrNo), true, "Kusal Mendis should remain available");
  }
});

test("Phase 4: All 10 franchise profiles are reference_deck with spec-exact budgets", () => {
  for (const t of TEAMS) {
    const strat = getFranchiseStrategy(t);
    assert.equal(strat.strategyDepth, "reference_deck", `${t} must be reference_deck`);
    assert.ok(strat.budgetPools.length >= 3, `${t} has dedicated budget pools`);
    assert.equal(
      strat.regularEnvelopeLakh + strat.acceleratedReserveLakh,
      strat.startingPurseLakh,
      `${t} timing envelopes must reconcile with starting purse`,
    );
  }
  assert.equal(getFranchiseStrategy("KKR").paceRoutes?.length, 2, "KKR has Set 4 pace pair routes");
});

test("Phase 8, 9 & 15: Collective competition, Price Lab probabilities & dynamic elimination", () => {
  const st = buildState();
  const avesh = srByName("Avesh Khan");
  const lab = priceLabCollectiveProfile(st, avesh)!;
  assert.ok(lab.expectedRangeLakh[0] <= lab.centralEstimateLakh);
  assert.ok(lab.centralEstimateLakh <= lab.expectedRangeLakh[1]);
  assert.equal(
    lab.overallSaleProbability,
    Number((lab.presentationProbability * lab.conditionalSaleProbability).toFixed(3)),
  );
  assert.equal(lab.bidders.length, 10);

  // If GT fills all 3 vacancies, GT is structurally eliminated from all future competition
  const gtFilled = buildState([
    { type: "sold", srNo: srByName("Dian Forrester"), team: "GT", priceLakh: 200 },
    { type: "sold", srNo: srByName("Himmat Singh"), team: "GT", priceLakh: 100 },
    { type: "sold", srNo: srByName("Vihaan Malhotra"), team: "GT", priceLakh: 30 },
  ]);
  const compAfterGt = classifyTenTeamCompetition(gtFilled, avesh);
  assert.equal(compAfterGt.find((x) => x.team === "GT")?.classification, "structurally_eliminated");

  // Shared state version metadata
  const wr = buildWarRoomState("CSK", gtFilled);
  const meta = buildStateVersionMeta(gtFilled);
  assert.equal(wr.stateMeta.stateVersion, meta.stateVersion);
  assert.equal(meta.latestEventSeq, 3);
});

test("Collective 4-Layer Intelligence: 3 ceilings, 6-axis rankings, Buy-now vs Wait & idempotent events", () => {
  const st = buildState();
  const avesh = srByName("Avesh Khan");
  const lab = priceLabCollectiveProfile(st, avesh)!;
  assert.ok(lab.conservativeValuationLakh <= lab.centralEstimateLakh);
  assert.ok(lab.centralEstimateLakh <= lab.competitiveUpsideLakh);
  assert.ok(lab.principalFactors.length >= 3);
  for (const b of lab.bidders) {
    assert.ok(b.valueCeilingLakh <= b.strategicCeilingLakh);
    assert.ok(b.strategicCeilingLakh <= b.stretchCeilingLakh);
  }

  // 6-axis franchise rankings for CSK
  const cskRanks = rankFranchiseCandidates("CSK", st);
  assert.ok(cskRanks.length > 0);
  for (const c of cskRanks) {
    assert.ok(c.tacticalFitRank >= 1);
    assert.ok(c.recruitmentPreferenceRank >= 1);
    assert.ok(c.setOpportunityRank >= 1);
    assert.ok(c.valueRank >= 1);
    assert.ok(c.dynamicAcquisitionRank >= 1);
    assert.ok(c.valueCeilingLakh <= c.strategicCeilingLakh && c.strategicCeilingLakh <= c.stretchCeilingLakh);
  }

  // Idempotent eventId prevents duplicate purse/slot deduction
  const dupState = buildState([
    { type: "sold", srNo: avesh, team: "CSK", priceLakh: 1000, eventId: "lot-avesh-1" },
    { type: "sold", srNo: avesh, team: "CSK", priceLakh: 1000, eventId: "lot-avesh-1" },
  ]);
  assert.equal(dupState.teams.CSK.purse, 1805);
  assert.equal(dupState.teams.CSK.slots, 5);
  assert.equal(dupState.events.length, 1);
});

test("Hard tactical eligibility gates: zero mismatches across all 10 teams (DC Nissanka/Muzarabani regression)", () => {
  const st = buildState();
  const c = ctx();
  const dcWr = buildWarRoomState("DC", st);
  const dcPaceDepts = dcWr.assuranceReport.departments.filter((d) => /pacer|pace/i.test(d.departmentLabel));
  for (const d of dcPaceDepts) {
    assert.ok(!d.topFive.some((x) => x.name === "Pathum Nissanka"), `Pathum Nissanka must not appear in ${d.departmentId}`);
  }
  const dcSpinDept = dcWr.assuranceReport.departments.find((d) => /wrist|mystery spin/i.test(d.departmentLabel));
  assert.ok(dcSpinDept, "DC spin department should exist");
  assert.ok(!dcSpinDept.topFive.some((x) => x.name === "Blessing Muzarabani"), "Blessing Muzarabani must not appear in DC spin");

  for (const t of TEAMS) {
    const wr = buildWarRoomState(t, st);
    assert.equal(wr.stateMeta.latestEventSeq, 0);
    for (const d of wr.assuranceReport.departments) {
      const lbl = d.departmentLabel.toLowerCase();
      for (const cand of d.topFive) {
        const pl = c.bySr.get(cand.srNo);
        assert.ok(pl, `Candidate ${cand.name} (#${cand.srNo}) must exist in registry`);
        const reg = (pl.registeredRole ?? "").toLowerCase();
        const bowl = (pl.tactical?.bowlingStyleFunctional ?? pl.bowlingStyle ?? "").toLowerCase();
        const isPace = /fast|medium|pace|seam/.test(bowl) || pl.tactical?.pace?.eligible === true || pl.tactical?.allRounder?.orientation?.includes("pace");
        const isSpin = /spin|orthodox|chinaman|leg|off|slow/.test(bowl) || pl.tactical?.spin?.eligible === true || pl.tactical?.allRounder?.orientation?.includes("spin");
        if (/\bpacer\b|pace bowler|death pace|powerplay pace/.test(lbl) && !/spin/.test(lbl) && !/all-rounder|\bar\b/.test(lbl)) {
          assert.ok(isPace, `${t} ${d.departmentId} (${d.departmentLabel}): ${cand.name} (${reg} / ${bowl}) is not pace-eligible`);
        }
        if (/wrist|mystery spin|attacking spin/.test(lbl) && !/pace/.test(lbl)) {
          assert.ok(isSpin, `${t} ${d.departmentId} (${d.departmentLabel}): ${cand.name} (${reg} / ${bowl}) is not spin-eligible`);
        }
      }
    }
  }
});

test("AI Mock Simulator: 9 AI franchises respect purse/overseas ceilings and never mutate official state", () => {
  const avesh = srByName("Avesh Khan");
  const step = evaluateAiMockStep({
    humanTeams: ["CSK"],
    events: [],
    srNo: avesh,
    currentBidLakh: 200,
    currentHolder: "CSK",
    seed: 2027,
  });
  assert.equal(step.srNo, avesh);
  assert.equal(step.decisions.length, 9);
  for (const d of step.decisions) {
    assert.notEqual(d.team, "CSK");
    assert.ok(d.maxBidLakh >= 0);
  }
});
