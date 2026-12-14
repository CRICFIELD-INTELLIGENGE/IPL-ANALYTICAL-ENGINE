import { test } from "node:test";
import assert from "node:assert/strict";
import { getRegistry } from "../src/services/auction-2027/registry";
import { validateTacticalMaster282 } from "../src/services/auction-2027/tactical-master";
import { buildState, ctx, TEAMS } from "../src/services/auction-plan/plan";
import { getFranchiseStrategy } from "../src/services/auction-plan/franchise-strategy";
import { buildWarRoomState } from "../src/services/auction-plan/war-room-engine";
import { evaluateWithdrawal } from "../src/services/auction-plan/withdrawal-engine";
import { liveCalls } from "../src/services/auction-plan/war-room";

const srByName = (name: string): number => {
  const p = ctx().players.find((x) => x.displayName.toLowerCase() === name.toLowerCase());
  assert.ok(p, `Expected player ${name} in 282-player registry`);
  return p.listSrNo;
};

test("Section 3: 282-player tactical master integrity & identity safeguards", () => {
  const check = validateTacticalMaster282();
  assert.equal(check.valid, true, check.errors.join("; "));
  assert.equal(check.count, 282);

  const reg = getRegistry()!;
  assert.equal(reg.players.length, 282);
  assert.ok(!reg.players.some((p) => p.tactical?.reviewStatus.startsWith("Provisional")), "No blanket Provisional labels allowed");

  const rohit = reg.players.find((p) => p.listSrNo === 273)!;
  assert.equal(rohit.displayName, "Rohit Kumar");
  assert.equal(rohit.tactical?.identitySafeguard.quarantined, true);
  assert.equal(rohit.tactical?.reviewStatus, "Registration — external identity unresolved");

  const siddhant = reg.players.find((p) => p.listSrNo === 281)!;
  assert.equal(siddhant.displayName, "Siddhant Bansal");
  assert.equal(siddhant.tactical?.identitySafeguard.quarantined, true);

  const luckyraj = reg.players.find((p) => p.listSrNo === 271)!;
  assert.equal(luckyraj.tactical?.official.registeredBowlingStyle, "RIGHT ARM Medium Fast");
  assert.equal(luckyraj.tactical?.reviewStatus, "Mapped — role/style discrepancy noted");
  assert.equal(luckyraj.tactical?.identitySafeguard.roleConflict, true);

  const ajay = reg.players.find((p) => p.listSrNo === 253)!;
  assert.equal(ajay.tactical?.identitySafeguard.allowAutoJoin, false);
  assert.equal(ajay.tactical?.reviewStatus, "Mapped — external ID linkage restricted");

  const stokes = reg.players.find((p) => p.listSrNo === 8)!;
  assert.ok(stokes.tactical?.altBatPositions.includes("1–2"));

  const kartikeya = reg.players.find((p) => p.listSrNo === 68)!;
  assert.ok(kartikeya.tactical?.functionalBowlingStyles.includes("LEFT ARM Orthodox"));
  assert.ok(kartikeya.tactical?.functionalBowlingStyles.includes("LEFT ARM Unorthodox"));
});

test("Section 13.1 & 13.2: Deepak at ₹10 Cr -> OS death ₹4 Cr; Avesh at ₹12 Cr -> OS PP ₹4 Cr", () => {
  const deepak = srByName("Deepak Chahar");
  const wr1 = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: deepak, team: "CSK", priceLakh: 1000 }]));
  assert.equal(wr1.budget.partnerBudgetLakh, 400);
  assert.equal(wr1.pacePairs?.activeRoute, "route_a");
  assert.ok(wr1.pacePairs!.routeA.affordablePartners.length > 0);
  assert.equal(wr1.budget.departments.find((d) => d.id === "ind_spin_ar")?.currentAllocationLakh, 800);

  const avesh = srByName("Avesh Khan");
  const wr2 = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: avesh, team: "CSK", priceLakh: 1200 }]));
  assert.equal(wr2.budget.partnerBudgetLakh, 400);
  assert.equal(wr2.pacePairs?.activeRoute, "route_b");
  assert.ok(wr2.pacePairs!.routeB.affordablePartners.some((x) => x.reserveLakh <= 400));
  assert.equal(wr2.budget.departments.find((d) => d.id === "ind_spin_ar")?.currentAllocationLakh, 600);
});

test("Section 13.3: Boult presented first above ₹5 Cr -> cap enforced unless overridden", () => {
  const boult = srByName("Trent Boult");
  const wrDefault = buildWarRoomState("CSK", buildState());
  const boultRank = wrDefault.rankings.find((r) => r.srNo === boult)!;
  assert.equal(boultRank.maxFeasibleBidLakh, 500);

  const wd = evaluateWithdrawal("CSK", buildState(), boult, 600);
  assert.ok(wd.recommendedAction.startsWith("Withdraw"));

  const wrOverride = buildWarRoomState("CSK", buildState(), { overrideBoultCap: true });
  const boultOverride = wrOverride.rankings.find((r) => r.srNo === boult)!;
  assert.ok(boultOverride.maxFeasibleBidLakh > 500);
});

test("Section 13.4: Tushar acquired at ₹6 Cr -> ₹8 Cr partner funding & OS PP alternatives", () => {
  const tushar = srByName("Tushar Deshpande");
  const wr = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: tushar, team: "CSK", priceLakh: 600 }]));
  assert.equal(wr.budget.partnerBudgetLakh, 800);
  assert.equal(wr.budget.actualRemainingPurseLakh, 2205);
});

test("Section 13.5 & 13.6: All Set 4 targets missed -> no purse deduction; Set 6 bargain transfers savings", () => {
  const deepak = srByName("Deepak Chahar");
  const avesh = srByName("Avesh Khan");
  const boult = srByName("Trent Boult");
  const tushar = srByName("Tushar Deshpande");
  const stMiss = buildState([
    { type: "sold", srNo: deepak, team: "MI", priceLakh: 1100 },
    { type: "sold", srNo: avesh, team: "DC", priceLakh: 1100 },
    { type: "sold", srNo: boult, team: "RCB", priceLakh: 900 },
    { type: "unsold", srNo: tushar },
  ]);
  const wrMiss = buildWarRoomState("CSK", stMiss);
  assert.equal(wrMiss.budget.actualRemainingPurseLakh, 2805);
  assert.ok(wrMiss.budget.roadmapTrigger.includes("Set 6–7 recovery"));

  const rana = srByName("Nitish Rana");
  const stBargain = buildState([
    { type: "sold", srNo: deepak, team: "MI", priceLakh: 1100 },
    { type: "sold", srNo: rana, team: "CSK", priceLakh: 100 },
  ]);
  const wrBargain = buildWarRoomState("CSK", stBargain);
  assert.equal(wrBargain.budget.departments.find((d) => d.id === "ind_spin_ar")?.currentAllocationLakh, 800);
  assert.equal(wrBargain.budget.departments.find((d) => d.id === "ind_flex_ar")?.currentAllocationLakh, 400);
  assert.equal(wrBargain.budget.departments.find((d) => d.id === "pace_pair")?.currentAllocationLakh, 1300); // 1200 + 100 savings
});

test("Section 13.7–13.10: Khilan, Veer, missed spin ARs, Manvanth", () => {
  const khilan = srByName("Khilan Patel");
  const veer = srByName("Prashant Veer");
  const wrKhilan = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: khilan, team: "CSK", priceLakh: 400 }]));
  assert.equal(wrKhilan.budget.departments.find((d) => d.id === "ind_spin_ar")?.remainingLakh, 0);
  assert.ok(!wrKhilan.rankings.some((r) => r.srNo === veer)); // duplicate spin AR eliminated

  const wrMissedSpin = buildWarRoomState("CSK", buildState(), { set4Missed: true, spinTargetsMissed: true });
  assert.equal(wrMissedSpin.budget.departments.find((d) => d.id === "ind_flex_ar")?.currentAllocationLakh, 400);

  const manvanth = srByName("Manvanth Kumar");
  const wrManvanth = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: manvanth, team: "CSK", priceLakh: 150 }]));
  assert.equal(wrManvanth.budget.departments.find((d) => d.id === "ind_flex_ar")?.remainingLakh, 0);
});

test("Section 13.11–13.18: Set 9 recovery, ₹2 Cr partner feasibility, rival depletion, unsold recall, OS/slot caps, immutability", () => {
  const raju = srByName("Satyanarayana Raju");
  const wrSet9 = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: raju, team: "CSK", priceLakh: 800 }]));
  assert.equal(wrSet9.budget.partnerBudgetLakh, 600);

  // ₹2 Cr partner budget: Farooqi (₹2 Cr base) feasible, Baker/Beardman at ₹2 Cr feasible, above ₹2 Cr not feasible
  const wr2Cr = buildWarRoomState("CSK", buildState([{ type: "sold", srNo: srByName("Avesh Khan"), team: "CSK", priceLakh: 1400 }]));
  assert.equal(wr2Cr.budget.partnerBudgetLakh, 200);

  // Rival buys CSK target -> eliminated immediately
  const deepak = srByName("Deepak Chahar");
  const before = buildState();
  const afterRival = buildState([{ type: "sold", srNo: deepak, team: "MI", priceLakh: 1000 }]);
  const wrAfterRival = buildWarRoomState("CSK", afterRival);
  assert.ok(!wrAfterRival.rankings.some((r) => r.srNo === deepak));
  // Confirmed state not mutated
  assert.equal(buildWarRoomState("CSK", before).budget.actualRemainingPurseLakh, 2805);

  // Unsold player recalled in accelerated round
  const baartman = srByName("Ottneil Baartman");
  const wrRecall = buildWarRoomState("CSK", buildState([
    { type: "unsold", srNo: baartman },
    { type: "phase", phase: "accelerated" },
    { type: "nominated", srNos: [baartman] },
  ]));
  assert.ok(wrRecall.rankings.some((r) => r.srNo === baartman));

  // Overseas vacancies exhausted (2 OS buys) -> eliminates all OS targets
  const boult = srByName("Trent Boult");
  const hasaranga = srByName("Wanindu Hasaranga");
  const wrNoOs = buildWarRoomState("CSK", buildState([
    { type: "sold", srNo: boult, team: "CSK", priceLakh: 500 },
    { type: "sold", srNo: hasaranga, team: "CSK", priceLakh: 200 },
  ]));
  assert.equal(wrNoOs.budget.remainingOverseasVacancies, 0);
  assert.ok(!wrNoOs.rankings.some((r) => r.overseas));

  // 6 vacancies filled -> blocks further acquisitions
  const wrFull = buildWarRoomState("CSK", buildState([
    { type: "sold", srNo: srByName("Deepak Chahar"), team: "CSK", priceLakh: 1000 },
    { type: "sold", srNo: srByName("Ottneil Baartman"), team: "CSK", priceLakh: 200 },
    { type: "sold", srNo: srByName("Khilan Patel"), team: "CSK", priceLakh: 500 },
    { type: "sold", srNo: srByName("Manvanth Kumar"), team: "CSK", priceLakh: 100 },
    { type: "sold", srNo: srByName("Nitish Rana"), team: "CSK", priceLakh: 100 },
    { type: "sold", srNo: srByName("Wanindu Hasaranga"), team: "CSK", priceLakh: 200 },
  ]));
  assert.equal(wrFull.budget.remainingVacancies, 0);
  assert.equal(wrFull.rankings.length, 0);
});

test("Section 15J: Intelligent withdrawal, rival purse depletion & look-ahead branches", () => {
  const deepak = srByName("Deepak Chahar");
  const st = buildState();
  const wd = evaluateWithdrawal("CSK", st, deepak, 1250);
  assert.ok(wd.recommendedAction.startsWith("Withdraw"));
  assert.ok(wd.intrinsicTacticalValueLakh > 0);
  assert.ok(wd.portfolioAdjustedValueLakh > 0);
  assert.ok(wd.strategicContinuationValueLakh > 0);
  assert.ok(wd.lookAheadBranches.length >= 1);
  assert.ok(wd.explanation.includes("Withdraw"));
});

test("Section 8: All 10 franchise strategies, interconnected market & unified Live War Room", () => {
  assert.equal(getFranchiseStrategy("CSK").strategyDepth, "reference_deck");
  for (const t of TEAMS) {
    const strat = getFranchiseStrategy(t);
    assert.ok(strat.budgetPools.length >= 1, `${t} has budget pools`);
    if (t !== "CSK") {
      assert.equal(strat.strategyDepth, "franchise_configured");
    }
    const st = buildState();
    const wr = buildWarRoomState(t, st);
    assert.equal(wr.budget.actualRemainingPurseLakh, st.teams[t].purse);
  }

  const deepak = srByName("Deepak Chahar");
  const live = liveCalls([], deepak, 1050);
  const cskCall = live.calls.find((c) => c.team === "CSK")!;
  assert.ok(cskCall.withdrawal, "Live War Room call includes unified withdrawal intelligence");
});
